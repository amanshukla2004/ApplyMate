/*
 * Purpose: Manages multi-profile CRUD, active profile switching, profile-scoped Education/Experience/Skills CRUD, and readiness completeness scoring.
 * Main exports/functions: DEFAULT_PROFILE_ID, ProfileService class and singleton `profileService` (getActiveProfileId, setActiveProfileId, listProfiles, createProfile, renameProfile, deleteProfile, getProfile, updateProfile, getEducation, saveEducation, deleteEducation, getExperience, saveExperience, deleteExperience, getSkills, saveSkills, addSkill, deleteSkill, calculateCompleteness, clearCache).
 * Connections: Imports indexedDBClient/STORES (storage/indexedDB.ts) and profile types; touches chrome.storage.local keys 'happlied_active_profile_id' and 'happlied_profiles_meta' plus IDB stores profiles, education, experience, skills; imported by serviceWorker.ts, messageRouter.ts, projectService.ts, Popup.tsx, SidePanel.tsx, Options.tsx.
 * Assumptions/risks: Uses in-memory caches (`cachedActiveProfileId`, `cachedProfilesMeta`) and read-modify-write on chrome.storage.local without locking; cache can go stale across contexts if chrome.storage.onChanged is not observed.
 */
/**
 * ProfileService — Manages user profiles (multi-profile CRUD, active profile switching)
 * and profile-scoped Education, Experience, and Skills records in IndexedDB.
 * Connects with: `indexedDBClient` (storage/indexedDB.ts), `Options.tsx`, `ProfilesView.tsx`,
 * `SidePanel.tsx`, and `background/messageRouter.ts`.
 */
import { indexedDBClient, STORES } from './storage/indexedDB';
import {
  UserProfile,
  EducationRecord,
  ExperienceRecord,
  SkillItem,
  JobPreferences,
} from '../types/profile';

export const DEFAULT_PROFILE_ID = 'default-profile';

const INITIAL_PROFILE: UserProfile = {
  id: DEFAULT_PROFILE_ID,
  personal: {
    firstName: '',
    lastName: '',
    fullName: '',
    email: '',
    phone: '',
  },
  address: {
    addressLine1: '',
    city: '',
    state: '',
    country: '',
    postalCode: '',
  },
  links: {
    linkedInUrl: '',
    githubUrl: '',
  },
  preferences: {
    preferredTitles: [],
    employmentType: ['Full-time'],
    preferredLocations: [],
    workModel: 'Flexible',
    willingToRelocate: false,
    workAuthorizationStatus: '',
    requiresVisaSponsorship: false,
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export interface ProfileMeta {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

const ACTIVE_PROFILE_KEY = 'happlied_active_profile_id';
const PROFILES_META_KEY = 'happlied_profiles_meta';

const getStorageLocal = (): chrome.storage.LocalStorageArea | null => {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) return chrome.storage.local;
  } catch {
    // Ignore
  }
  return null;
};

export class ProfileService {
  private cachedProfile: UserProfile | null = null;
  private cachedEducation: EducationRecord[] | null = null;
  private cachedExperience: ExperienceRecord[] | null = null;
  private cachedSkills: SkillItem[] | null = null;
  private memoryActiveProfileId: string = DEFAULT_PROFILE_ID;
  private memoryProfilesMeta: ProfileMeta[] = [];

  constructor() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.onChanged?.addListener) {
        chrome.storage.onChanged.addListener((changes, areaName) => {
          if (areaName === 'local' && (changes[ACTIVE_PROFILE_KEY] || changes[PROFILES_META_KEY])) {
            this.clearCache();
          }
        });
      }
    } catch {
      // Ignore in non-extension environments
    }
  }

  async getActiveProfileId(): Promise<string> {
    const storage = getStorageLocal();
    if (!storage) return this.memoryActiveProfileId;
    return new Promise((resolve) => {
      storage.get([ACTIVE_PROFILE_KEY], (res) => {
        const id = res?.[ACTIVE_PROFILE_KEY];
        resolve(typeof id === 'string' && id ? id : this.memoryActiveProfileId);
      });
    });
  }

  async setActiveProfileId(id: string): Promise<void> {
    this.memoryActiveProfileId = id;
    this.clearCache();
    const storage = getStorageLocal();
    if (storage) {
      await new Promise<void>((resolve) => storage.set({ [ACTIVE_PROFILE_KEY]: id }, () => resolve()));
    }
  }

  async listProfiles(): Promise<ProfileMeta[]> {
    const storage = getStorageLocal();
    const defaultMeta = (): ProfileMeta => {
      const now = new Date().toISOString();
      return { id: DEFAULT_PROFILE_ID, name: 'Default Profile', createdAt: now, updatedAt: now };
    };
    if (!storage) {
      return this.memoryProfilesMeta.length > 0 ? this.memoryProfilesMeta : [defaultMeta()];
    }
    return new Promise((resolve) => {
      storage.get([PROFILES_META_KEY], (res) => {
        const list = res?.[PROFILES_META_KEY];
        if (Array.isArray(list) && list.length > 0) {
          resolve(list);
        } else {
          resolve([defaultMeta()]);
        }
      });
    });
  }

  private async saveProfilesMeta(list: ProfileMeta[]): Promise<void> {
    this.memoryProfilesMeta = list;
    const storage = getStorageLocal();
    if (storage) {
      await new Promise<void>((resolve) => storage.set({ [PROFILES_META_KEY]: list }, () => resolve()));
    }
  }

  async createProfile(name: string, duplicateFromId?: string): Promise<ProfileMeta> {
    const now = new Date().toISOString();
    const id = `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const meta: ProfileMeta = { id, name: name.trim() || 'New Profile', createdAt: now, updatedAt: now };
    const list = await this.listProfiles();
    const hasDefault = list.some((p) => p.id === DEFAULT_PROFILE_ID);
    const baseList = hasDefault
      ? list
      : [{ id: DEFAULT_PROFILE_ID, name: 'Default Profile', createdAt: now, updatedAt: now }, ...list];
    await this.saveProfilesMeta([...baseList, meta]);

    const baseProfile: UserProfile = duplicateFromId
      ? {
          ...(await this.getProfileById(duplicateFromId)),
          id,
          createdAt: now,
          updatedAt: now,
        }
      : { ...INITIAL_PROFILE, id, createdAt: now, updatedAt: now };
    await indexedDBClient.put(STORES.PROFILES, baseProfile);

    if (duplicateFromId) {
      const [edus, exps, skills, projs] = await Promise.all([
        indexedDBClient.getAll<EducationRecord & { profileId?: string }>(STORES.EDUCATION),
        indexedDBClient.getAll<ExperienceRecord & { profileId?: string }>(STORES.EXPERIENCE),
        indexedDBClient.getAll<SkillItem & { profileId?: string }>(STORES.SKILLS),
        indexedDBClient.getAll<any>(STORES.PROJECTS),
      ]);
      const belongsToSrc = (r: { profileId?: string }) => (r.profileId || DEFAULT_PROFILE_ID) === duplicateFromId;
      for (const e of edus.filter(belongsToSrc)) {
        await indexedDBClient.put(STORES.EDUCATION, { ...e, id: `${id}:${e.id}`, profileId: id });
      }
      for (const x of exps.filter(belongsToSrc)) {
        await indexedDBClient.put(STORES.EXPERIENCE, { ...x, id: `${id}:${x.id}`, profileId: id });
      }
      for (const s of skills.filter(belongsToSrc)) {
        await indexedDBClient.put(STORES.SKILLS, { ...s, id: `${id}:${s.id}`, profileId: id });
      }
      for (const p of projs.filter(belongsToSrc)) {
        await indexedDBClient.put(STORES.PROJECTS, { ...p, id: `${id}:${p.id}`, profileId: id });
      }
    }

    return meta;
  }

  async renameProfile(id: string, name: string): Promise<void> {
    const list = await this.listProfiles();
    const next = list.map((p) => (p.id === id ? { ...p, name: name.trim() || p.name, updatedAt: new Date().toISOString() } : p));
    await this.saveProfilesMeta(next);
  }

  async deleteProfile(id: string): Promise<void> {
    const list = await this.listProfiles();
    if (list.length <= 1) return;
    const next = list.filter((p) => p.id !== id);
    await this.saveProfilesMeta(next);
    await indexedDBClient.delete(STORES.PROFILES, id);

    // Clean up profile-scoped records so no orphaned data remains
    const [edus, exps, skills, projs] = await Promise.all([
      indexedDBClient.getAll<EducationRecord & { profileId?: string }>(STORES.EDUCATION),
      indexedDBClient.getAll<ExperienceRecord & { profileId?: string }>(STORES.EXPERIENCE),
      indexedDBClient.getAll<SkillItem & { profileId?: string }>(STORES.SKILLS),
      indexedDBClient.getAll<{ id: string; profileId?: string }>(STORES.PROJECTS),
    ]);
    for (const e of edus) if ((e.profileId || DEFAULT_PROFILE_ID) === id) await indexedDBClient.delete(STORES.EDUCATION, e.id);
    for (const x of exps) if ((x.profileId || DEFAULT_PROFILE_ID) === id) await indexedDBClient.delete(STORES.EXPERIENCE, x.id);
    for (const s of skills) if ((s.profileId || DEFAULT_PROFILE_ID) === id) await indexedDBClient.delete(STORES.SKILLS, s.id);
    for (const p of projs) if ((p.profileId || DEFAULT_PROFILE_ID) === id) await indexedDBClient.delete(STORES.PROJECTS, p.id);

    const active = await this.getActiveProfileId();
    if (active === id) {
      await this.setActiveProfileId(next[0].id);
    }
  }

  private async getProfileById(id: string): Promise<UserProfile> {
    const profile = await indexedDBClient.getById<UserProfile>(STORES.PROFILES, id);
    if (!profile) {
      const fresh = { ...INITIAL_PROFILE, id };
      await indexedDBClient.put(STORES.PROFILES, fresh);
      return fresh;
    }
    return profile;
  }

  private belongsToActive(record: { profileId?: string }, activeId: string): boolean {
    return (record.profileId || DEFAULT_PROFILE_ID) === activeId;
  }

  private scopedId(rawId: string, activeId: string): string {
    if (activeId === DEFAULT_PROFILE_ID) return rawId;
    return rawId.startsWith(`${activeId}:`) ? rawId : `${activeId}:${rawId}`;
  }

  clearCache(): void {
    this.cachedProfile = null;
    this.cachedEducation = null;
    this.cachedExperience = null;
    this.cachedSkills = null;
  }

  async getProfile(): Promise<UserProfile> {
    if (this.cachedProfile) {
      return this.cachedProfile;
    }
    const activeId = await this.getActiveProfileId();
    const profile = await this.getProfileById(activeId);
    this.cachedProfile = profile;
    return profile;
  }

  async updateProfile(updates: Partial<UserProfile>): Promise<UserProfile> {
    const current = await this.getProfile();
    const updated: UserProfile = {
      ...current,
      ...updates,
      personal: { ...current.personal, ...(updates.personal || {}) },
      address: { ...current.address, ...(updates.address || {}) },
      links: { ...current.links, ...(updates.links || {}) },
      preferences: { ...current.preferences, ...(updates.preferences || {}) },
      updatedAt: new Date().toISOString(),
    };
    // Ensure fullName is synchronized if firstName or lastName changes
    if (updated.personal.firstName || updated.personal.lastName) {
      updated.personal.fullName = `${updated.personal.firstName} ${updated.personal.lastName}`.trim();
    }
    const saved = await indexedDBClient.put(STORES.PROFILES, updated);
    this.cachedProfile = saved;
    return saved;
  }

  async updatePreferences(preferences: Partial<JobPreferences>): Promise<UserProfile> {
    const current = await this.getProfile();
    return this.updateProfile({
      preferences: { ...current.preferences, ...preferences },
    });
  }

  // Education CRUD
  async getEducation(): Promise<EducationRecord[]> {
    if (this.cachedEducation) return this.cachedEducation;
    const activeId = await this.getActiveProfileId();
    const res = await indexedDBClient.getAll<EducationRecord & { profileId?: string }>(STORES.EDUCATION);
    const filtered = res.filter((r) => this.belongsToActive(r, activeId));
    this.cachedEducation = filtered;
    return filtered;
  }

  async saveEducation(record: EducationRecord): Promise<EducationRecord> {
    const activeId = await this.getActiveProfileId();
    const scoped = { ...record, id: this.scopedId(record.id, activeId), profileId: activeId };
    const saved = await indexedDBClient.put(STORES.EDUCATION, scoped);
    this.cachedEducation = null;
    return saved;
  }

  async deleteEducation(id: string): Promise<boolean> {
    const res = await indexedDBClient.delete(STORES.EDUCATION, id);
    this.cachedEducation = null;
    return res;
  }

  // Experience CRUD
  async getExperience(): Promise<ExperienceRecord[]> {
    if (this.cachedExperience) return this.cachedExperience;
    const activeId = await this.getActiveProfileId();
    const res = await indexedDBClient.getAll<ExperienceRecord & { profileId?: string }>(STORES.EXPERIENCE);
    const filtered = res.filter((r) => this.belongsToActive(r, activeId));
    this.cachedExperience = filtered;
    return filtered;
  }

  async saveExperience(record: ExperienceRecord): Promise<ExperienceRecord> {
    const activeId = await this.getActiveProfileId();
    const scoped = { ...record, id: this.scopedId(record.id, activeId), profileId: activeId };
    const saved = await indexedDBClient.put(STORES.EXPERIENCE, scoped);
    this.cachedExperience = null;
    return saved;
  }

  async deleteExperience(id: string): Promise<boolean> {
    const res = await indexedDBClient.delete(STORES.EXPERIENCE, id);
    this.cachedExperience = null;
    return res;
  }

  // Skills CRUD
  async getSkills(): Promise<SkillItem[]> {
    if (this.cachedSkills) return this.cachedSkills;
    const activeId = await this.getActiveProfileId();
    const res = await indexedDBClient.getAll<SkillItem & { profileId?: string }>(STORES.SKILLS);
    const filtered = res.filter((r) => this.belongsToActive(r, activeId));
    this.cachedSkills = filtered;
    return filtered;
  }

  async saveSkill(skill: SkillItem): Promise<SkillItem> {
    const activeId = await this.getActiveProfileId();
    const scoped = { ...skill, id: this.scopedId(skill.id, activeId), profileId: activeId };
    const saved = await indexedDBClient.put(STORES.SKILLS, scoped);
    this.cachedSkills = null;
    return saved;
  }

  async deleteSkill(id: string): Promise<boolean> {
    const res = await indexedDBClient.delete(STORES.SKILLS, id);
    this.cachedSkills = null;
    return res;
  }

  // Profile Completeness Score (0-100%)
  calculateCompleteness(
    profile: UserProfile,
    education: EducationRecord[],
    experience: ExperienceRecord[],
    skills: SkillItem[],
    resumesCount: number,
    projectsCount: number = 0,
    certificatesCount: number = 0
  ): number {
    let score = 0;
    // Personal (25%)
    if (profile?.personal?.firstName) score += 5;
    if (profile?.personal?.lastName) score += 5;
    if (profile?.personal?.email) score += 10;
    if (profile?.personal?.phone) score += 5;

    // Address (10%)
    if (profile?.address?.city && profile?.address?.country) score += 10;
    else if (profile?.address?.city || profile?.address?.country) score += 5;

    // Links (15%)
    if (profile?.links?.linkedInUrl) score += 10;
    if (profile?.links?.githubUrl) score += 5;

    // Education (10%)
    const hasRealEdu = education?.some(e => Boolean(e.institution && e.institution.trim() !== '' && e.institution.trim() !== 'N/A'));
    if (hasRealEdu) score += 10;

    // Experience (15%)
    if (experience?.length > 0) score += 15;

    // Skills (10%)
    if (skills?.length >= 3) score += 10;
    else if (skills?.length > 0) score += 5;

    // Projects (5%)
    if (projectsCount > 0) score += 5;

    // Certificates (5%)
    if (certificatesCount > 0) score += 5;

    // Active Resume (5%)
    if (resumesCount > 0) score += 5;

    return Math.min(100, score);
  }
}

export const profileService = new ProfileService();
