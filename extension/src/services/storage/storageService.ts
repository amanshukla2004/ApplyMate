/**
 * storageService — High-level backup export, validated JSON import, and full data wipe
 * across IndexedDB and `chrome.storage.local`.
 * Connects with: `indexedDB.ts`, `chromeStorage.ts`, `Options.tsx`, and `SettingsView.tsx`.
 */
import { indexedDBClient, STORES } from './indexedDB';
import { chromeStorageClient } from './chromeStorage';
import { profileService } from '../profileService';
import {
  UserProfile,
  EducationRecord,
  ExperienceRecord,
  SkillItem,
  ResumeRecord,
  ProjectRecord,
  SavedAnswer,
  ApplicationRecord,
  AppSettings,
  CertificateRecord,
} from '../../types/profile';
import { SavedJobRecord } from '../../types/savedJob';

export interface ExportData {
  exportedAt: string;
  version: string;
  profile: UserProfile | null;
  education: EducationRecord[];
  experience: ExperienceRecord[];
  skills: SkillItem[];
  certificates?: CertificateRecord[];
  resumes: Omit<ResumeRecord, 'blobData'>[];
  projects: ProjectRecord[];
  answers: SavedAnswer[];
  applications: ApplicationRecord[];
  savedJobs?: SavedJobRecord[];
  settings: AppSettings;
}

export class StorageService {
  async exportAllData(): Promise<ExportData> {
    const profiles = await indexedDBClient.getAll<UserProfile>(STORES.PROFILES);
    const education = await indexedDBClient.getAll<EducationRecord>(STORES.EDUCATION);
    const experience = await indexedDBClient.getAll<ExperienceRecord>(STORES.EXPERIENCE);
    const skills = await indexedDBClient.getAll<SkillItem>(STORES.SKILLS);
    const resumes = await indexedDBClient.getAll<ResumeRecord>(STORES.RESUMES);
    const projects = await indexedDBClient.getAll<ProjectRecord>(STORES.PROJECTS);
    const answers = await indexedDBClient.getAll<SavedAnswer>(STORES.ANSWERS);
    const applications = await indexedDBClient.getAll<ApplicationRecord>(STORES.APPLICATIONS);
    const savedJobs = await indexedDBClient.getAll<SavedJobRecord>(STORES.SAVED_JOBS);
    const settings = await chromeStorageClient.getSettings();

    // Fetch certificates
    let certificates: CertificateRecord[] = [];
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      certificates = await new Promise<CertificateRecord[]>((resolve) => {
        chrome.storage.local.get(['applymate_certificates'], (res) => {
          if (chrome.runtime?.lastError || !res) {
            resolve([]);
            return;
          }
          resolve(Array.isArray(res.applymate_certificates) ? res.applymate_certificates : []);
        });
      });
    } else {
      try {
        const raw = localStorage.getItem('applymate_certificates');
        if (raw) certificates = JSON.parse(raw);
      } catch {
        // ignore
      }
    }

    // Strip blobData from exported JSON
    const sanitizedResumes = resumes.map((r) => {
      const { blobData: _, ...rest } = r;
      return rest;
    });

    // Strip sensitive secrets (API keys) from exported backup
    const { aiApiKey: _, ...safeSettings } = settings;

    return {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      profile: profiles[0] || null,
      education,
      experience,
      skills,
      certificates,
      resumes: sanitizedResumes,
      projects,
      answers,
      applications,
      savedJobs,
      settings: safeSettings as AppSettings,
    };
  }

  private sanitizePayload<T>(input: T, depth = 0): T {
    if (depth > 10) return null as unknown as T;
    if (!input || typeof input !== 'object') {
      if (typeof input === 'string' && input.length > 50000) {
        return input.slice(0, 50000) as unknown as T;
      }
      return input;
    }
    if (Array.isArray(input)) {
      const capped = input.slice(0, 1000);
      return capped.map((item) => this.sanitizePayload(item, depth + 1)) as unknown as T;
    }
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
        continue;
      }
      // Never import or overwrite active AI API keys from external JSON backups
      if (k === 'aiApiKey') {
        continue;
      }
      clean[k] = v && typeof v === 'object' ? this.sanitizePayload(v, depth + 1) : (typeof v === 'string' && v.length > 50000 ? v.slice(0, 50000) : v);
    }
    return clean as T;
  }

  private ensureRecordList<T extends { id: string }>(arr: unknown, prefix: string): T[] {
    if (!Array.isArray(arr)) return [];
    const result: T[] = [];
    arr.forEach((item, idx) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return;
      const obj = { ...(item as Record<string, unknown>) };
      if (typeof obj.id !== 'string' || !obj.id.trim()) {
        obj.id = `${prefix}-${Date.now()}-${idx}`;
      }
      result.push(obj as unknown as T);
    });
    return result;
  }

  async importAllData(data: Partial<ExportData>): Promise<boolean> {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Invalid import data format: expected a JSON backup object.');
    }
    const safeData = this.sanitizePayload(data);

    // Pre-validate and normalize all sections before writing to storage
    const normalizedProfile =
      safeData.profile && typeof safeData.profile === 'object' && !Array.isArray(safeData.profile)
        ? { ...safeData.profile, id: 'default-profile' }
        : null;
    const normalizedEdu = this.ensureRecordList<EducationRecord>(safeData.education, 'edu-imp');
    const normalizedExp = this.ensureRecordList<ExperienceRecord>(safeData.experience, 'exp-imp');
    const normalizedSkills = this.ensureRecordList<SkillItem>(safeData.skills, 'skill-imp');
    const normalizedCerts = this.ensureRecordList<CertificateRecord>(safeData.certificates, 'cert-imp');
    const normalizedResumes = this.ensureRecordList<ResumeRecord>(safeData.resumes, 'res-imp');
    const normalizedProjects = this.ensureRecordList<ProjectRecord>(safeData.projects, 'proj-imp').filter((p) => {
      if (!p.name || typeof p.name !== 'string') return false;
      const startsWithAction = /^(achieved|built|coordinated|created|collaborated|designed|developed|implemented|engineered|integrated|spearheaded|automated|delivered|pessimistic|administrative)\b/i.test(p.name);
      return !(p.id.startsWith('proj-parsed-') && startsWithAction && p.name.length > 30);
    });
    const normalizedAnswers = this.ensureRecordList<SavedAnswer>(safeData.answers, 'ans-imp');
    const normalizedApps = this.ensureRecordList<ApplicationRecord>(safeData.applications, 'app-imp');
    const normalizedSavedJobs = this.ensureRecordList<SavedJobRecord>(safeData.savedJobs, 'job-imp');
    const normalizedSettings =
      safeData.settings && typeof safeData.settings === 'object' && !Array.isArray(safeData.settings)
        ? safeData.settings
        : null;

    if (normalizedProfile) {
      await indexedDBClient.put(STORES.PROFILES, normalizedProfile);
    }
    for (const item of normalizedEdu) {
      await indexedDBClient.put(STORES.EDUCATION, item);
    }
    for (const item of normalizedExp) {
      await indexedDBClient.put(STORES.EXPERIENCE, item);
    }
    for (const item of normalizedSkills) {
      await indexedDBClient.put(STORES.SKILLS, item);
    }
    if (safeData.certificates && Array.isArray(safeData.certificates)) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        await new Promise<void>((resolve, reject) => {
          chrome.storage.local.set({ applymate_certificates: normalizedCerts }, () => {
            if (chrome.runtime?.lastError) {
              reject(new Error(chrome.runtime.lastError.message));
              return;
            }
            resolve();
          });
        });
      } else {
        try {
          localStorage.setItem('applymate_certificates', JSON.stringify(normalizedCerts));
        } catch {
          // Ignore storage fallback error
        }
      }
    }
    for (const item of normalizedResumes) {
      await indexedDBClient.put(STORES.RESUMES, item);
    }
    for (const item of normalizedProjects) {
      await indexedDBClient.put(STORES.PROJECTS, item);
    }
    for (const item of normalizedAnswers) {
      await indexedDBClient.put(STORES.ANSWERS, item);
    }
    for (const item of normalizedApps) {
      await indexedDBClient.put(STORES.APPLICATIONS, item);
    }
    for (const item of normalizedSavedJobs) {
      await indexedDBClient.put(STORES.SAVED_JOBS, item);
    }
    // Backward compatibility: If backup has applications with status === 'Saved', populate savedJobs store as well
    if (normalizedApps.length > 0) {
      const existingSavedJobs = await indexedDBClient.getAll<SavedJobRecord>(STORES.SAVED_JOBS);
      for (const app of normalizedApps) {
        if (app.status === 'Saved') {
          const alreadyExists = existingSavedJobs.some(
            (sj) => sj.id === app.id || (sj.company === app.companyName && sj.jobTitle === app.jobTitle)
          );
          if (!alreadyExists) {
            const now = app.applicationDate || app.createdAt || new Date().toISOString();
            const sjRecord: SavedJobRecord = {
              id: app.id || `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              rawText: `${app.jobTitle || 'Job Opening'} at ${app.companyName || 'Target Company'}\n${app.jobUrl || ''}`,
              jobTitle: app.jobTitle || 'Job Opening',
              company: app.companyName || 'Target Company',
              type: 'form',
              formLink: app.jobUrl || null,
              applyEmail: null,
              applyPhone: null,
              requiredSubject: null,
              requiredInstructions: null,
              formQuestions: [],
              deadline: null,
              summary: app.notes || null,
              jobDescription: app.notes || null,
              status: 'to-apply',
              extractionStatus: 'success',
              createdAt: now,
              updatedAt: now,
            };
            await indexedDBClient.put(STORES.SAVED_JOBS, sjRecord);
          }
        }
      }
    }
    if (normalizedSettings) {
      await chromeStorageClient.saveSettings(normalizedSettings);
    }
    profileService.clearCache();
    return true;
  }

  async wipeAllData(): Promise<void> {
    await indexedDBClient.clearAllStores();
    await chromeStorageClient.clearSettings();
    profileService.clearCache();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await new Promise<void>((resolve) => {
        chrome.storage.local.remove(
          [
            'applymate_certificates',
            'happlied_active_profile_id',
            'happlied_profiles_meta',
            'happlied_overview_boost_dismissed',
            'happlied_ai_import_used',
          ],
          () => resolve()
        );
        chrome.storage.session?.remove?.('happlied_ai_import_draft');
      });
    } else {
      try {
        localStorage.removeItem('applymate_certificates');
      } catch {
        // Ignore fallback error
      }
    }
  }
}

export const storageService = new StorageService();
