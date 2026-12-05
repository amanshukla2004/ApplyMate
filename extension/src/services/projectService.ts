/*
 * Purpose: Manages profile-scoped technical Project records in IndexedDB.
 * Main exports/functions: ProjectService class and singleton `projectService` (getProjects, saveProject, deleteProject).
 * Connections: Imports indexedDBClient/STORES (storage/indexedDB.ts), profileService (profileService.ts), and ProjectRecord (types/profile.ts); touches IDB store 'projects'; imported by serviceWorker.ts, messageRouter.ts, Options.tsx, SidePanel.tsx.
 * Assumptions/risks: Filters projects by active profileId in memory after reading all records from IDB `projects` store.
 */
/**
 * ProjectService — Manages profile-scoped Project records in IndexedDB.
 * Connects with: `indexedDBClient` (storage/indexedDB.ts), `profileService.ts`,
 * `Options.tsx`, `ProjectsView.tsx`, and `aiService.ts`.
 */
import { indexedDBClient, STORES } from './storage/indexedDB';
import { ProjectRecord } from '../types/profile';
import { DEFAULT_PROFILE_ID, profileService } from './profileService';

export class ProjectService {
  async getProjects(): Promise<ProjectRecord[]> {
    const activeId = await profileService.getActiveProfileId();
    const all = await indexedDBClient.getAll<ProjectRecord & { profileId?: string }>(STORES.PROJECTS);
    return all.filter((p) => (p.profileId || DEFAULT_PROFILE_ID) === activeId);
  }

  async getProjectById(id: string): Promise<ProjectRecord | null> {
    return indexedDBClient.getById<ProjectRecord>(STORES.PROJECTS, id);
  }

  async saveProject(project: ProjectRecord): Promise<ProjectRecord> {
    const activeId = await profileService.getActiveProfileId();
    const id = activeId === DEFAULT_PROFILE_ID || project.id.startsWith(`${activeId}:`)
      ? project.id
      : `${activeId}:${project.id}`;
    return indexedDBClient.put(STORES.PROJECTS, { ...project, id, profileId: activeId } as ProjectRecord);
  }

  async deleteProject(id: string): Promise<boolean> {
    return indexedDBClient.delete(STORES.PROJECTS, id);
  }

  async searchProjectsByTech(techQuery: string): Promise<ProjectRecord[]> {
    const projects = await this.getProjects();
    const normalized = techQuery.toLowerCase().trim();
    return projects.filter((p) =>
      p.technologies.some((t) => t.toLowerCase().includes(normalized)) ||
      p.name.toLowerCase().includes(normalized) ||
      p.shortDescription.toLowerCase().includes(normalized)
    );
  }
}

export const projectService = new ProjectService();
