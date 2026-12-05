import { describe, it, expect, beforeEach, vi } from 'vitest';
import { chromeStorageClient } from '@ext/services/storage/chromeStorage';
import { savedJobRepository } from '@ext/services/savedJob/savedJobRepository';
import { indexedDBClient, STORES } from '@ext/services/storage/indexedDB';
const DB_NAME = 'JobMateDB';
import { SavedJobRecord } from '@ext/types/savedJob';

describe('Storage Tests — Concurrency, Multi-Tab & IndexedDB Upgrades', () => {
  beforeEach(async () => {
    await chrome.storage.local.clear();
    await indexedDBClient.clearAllStores();
  });

  // Reproduces AUDIT_FINAL F-09 (Medium): unserialized saveSettings read-modify-write race
  it('[F-09] preserves all fields when chromeStorageClient.saveSettings is called concurrently', async () => {
    // Simulate async yield between storage.local.get and storage.local.set
    const origGet = chrome.storage.local.get as any;
    const origSet = chrome.storage.local.set as any;
    (chrome.storage.local as any).get = (keys: any, cb: any) => {
      setTimeout(() => origGet(keys, cb), 15);
    };
    (chrome.storage.local as any).set = (items: any, cb: any) => {
      setTimeout(() => origSet(items, cb), 15);
    };

    try {
      await Promise.all([
        chromeStorageClient.saveSettings({ theme: 'dark' }),
        chromeStorageClient.saveSettings({ aiEnabled: true }),
      ]);

      const final = await chromeStorageClient.getSettings();
      expect(final.theme).toBe('dark');
      expect(final.aiEnabled).toBe(true);
    } finally {
      (chrome.storage.local as any).get = origGet;
      (chrome.storage.local as any).set = origSet;
    }
  });

  // Reproduces AUDIT_FINAL F-17 (Medium): SavedJobRepository.getAll() fires unawaited IDB writes during reads
  it('[F-17] commits deduplication deletes before getAll() resolves', async () => {
    const dup1: SavedJobRecord = {
      id: 'dup-1',
      rawText: 'Apply to roles@acme.com',
      type: 'email',
      jobTitle: 'Engineer',
      company: 'Acme',
      applyEmail: 'roles@acme.com',
      requiredSubject: null,
      requiredInstructions: null,
      formLink: null,
      formQuestions: [],
      deadline: null,
      applyPhone: null,
      jobDescription: null,
      summary: null,
      status: 'needs-review',
      extractionStatus: 'success',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    };
    const dup2: SavedJobRecord = {
      ...dup1,
      id: 'dup-2',
      status: 'to-apply',
      createdAt: '2026-12-01T10:01:00Z',
    };

    await indexedDBClient.put(STORES.SAVED_JOBS, dup1);
    await indexedDBClient.put(STORES.SAVED_JOBS, dup2);

    const results = await savedJobRepository.getAll();
    expect(results.length).toBe(1);

    // Immediately inspect raw store without extra delay; duplicate should already be deleted
    const rawAfter = await indexedDBClient.getAll<SavedJobRecord>(STORES.SAVED_JOBS);
    expect(rawAfter.length).toBe(1);
  });

  it('handles two tabs open via IndexedDB onversionchange without blocking upgrade', async () => {
    // Tab 1 initializes JobMateDB v2
    const db1 = await (indexedDBClient as any).getDB();
    expect(db1.version).toBe(2);

    // Tab 2 opens a simulated v3 upgrade
    const upgradedDb = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 3);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('audit_test_store')) {
          d.createObjectStore('audit_test_store', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Upgrade blocked by Tab 1'));
    });

    try {
      await new Promise((r) => setTimeout(r, 10));
      expect((indexedDBClient as any).dbPromise).toBeNull();
      expect(upgradedDb.version).toBe(3);
      expect(upgradedDb.objectStoreNames.contains('saved_jobs')).toBe(true);
    } finally {
      upgradedDb.close();
      (indexedDBClient as any).dbPromise = null;
      await new Promise<void>((resolve) => {
        const del = indexedDB.deleteDatabase(DB_NAME);
        del.onsuccess = () => resolve();
        del.onerror = () => resolve();
        del.onblocked = () => resolve();
      });
    }
  });

  it('migrates v1 JobMateDB to v2 while preserving existing records', async () => {
    const existingDb = await (indexedDBClient as any).getDB();
    existingDb.close();
    (indexedDBClient as any).dbPromise = null;

    await new Promise<void>((resolve, reject) => {
      const del = indexedDB.deleteDatabase(DB_NAME);
      del.onsuccess = () => resolve();
      del.onerror = () => reject(del.error);
      del.onblocked = () => reject(new Error('deleteDatabase blocked'));
    });

    // Seed v1 database
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore(STORES.PROFILES, { keyPath: 'id' });
        db.createObjectStore(STORES.APPLICATIONS, { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(STORES.PROFILES, 'readwrite');
        tx.objectStore(STORES.PROFILES).put({ id: 'default-profile', personal: { firstName: 'V1User' } });
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
      };
      req.onerror = () => reject(req.error);
    });

    // Force indexedDBClient to re-init against v1 -> v2
    (indexedDBClient as any).dbPromise = null;
    const v2Db = await (indexedDBClient as any).getDB();
    expect(v2Db.version).toBe(2);
    expect(v2Db.objectStoreNames.contains(STORES.SAVED_JOBS)).toBe(true);

    const preserved = await indexedDBClient.getById<any>(STORES.PROFILES, 'default-profile');
    expect(preserved?.personal?.firstName).toBe('V1User');
  });
});
