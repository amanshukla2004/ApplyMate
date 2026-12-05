/*
 * Purpose: Persists, queries, deduplicates, and auto-heals SavedJobRecord entries in the IndexedDB 'saved_jobs' store.
 * Main exports/functions: SavedJobRepository class and singleton `savedJobRepository` (save, getById, getAll, getRecent, update, delete).
 * Connections: Imports indexedDBClient/STORES (storage/indexedDB.ts), JobExtractorService, and SavedJobRecord; imported by serviceWorker.ts, messageRouter.ts, storageService.ts, Popup.tsx, SidePanel.tsx, Options.tsx, SavedJobsView.tsx, SavedJobDetailModal.tsx.
 * Assumptions/risks: getAll() performs write-side deduplication/healing (deleting duplicates and updating records) during reads, which can race if multiple tabs call getAll() concurrently.
 */
/**
 * SavedJobRepository — Persists and queries saved job postings in IndexedDB.
 * Connects with: `storage/indexedDB.ts`, `jobExtractorService.ts`, `Options.tsx`,
 * `SavedJobsView.tsx`, and `background/messageRouter.ts`.
 */
import { indexedDBClient, STORES } from '../storage/indexedDB';
import { SavedJobRecord } from '../../types/savedJob';
import { JobExtractorService } from './jobExtractorService';

export interface ISavedJobRepository {
  getAll(): Promise<SavedJobRecord[]>;
  getById(id: string): Promise<SavedJobRecord | null>;
  save(job: SavedJobRecord): Promise<SavedJobRecord>;
  update(id: string, partial: Partial<SavedJobRecord>): Promise<SavedJobRecord>;
  delete(id: string): Promise<boolean>;
  getRecent(limit?: number): Promise<SavedJobRecord[]>;
}

export class SavedJobRepository implements ISavedJobRepository {
  private normalizeKey(str?: string | null): string {
    return (str || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  private normalizeUrl(url?: string | null): string {
    return (url || '').trim().toLowerCase().replace(/\/+$/, '');
  }

  private isDuplicate(a: SavedJobRecord, b: SavedJobRecord): boolean {
    if (a.id === b.id) return false;
    const rawA = this.normalizeKey(a.rawText);
    const rawB = this.normalizeKey(b.rawText);
    if (rawA && rawB && rawA === rawB) return true;

    const urlA = this.normalizeUrl(a.formLink);
    const urlB = this.normalizeUrl(b.formLink);
    if (urlA && urlB && urlA === urlB) return true;

    return false;
  }

  private statusPriority(status: SavedJobRecord['status']): number {
    switch (status) {
      case 'applied':
        return 3;
      case 'to-apply':
        return 2;
      case 'needs-review':
        return 1;
      default:
        return 0;
    }
  }

  async getAll(): Promise<SavedJobRecord[]> {
    const list = await indexedDBClient.getAll<SavedJobRecord>(STORES.SAVED_JOBS);

    // Deduplicate any pre-existing duplicate entries in IndexedDB
    const unique: SavedJobRecord[] = [];
    const duplicateIdsToDelete: string[] = [];

    for (const job of list) {
      const existingIdx = unique.findIndex((u) => this.isDuplicate(u, job));
      if (existingIdx === -1) {
        unique.push(job);
      } else {
        const existing = unique[existingIdx];
        const keepNew =
          this.statusPriority(job.status) > this.statusPriority(existing.status) ||
          (this.statusPriority(job.status) === this.statusPriority(existing.status) &&
            new Date(job.updatedAt).getTime() > new Date(existing.updatedAt).getTime());

        if (keepNew) {
          duplicateIdsToDelete.push(existing.id);
          unique[existingIdx] = job;
        } else {
          duplicateIdsToDelete.push(job.id);
        }
      }
    }

    const pendingWrites: Promise<unknown>[] = [];

    for (const dupId of duplicateIdsToDelete) {
      pendingWrites.push(indexedDBClient.delete(STORES.SAVED_JOBS, dupId).catch(() => {}));
    }

    // Retroactive Auto-Healing: Backfill missing jobTitle, company, and form types for existing records
    const healed = unique.map((job) => {
      if (!job.jobTitle || !job.company || (job.type === 'other' && job.formLink)) {
        try {
          const derived = JobExtractorService.extractHeuristically(job.rawText);
          const newTitle = job.jobTitle || derived.jobTitle;
          const newCompany = job.company || derived.company;
          const newType = job.type === 'other' && derived.type !== 'other' ? derived.type : job.type;
          const newFormLink = job.formLink || derived.formLink;

          if (newTitle !== job.jobTitle || newCompany !== job.company || newType !== job.type || newFormLink !== job.formLink) {
            const updated: SavedJobRecord = {
              ...job,
              jobTitle: newTitle,
              company: newCompany,
              type: newType,
              formLink: newFormLink,
              // If title/company/type is now successfully resolved, remove the needs-review tag if it had no errors
              status: job.status === 'needs-review' && (newTitle || newCompany) && !job.extractionError ? 'to-apply' : job.status,
              updatedAt: new Date().toISOString(),
            };
            pendingWrites.push(indexedDBClient.put<SavedJobRecord>(STORES.SAVED_JOBS, updated).catch(() => {}));
            return updated;
          }
        } catch {
          // ignore parsing error
        }
      }
      return job;
    });

    if (pendingWrites.length > 0) {
      await Promise.all(pendingWrites);
    }

    return healed.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getById(id: string): Promise<SavedJobRecord | null> {
    return indexedDBClient.getById<SavedJobRecord>(STORES.SAVED_JOBS, id);
  }

  async save(job: SavedJobRecord): Promise<SavedJobRecord> {
    const existingList = await indexedDBClient.getAll<SavedJobRecord>(STORES.SAVED_JOBS);
    const duplicate = existingList.find((item) => this.isDuplicate(item, job));

    if (duplicate) {
      const merged: SavedJobRecord = {
        ...duplicate,
        ...job,
        id: duplicate.id,
        createdAt: duplicate.createdAt,
        updatedAt: new Date().toISOString(),
        status:
          this.statusPriority(duplicate.status) >= this.statusPriority(job.status)
            ? duplicate.status
            : job.status,
      };
      return indexedDBClient.put<SavedJobRecord>(STORES.SAVED_JOBS, merged);
    }

    return indexedDBClient.put<SavedJobRecord>(STORES.SAVED_JOBS, job);
  }

  async update(id: string, partial: Partial<SavedJobRecord>): Promise<SavedJobRecord> {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error(`Saved job with id ${id} not found.`);
    }

    const updated: SavedJobRecord = {
      ...existing,
      ...partial,
      id: existing.id, // preserve immutable ID
      updatedAt: new Date().toISOString(),
    };

    await indexedDBClient.put<SavedJobRecord>(STORES.SAVED_JOBS, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    return indexedDBClient.delete(STORES.SAVED_JOBS, id);
  }

  async getRecent(limit = 5): Promise<SavedJobRecord[]> {
    const all = await this.getAll();
    return all.slice(0, limit);
  }
}

export const savedJobRepository = new SavedJobRepository();
