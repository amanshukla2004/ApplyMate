import { describe, it, expect, beforeEach } from 'vitest';
import { applicationService } from '../src/services/applicationService';
import { ApplicationRecord } from '../src/types/profile';

describe('ApplicationTracker & Submission Defense Suite', () => {
  beforeEach(async () => {
    // Clear existing applications
    const apps = await applicationService.getApplications();
    for (const app of apps) {
      await applicationService.deleteApplication(app.id);
    }
  });

  describe('Auth & Login Page Detection', () => {
    it('detects authentication and login URLs correctly', () => {
      expect(applicationService.isAuthOrLoginPage('https://codevita.tcsapps.com/login')).toBe(true);
      expect(applicationService.isAuthOrLoginPage('https://accounts.google.com/signin')).toBe(true);
      expect(applicationService.isAuthOrLoginPage('https://example.com/auth/oauth/callback')).toBe(true);
      expect(applicationService.isAuthOrLoginPage('https://company.workday.com/wday/auth/session')).toBe(true);
      expect(applicationService.isAuthOrLoginPage('https://lever.co/user/login?redirect=%2F')).toBe(true);
    });

    it('detects authentication page titles correctly', () => {
      expect(applicationService.isAuthOrLoginPage('https://codevita.com', 'Sign in to TCS CodeVita')).toBe(true);
      expect(applicationService.isAuthOrLoginPage('https://greenhouse.io', 'Log In - Greenhouse Software')).toBe(true);
      expect(applicationService.isAuthOrLoginPage('https://myworkday.com', 'Welcome - Sign In')).toBe(true);
      expect(applicationService.isAuthOrLoginPage('https://example.com', 'Reset Password - Portal')).toBe(true);
      expect(applicationService.isAuthOrLoginPage('https://example.com', 'Two-Factor Authentication')).toBe(true);
    });

    it('permits genuine job application URLs and titles', () => {
      expect(applicationService.isAuthOrLoginPage('https://boards.greenhouse.io/stripe/jobs/12345', 'Software Engineer - Stripe')).toBe(false);
      expect(applicationService.isAuthOrLoginPage('https://jobs.lever.co/netflix/backend-engineer', 'Backend Engineer - Netflix')).toBe(false);
      expect(applicationService.isAuthOrLoginPage('https://company.wd1.myworkdayjobs.com/en-US/careers/job/123', 'Full Stack Developer')).toBe(false);
    });
  });

  describe('Invalid Job Title Filter', () => {
    it('rejects utility, dashboard, and login titles as job titles', () => {
      expect(applicationService.isInvalidJobTitle('Sign in to TCS CodeVita')).toBe(true);
      expect(applicationService.isInvalidJobTitle('Log In')).toBe(true);
      expect(applicationService.isInvalidJobTitle('Login to Candidate Portal')).toBe(true);
      expect(applicationService.isInvalidJobTitle('Welcome')).toBe(true);
      expect(applicationService.isInvalidJobTitle('Dashboard - Main')).toBe(true);
      expect(applicationService.isInvalidJobTitle('Untitled Document')).toBe(true);
      expect(applicationService.isInvalidJobTitle('')).toBe(true);
    });

    it('accepts legitimate job titles', () => {
      expect(applicationService.isInvalidJobTitle('Software Engineer')).toBe(false);
      expect(applicationService.isInvalidJobTitle('Senior Backend Developer')).toBe(false);
      expect(applicationService.isInvalidJobTitle('Member of Technical Staff')).toBe(false);
      expect(applicationService.isInvalidJobTitle('Frontend Engineering Intern')).toBe(false);
    });
  });

  describe('De-duplication in Storage', () => {
    it('prevents creating duplicate records when same URL is submitted multiple times', async () => {
      const app1: ApplicationRecord = {
        id: 'app-test-1',
        companyName: 'Stripe',
        jobTitle: 'Backend Engineer',
        jobUrl: 'https://boards.greenhouse.io/stripe/jobs/1234?gh_src=test',
        platform: 'Greenhouse',
        applicationDate: '2026-11-28',
        status: 'Applied',
        createdAt: '2026-11-28T10:00:00.000Z',
        updatedAt: '2026-11-28T10:00:00.000Z',
      };

      await applicationService.saveApplication(app1);

      // Attempt to save identical or slightly different query URL
      const app2: ApplicationRecord = {
        id: 'app-test-2',
        companyName: 'Stripe',
        jobTitle: 'Backend Engineer',
        jobUrl: 'https://boards.greenhouse.io/stripe/jobs/1234?source=linkedin',
        platform: 'Greenhouse',
        applicationDate: '2026-11-28',
        status: 'Applied',
        createdAt: '2026-11-28T10:01:00.000Z',
        updatedAt: '2026-11-28T10:01:00.000Z',
      };

      const result = await applicationService.saveApplication(app2);

      const allApps = await applicationService.getApplications();
      // Should NOT have created a second row!
      expect(allApps.length).toBe(1);
      expect(allApps[0].id).toBe('app-test-1');
      expect(result.id).toBe('app-test-1');
    });

    it('prevents creating duplicate records for the same company and role', async () => {
      const app1: ApplicationRecord = {
        id: 'app-role-1',
        companyName: 'Google',
        jobTitle: 'Software Engineer III',
        jobUrl: 'https://careers.google.com/jobs/results/1',
        platform: 'Company Portal',
        applicationDate: '2026-11-28',
        status: 'Applied',
        createdAt: '2026-11-28T10:00:00.000Z',
        updatedAt: '2026-11-28T10:00:00.000Z',
      };

      await applicationService.saveApplication(app1);

      const app2: ApplicationRecord = {
        id: 'app-role-2',
        companyName: 'Google',
        jobTitle: 'Software Engineer III',
        jobUrl: 'https://careers.google.com/jobs/results/1',
        platform: 'Company Portal',
        applicationDate: '2026-11-28',
        status: 'Applied',
        createdAt: '2026-11-28T10:05:00.000Z',
        updatedAt: '2026-11-28T10:05:00.000Z',
      };

      await applicationService.saveApplication(app2);

      const allApps = await applicationService.getApplications();
      expect(allApps.length).toBe(1);
    });
  });
});
