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
          resolve(res.applymate_certificates || []);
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

  async importAllData(data: Partial<ExportData>): Promise<boolean> {
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid import data format');
    }
    const safeData = this.sanitizePayload(data);

    if (safeData.profile) {
      await indexedDBClient.put(STORES.PROFILES, safeData.profile);
    }
    if (safeData.education && Array.isArray(safeData.education)) {
      for (const item of safeData.education) {
        await indexedDBClient.put(STORES.EDUCATION, item);
      }
    }
    if (safeData.experience && Array.isArray(safeData.experience)) {
      for (const item of safeData.experience) {
        await indexedDBClient.put(STORES.EXPERIENCE, item);
      }
    }
    if (safeData.skills && Array.isArray(safeData.skills)) {
      for (const item of safeData.skills) {
        await indexedDBClient.put(STORES.SKILLS, item);
      }
    }
    if (safeData.certificates && Array.isArray(safeData.certificates)) {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        await new Promise<void>((resolve) => {
          chrome.storage.local.set({ applymate_certificates: safeData.certificates }, () => resolve());
        });
      } else {
        localStorage.setItem('applymate_certificates', JSON.stringify(safeData.certificates));
      }
    }
    if (safeData.projects && Array.isArray(safeData.projects)) {
      // Filter out stale broken project fragments (sentence fragments starting with action verbs)
      const cleanProjects = safeData.projects.filter((p) => {
        if (!p.name) return false;
        const startsWithAction = /^(achieved|built|coordinated|created|collaborated|designed|developed|implemented|engineered|integrated|spearheaded|automated|delivered|pessimistic|administrative)\b/i.test(p.name);
        return !(p.id.startsWith('proj-parsed-') && startsWithAction && p.name.length > 30);
      });
      for (const item of cleanProjects) {
        await indexedDBClient.put(STORES.PROJECTS, item);
      }
    }
    if (safeData.answers && Array.isArray(safeData.answers)) {
      for (const item of safeData.answers) {
        await indexedDBClient.put(STORES.ANSWERS, item);
      }
    }
    if (safeData.applications && Array.isArray(safeData.applications)) {
      for (const item of safeData.applications) {
        await indexedDBClient.put(STORES.APPLICATIONS, item);
      }
    }
    if (safeData.savedJobs && Array.isArray(safeData.savedJobs)) {
      for (const item of safeData.savedJobs) {
        await indexedDBClient.put(STORES.SAVED_JOBS, item);
      }
    }
    // Backward compatibility: If backup has applications with status === 'Saved', populate savedJobs store as well
    if (safeData.applications && Array.isArray(safeData.applications)) {
      const existingSavedJobs = await indexedDBClient.getAll<SavedJobRecord>(STORES.SAVED_JOBS);
      for (const app of safeData.applications) {
        if (app.status === 'Saved') {
          const alreadyExists = existingSavedJobs.some(
            (sj) => sj.id === app.id || (sj.company === app.companyName && sj.jobTitle === app.jobTitle)
          );
          if (!alreadyExists) {
            const now = app.applicationDate || app.createdAt || new Date().toISOString();
            const sjRecord: SavedJobRecord = {
              id: app.id || `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              rawText: `${app.jobTitle} at ${app.companyName}\n${app.jobUrl || ''}`,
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
    if (safeData.settings) {
      await chromeStorageClient.saveSettings(safeData.settings);
    }
    profileService.clearCache();
    return true;
  }

  async wipeAllData(): Promise<void> {
    await indexedDBClient.clearAllStores();
    await chromeStorageClient.clearSettings();
    profileService.clearCache();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove(['applymate_certificates']);
    } else {
      localStorage.removeItem('applymate_certificates');
    }
  }
}

export const storageService = new StorageService();
