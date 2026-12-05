/*
 * Purpose: Manages job application pipeline CRUD, URL/company deduplication, ATS platform detection, auth-page filtering, statistics, and RFC 4180 CSV export.
 * Main exports/functions: ApplicationService class and singleton `applicationService` (getApplications, saveApplication, updateStatus, deleteApplication, getStats, exportToCSV, isAuthOrLoginPage, isInvalidJobTitle, detectPlatformFromUrl).
 * Connections: Imports indexedDBClient/STORES (storage/indexedDB.ts) and ApplicationRecord/ApplicationStatus (types/profile.ts); imported by messageRouter.ts, Popup.tsx, SidePanel.tsx, Options.tsx, PipelineView.tsx.
 * Assumptions/risks: Application records are global (not profile-scoped); CSV export quotes cells via escapeCsvCell.
 */
import { indexedDBClient, STORES } from './storage/indexedDB';
import { ApplicationRecord, ApplicationStatus } from '../types/profile';

export interface ApplicationStats {
  total: number;
  applied: number;
  interview: number;
  offer: number;
  rejected: number;
  activeCount: number;
}

export class ApplicationService {
  async getApplications(): Promise<ApplicationRecord[]> {
    const records = await indexedDBClient.getAll<ApplicationRecord>(STORES.APPLICATIONS);
    // Sort descending by applicationDate
    return records.sort((a, b) => new Date(b.applicationDate).getTime() - new Date(a.applicationDate).getTime());
  }

  async getApplicationById(id: string): Promise<ApplicationRecord | null> {
    return indexedDBClient.getById<ApplicationRecord>(STORES.APPLICATIONS, id);
  }

  isAuthOrLoginPage(url: string, title?: string): boolean {
    const u = (url || '').toLowerCase();
    const t = (title || '').toLowerCase().trim();

    // 1. Auth URL patterns
    const authUrlPatterns = [
      /\/login(?:\/|\?|#|$)/,
      /\/signin(?:\/|\?|#|$)/,
      /\/sign-in(?:\/|\?|#|$)/,
      /\/auth(?:\/|\?|#|$)/,
      /\/oauth(?:\/|\?|#|$)/,
      /\/sso(?:\/|\?|#|$)/,
      /\/session(?:\/|\?|#|$)/,
      /\/password(?:\/|\?|#|$)/,
      /\/checkpoint(?:\/|\?|#|$)/,
      /\/authenticate(?:\/|\?|#|$)/,
      /\/register(?:\/|\?|#|$)/,
      /\/signup(?:\/|\?|#|$)/,
      /\/sign-up(?:\/|\?|#|$)/,
      /\/accounts\/login/i,
      /\/user\/login/i,
    ];

    if (authUrlPatterns.some((pattern) => pattern.test(u))) {
      return true;
    }

    // 2. Auth title keywords
    const authTitleKeywords = [
      'sign in',
      'log in',
      'login',
      'signin',
      'authentication',
      'reset password',
      'forgot password',
      'create account',
      'register',
      'sign up',
      'one-time password',
      'two-factor',
    ];

    if (authTitleKeywords.some((kw) => t.includes(kw))) {
      return true;
    }

    return false;
  }

  isInvalidJobTitle(title: string): boolean {
    const t = (title || '').toLowerCase().trim();
    if (!t || t.length < 2) return true;

    // Words that clearly describe auth or non-job utility pages
    const invalidPrefixes = [
      /^sign in/i,
      /^log in/i,
      /^login/i,
      /^signin/i,
      /^auth/i,
      /^register/i,
      /^signup/i,
      /^reset password/i,
      /^forgot password/i,
      /^welcome/i,
      /^home/i,
      /^dashboard/i,
      /^untitled/i,
      /^portal/i,
      /^verify/i,
      /^checkout/i,
      /^search/i,
      /^error/i,
      /^404/i,
      /^page not found/i,
    ];

    return invalidPrefixes.some((p) => p.test(t));
  }

  private normalizeJobUrl(rawUrl?: string): string {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      // Strip tracking params while preserving job-identifying query params (gh_jid, jobId, jk, etc.)
      const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref', 'source', 'gh_src'];
      trackingParams.forEach((p) => parsed.searchParams.delete(p));
      const query = parsed.searchParams.toString();
      const path = parsed.pathname.replace(/\/+$/, '');
      return `${parsed.origin.toLowerCase()}${path.toLowerCase()}${query ? `?${query}` : ''}`;
    } catch {
      return trimmed.replace(/\/+$/, '').toLowerCase();
    }
  }

  async findDuplicate(companyName: string, jobTitle: string, jobUrl?: string): Promise<ApplicationRecord | null> {
    const records = await this.getApplications();
    const cleanComp = (companyName || '').toLowerCase().trim();
    const cleanRole = (jobTitle || '').toLowerCase().trim();
    const cleanUrl = this.normalizeJobUrl(jobUrl);
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const nowMs = Date.now();

    for (const rec of records) {
      const recUrl = this.normalizeJobUrl(rec.jobUrl);

      // Same URL match
      if (cleanUrl && recUrl && cleanUrl === recUrl) {
        return rec;
      }

      // Same company + role within recent timeframe (7 days)
      const recComp = (rec.companyName || '').toLowerCase().trim();
      const recRole = (rec.jobTitle || '').toLowerCase().trim();
      const recTime = new Date(rec.applicationDate || rec.createdAt || 0).getTime();
      const within7Days = Number.isFinite(recTime) ? Math.abs(nowMs - recTime) <= sevenDaysMs : true;

      if (cleanComp && cleanRole && recComp === cleanComp && recRole === cleanRole && within7Days) {
        return rec;
      }
    }

    return null;
  }

  async saveApplication(app: ApplicationRecord): Promise<ApplicationRecord> {
    // If an application with same URL or company+role already exists, update instead of duplicating
    const existing = await this.findDuplicate(app.companyName, app.jobTitle, app.jobUrl);
    const now = new Date().toISOString();

    if (existing && existing.id !== app.id) {
      const merged: ApplicationRecord = {
        ...existing,
        ...app,
        id: existing.id,
        createdAt: existing.createdAt || now,
        updatedAt: now,
      };
      return indexedDBClient.put(STORES.APPLICATIONS, merged);
    }

    const updated: ApplicationRecord = {
      ...app,
      updatedAt: now,
      createdAt: app.createdAt || now,
    };
    return indexedDBClient.put(STORES.APPLICATIONS, updated);
  }

  async updateStatus(id: string, status: ApplicationStatus): Promise<ApplicationRecord | null> {
    const app = await this.getApplicationById(id);
    if (!app) return null;
    app.status = status;
    return this.saveApplication(app);
  }

  async deleteApplication(id: string): Promise<boolean> {
    return indexedDBClient.delete(STORES.APPLICATIONS, id);
  }

  async getStats(): Promise<ApplicationStats> {
    const apps = await this.getApplications();
    return {
      total: apps.length,
      applied: apps.filter((a) => a.status === 'Applied').length,
      interview: apps.filter((a) => a.status === 'Interview' || a.status === 'Assessment').length,
      offer: apps.filter((a) => a.status === 'Offer').length,
      rejected: apps.filter((a) => a.status === 'Rejected').length,
      activeCount: apps.filter((a) => ['Applied', 'Assessment', 'Interview'].includes(a.status)).length,
    };
  }

  detectPlatformFromUrl(url: string): string {
    const u = (url || '').toLowerCase();
    if (u.includes('greenhouse.io')) return 'Greenhouse';
    if (u.includes('lever.co')) return 'Lever';
    if (u.includes('myworkdayjobs.com') || u.includes('workday.com')) return 'Workday';
    if (u.includes('ashbyhq.com')) return 'Ashby';
    if (u.includes('zohorecruit.') || u.includes('zohopublic.') || u.includes('recruit.zoho.')) return 'Zoho Recruit';
    if (u.includes('linkedin.com')) return 'LinkedIn';
    if (u.includes('docs.google.com/forms') || u.includes('forms.gle')) return 'Google Forms';
    if (u.includes('indeed.com')) return 'Indeed';
    if (u.includes('smartrecruiters.com')) return 'SmartRecruiters';
    if (u.includes('bamboohr.com')) return 'BambooHR';
    if (u.includes('jobvite.com')) return 'Jobvite';
    if (u.includes('rippling.com')) return 'Rippling';
    return 'Company Portal';
  }

  private escapeCsvCell(val?: string | null): string {
    const str = String(val ?? '');
    // Neutralize CSV formula injection (CWE-1236)
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  exportToCSV(applications: ApplicationRecord[]): string {
    const headers = ['Company', 'Job Title', 'Platform', 'Status', 'Application Date', 'Job URL', 'Notes'];
    const rows = applications.map((app) => [
      this.escapeCsvCell(app.companyName),
      this.escapeCsvCell(app.jobTitle),
      this.escapeCsvCell(app.platform || this.detectPlatformFromUrl(app.jobUrl) || 'Direct'),
      this.escapeCsvCell(app.status),
      this.escapeCsvCell(app.applicationDate),
      this.escapeCsvCell(app.jobUrl),
      this.escapeCsvCell(app.notes),
    ]);
    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  }
}

export const applicationService = new ApplicationService();
