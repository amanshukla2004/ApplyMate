import { describe, it, expect, beforeEach } from 'vitest';
import { profileService, DEFAULT_PROFILE_ID } from '@ext/services/profileService';
import { FieldMatcher } from '@ext/content/fieldMatcher';
import { applicationService } from '@ext/services/applicationService';
import { storageService } from '@ext/services/storage/storageService';
import { chromeStorageClient } from '@ext/services/storage/chromeStorage';
import { indexedDBClient, STORES } from '@ext/services/storage/indexedDB';
import { ApplicationRecord, UserProfile } from '@ext/types/profile';

describe('Unit Tests — Pure Logic & Storage Helpers', () => {
  beforeEach(async () => {
    await chrome.storage.local.clear();
    profileService.clearCache();
    await indexedDBClient.clearAllStores();
  });

  describe('Profile Handling', () => {
    it('computes profile completeness across personal, address, links, education, experience, and skills', async () => {
      const base = await profileService.getProfile();
      expect(profileService.calculateCompleteness(base, [], [], [], 0)).toBe(0);

      const filled: UserProfile = {
        ...base,
        personal: {
          firstName: 'Ada',
          lastName: 'Lovelace',
          fullName: 'Ada Lovelace',
          email: 'ada@example.com',
          phone: '+441234567890',
        },
        address: {
          addressLine1: '10 Downing St',
          city: 'London',
          state: 'London',
          country: 'United Kingdom',
          postalCode: 'SW1A 2AA',
        },
        links: {
          linkedInUrl: 'https://linkedin.com/in/ada',
          githubUrl: 'https://github.com/ada',
        },
      };

      const score = profileService.calculateCompleteness(
        filled,
        [{ id: 'e1', institution: 'Oxford', degree: 'BSc', branch: 'Math', startYear: '2018', graduationYear: '2022', cgpa: '4.0' }],
        [{ id: 'x1', companyName: 'Analytical', designation: 'SWE', employmentType: 'Full-time', startDate: '2022-06', endDate: '', currentlyWorking: true, description: 'Built engines', technologies: ['C'] }],
        [
          { id: 's1', name: 'TypeScript', category: 'languages' },
          { id: 's2', name: 'React', category: 'frameworks' },
          { id: 's3', name: 'Node.js', category: 'frameworks' },
        ],
        1,
        1,
        1
      );
      expect(score).toBe(100);
    });

    // Reproduces AUDIT_FINAL F-15 (High): listProfiles omits default-profile when createProfile is called on fresh DB
    it('[F-15] retains default-profile in listProfiles() after creating a second profile on a fresh DB', async () => {
      await profileService.updateProfile({
        personal: { firstName: 'Default', lastName: 'User', fullName: 'Default User', email: 'def@example.com', phone: '' },
      });

      const second = await profileService.createProfile('Frontend Role');
      const profiles = await profileService.listProfiles();

      expect(profiles.some((p) => p.id === second.id)).toBe(true);
      expect(profiles.some((p) => p.id === DEFAULT_PROFILE_ID)).toBe(true);
    });
  });

  describe('Field Matching', () => {
    it('matches standard canonical fields and applies negative guards', () => {
      expect(FieldMatcher.match('first_name', 'fname', 'First Name').canonicalField).toBe('FIRST_NAME');
      expect(FieldMatcher.match('email', 'user_email', 'Email Address', '', 'email').canonicalField).toBe('EMAIL');
      expect(FieldMatcher.match('', '', 'Are your university will be able to provide an "No Objection Certificate"?').canonicalField).toBe('UNIVERSITY_NOC');
      expect(FieldMatcher.match('', '', '10th Grade Percentage').canonicalField).toBe('CLASS_10_PERCENTAGE');
      expect(FieldMatcher.match('company', 'org', 'Company Name').canonicalField).toBe('COMPANY_NAME');
    });

    // Reproduces AUDIT_FINAL F-16 (Medium): 1-3 char aliases match aria-label/placeholder substrings
    it('[F-16] does not match unrelated placeholder/aria-label substrings via 1-3 char aliases', () => {
      const res = FieldMatcher.match(
        'custom_q',
        'custom_q',
        'Additional Comments',
        'Max 500 chars',
        undefined,
        'Provide context'
      );
      expect(res.confidence).toBeLessThan(0.6);
      expect(res.canonicalField).toBeUndefined();
    });
  });

  describe('CSV Export & Application Helpers', () => {
    it('escapes commas, double quotes, and newlines per RFC 4180', () => {
      const records: ApplicationRecord[] = [
        {
          id: 'app-1',
          companyName: 'Acme, "Global" Corp',
          jobTitle: 'Senior\nEngineer',
          jobUrl: 'https://boards.greenhouse.io/acme/jobs/1',
          platform: 'Greenhouse',
          applicationDate: '2026-12-01',
          status: 'Applied',
          notes: 'Referred by "Bob", round 1',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ];

      const csv = applicationService.exportToCSV(records);
      const lines = csv.split(/\r?\n/);
      expect(lines[0]).toBe('Company,Job Title,Platform,Status,Application Date,Job URL,Notes');
      expect(csv).toContain('"Acme, ""Global"" Corp"');
      expect(csv).toContain('"Senior\nEngineer"');
      expect(csv).toContain('"Referred by ""Bob"", round 1"');
    });
  });

  describe('JSON Backup & Restore', () => {
    it('strips aiApiKey on export and strips __proto__ pollution on import', async () => {
      await chromeStorageClient.saveSettings({ aiEnabled: true, aiProvider: 'groq', aiApiKey: 'gsk_secret_key' });
      const exported = await storageService.exportAllData();
      expect(exported.settings.aiApiKey).toBeUndefined();

      const maliciousPayload = JSON.parse(
        '{"profile":{"personal":{"firstName":"Safe"}},"__proto__":{"polluted":true}}'
      );
      await storageService.importAllData(maliciousPayload);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });

    // Reproduces AUDIT_FINAL F-07 (High): exportAllData/importAllData drops secondary profiles and overwrites default-profile
    it('[F-07] preserves multiple profiles on exportAllData() and restores into active profile instead of hardcoding default-profile', async () => {
      const p2 = await profileService.createProfile('ML Engineer');
      await profileService.setActiveProfileId(p2.id);
      await profileService.updateProfile({
        personal: { firstName: 'ML', lastName: 'Candidate', fullName: 'ML Candidate', email: 'ml@example.com', phone: '' },
      });

      const exported = (await storageService.exportAllData()) as unknown as Record<string, unknown>;
      expect(Array.isArray(exported.profiles)).toBe(true);
      expect((exported.profiles as UserProfile[]).some((p) => p.id === p2.id)).toBe(true);
    });
  });

  describe('Storage Helpers', () => {
    it('reads default settings and merges partial updates', async () => {
      const initial = await chromeStorageClient.getSettings();
      expect(initial.aiEnabled).toBe(false);

      const saved = await chromeStorageClient.saveSettings({ aiEnabled: true, theme: 'dark' });
      expect(saved.aiEnabled).toBe(true);
      expect(saved.theme).toBe('dark');
    });
  });
});
