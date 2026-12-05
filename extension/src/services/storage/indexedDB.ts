/*
 * Purpose: Low-level IndexedDB client managing JobMateDB (version 2) across 9 object stores with typed CRUD helpers and upgrade/blocked/versionchange lifecycle handlers.
 * Main exports/functions: DB_NAME ('JobMateDB'), DB_VERSION (2), STORES, StoreName, IndexedDBClient class and singleton `indexedDBClient` (init, get, getAll, put, delete, clearStore, clearAllStores).
 * Connections: Imported by storageService.ts, profileService.ts, answerService.ts, applicationService.ts, projectService.ts, resumeService.ts, savedJobRepository.ts.
 * Assumptions/risks: Caches `db` connection in memory; handles onversionchange by closing `db` and resetting `initPromise`, though in-flight requests during an upgrade may reject.
 */
/**
 * indexedDBClient — Low-level IndexedDB wrapper managing `JobMateDB` stores
 * (profiles, education, experience, skills, resumes, projects, answers, applications, savedJobs).
 * Connects with: `profileService.ts`, `projectService.ts`, `resumeService.ts`,
 * `answerService.ts`, `applicationService.ts`, `savedJobRepository.ts`, and `storageService.ts`.
 */
const DB_NAME = 'JobMateDB';
const DB_VERSION = 2;

export const STORES = {
  PROFILES: 'profiles',
  EDUCATION: 'education',
  EXPERIENCE: 'experience',
  SKILLS: 'skills',
  RESUMES: 'resumes',
  PROJECTS: 'projects',
  ANSWERS: 'answers',
  APPLICATIONS: 'applications',
  SAVED_JOBS: 'saved_jobs',
} as const;

type StoreName = (typeof STORES)[keyof typeof STORES];

class IndexedDBClient {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private async getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      // Check if indexedDB is available (e.g., in node / SSR test envs)
      const idb = typeof indexedDB !== 'undefined' ? indexedDB : (globalThis as unknown as { indexedDB: IDBFactory }).indexedDB;
      if (!idb) {
        reject(new Error('IndexedDB is not available in this environment.'));
        return;
      }

      const request = idb.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Profiles store
        if (!db.objectStoreNames.contains(STORES.PROFILES)) {
          db.createObjectStore(STORES.PROFILES, { keyPath: 'id' });
        }

        // Education store
        if (!db.objectStoreNames.contains(STORES.EDUCATION)) {
          const store = db.createObjectStore(STORES.EDUCATION, { keyPath: 'id' });
          store.createIndex('institution', 'institution', { unique: false });
        }

        // Experience store
        if (!db.objectStoreNames.contains(STORES.EXPERIENCE)) {
          const store = db.createObjectStore(STORES.EXPERIENCE, { keyPath: 'id' });
          store.createIndex('companyName', 'companyName', { unique: false });
        }

        // Skills store
        if (!db.objectStoreNames.contains(STORES.SKILLS)) {
          const store = db.createObjectStore(STORES.SKILLS, { keyPath: 'id' });
          store.createIndex('category', 'category', { unique: false });
        }

        // Resumes store (stores Blobs)
        if (!db.objectStoreNames.contains(STORES.RESUMES)) {
          const store = db.createObjectStore(STORES.RESUMES, { keyPath: 'id' });
          store.createIndex('isDefault', 'isDefault', { unique: false });
        }

        // Projects store
        if (!db.objectStoreNames.contains(STORES.PROJECTS)) {
          db.createObjectStore(STORES.PROJECTS, { keyPath: 'id' });
        }

        // Answers store
        if (!db.objectStoreNames.contains(STORES.ANSWERS)) {
          const store = db.createObjectStore(STORES.ANSWERS, { keyPath: 'id' });
          store.createIndex('category', 'category', { unique: false });
        }

        // Applications store
        if (!db.objectStoreNames.contains(STORES.APPLICATIONS)) {
          const store = db.createObjectStore(STORES.APPLICATIONS, { keyPath: 'id' });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('companyName', 'companyName', { unique: false });
        }

        // Saved Jobs store
        if (!db.objectStoreNames.contains(STORES.SAVED_JOBS)) {
          const store = db.createObjectStore(STORES.SAVED_JOBS, { keyPath: 'id' });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('type', 'type', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };

      request.onblocked = () => {
        console.warn('[IndexedDB] Database upgrade blocked by another open tab/connection.');
        this.dbPromise = null;
        reject(new Error('Database upgrade blocked by another open tab. Please close other extension tabs and retry.'));
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        db.onclose = () => {
          this.dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error);
      };
    });

    return this.dbPromise;
  }

  async getAll<T>(storeName: StoreName): Promise<T[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result as T[]);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB read transaction aborted'));
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB read transaction failed'));
    });
  }

  async getById<T>(storeName: StoreName, id: string): Promise<T | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result ? (request.result as T) : null);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB read transaction aborted'));
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB read transaction failed'));
    });
  }

  async put<T extends { id: string }>(storeName: StoreName, item: T): Promise<T> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.put(item);

      transaction.oncomplete = () => resolve(item);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB write transaction aborted'));
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB write transaction failed'));
    });
  }

  async delete(storeName: StoreName, id: string): Promise<boolean> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.delete(id);

      transaction.oncomplete = () => resolve(true);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB delete transaction aborted'));
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB delete transaction failed'));
    });
  }

  async clear(storeName: StoreName): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const request = store.clear();

      transaction.oncomplete = () => resolve();
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB clear transaction aborted'));
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB clear transaction failed'));
    });
  }

  async clearAllStores(): Promise<void> {
    const db = await this.getDB();
    const storeNames = Object.values(STORES);
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeNames, 'readwrite');
      for (const storeName of storeNames) {
        transaction.objectStore(storeName).clear();
      }
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB clearAllStores aborted'));
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB clearAllStores failed'));
    });
  }
}

export const indexedDBClient = new IndexedDBClient();
