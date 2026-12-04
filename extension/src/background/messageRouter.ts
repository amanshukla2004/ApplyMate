/**
 * MessageRouter — Routes runtime messages between content scripts, SidePanel,
 * Options, and background services (profile, answers, saved jobs, AI drafting).
 * Connects with: `serviceWorker.ts`, `tabManager.ts`, `profileService.ts`, and `savedJobRepository.ts`.
 */
import { TabManager } from './tabManager';
import { ExtensionMessage } from '../types/messaging';
import { profileService } from '../services/profileService';
import { applicationService } from '../services/applicationService';
import { ApplicationRecord } from '../types/profile';
import { savedJobRepository } from '../services/savedJob/savedJobRepository';
import { JobExtractorService } from '../services/savedJob/jobExtractorService';
import { SavedJobRecord } from '../types/savedJob';
import { answerService } from '../services/answerService';
import { projectService } from '../services/projectService';
import { boundTextInput } from '../utils/security';

function stripDangerousKeys<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = v;
  }
  return clean as Partial<T>;
}

export class MessageRouter {
  static init(): void {
    if (typeof chrome === 'undefined' || !chrome.runtime) return;

    chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender, sendResponse) => {
      // Security Boundary: Validate that message originates exclusively from our extension
      if (!sender || sender.id !== chrome.runtime.id) {
        sendResponse({ success: false, error: 'Unauthorized message sender' });
        return false;
      }

      // Validate message structure
      if (!message || typeof message !== 'object' || typeof message.type !== 'string') {
        sendResponse({ success: false, error: 'Malformed message payload' });
        return false;
      }

      // Keep channel open for async response
      this.handleMessage(message)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    });
  }

  private static async handleMessage(message: ExtensionMessage): Promise<unknown> {
    switch (message.type) {
      case 'PING':
        return { type: 'PONG', version: '1.0.0' };

      case 'GET_ACTIVE_TAB_INFO': {
        const tab = await TabManager.getActiveTab();
        return {
          type: 'ACTIVE_TAB_INFO_RESULT',
          tabId: tab?.id,
          url: tab?.url,
          title: tab?.title,
        };
      }

      case 'SCAN_FORM': {
        const tab = await TabManager.getActiveTab();
        if (!tab || !tab.id) {
          return {
            success: false,
            error: 'No active job application tab found. Please open or switch to a job posting tab.',
          };
        }

        await TabManager.ensureContentScriptInjected(tab.id);

        return new Promise((resolve) => {
          chrome.tabs.sendMessage(tab.id!, { type: 'SCAN_FORM' }, (response) => {
            if (chrome.runtime.lastError) {
              resolve({
                success: false,
                error: 'Could not connect to the webpage tab. Please refresh the webpage tab (F5) once and try again.',
              });
            } else {
              resolve(response);
            }
          });
        });
      }

      case 'FILL_FIELDS': {
        const tab = await TabManager.getActiveTab();
        if (!tab || !tab.id) {
          return {
            success: false,
            error: 'No active job application tab found.',
          };
        }

        await TabManager.ensureContentScriptInjected(tab.id);

        return new Promise((resolve) => {
          chrome.tabs.sendMessage(tab.id!, message, (response) => {
            if (chrome.runtime.lastError) {
              resolve({
                success: false,
                error: 'Could not connect to the webpage tab. Please refresh the webpage tab (F5) once and try again.',
              });
            } else {
              resolve(response);
            }
          });
        });
      }

      case 'RELOAD_ACTIVE_TAB': {
        const tab = await TabManager.getActiveTab();
        if (tab && tab.id) {
          await chrome.tabs.reload(tab.id);
          return { success: true };
        }
        return { success: false, error: 'No active tab found to reload' };
      }

      case 'OPEN_OPTIONS': {
        if (chrome.runtime.openOptionsPage) {
          chrome.runtime.openOptionsPage();
        }
        return { success: true };
      }

      case 'OPEN_SIDE_PANEL': {
        const tab = await TabManager.getActiveTab();
        if (tab && tab.id && chrome.sidePanel && chrome.sidePanel.open) {
          try {
            await chrome.sidePanel.open({ tabId: tab.id });
            return { success: true };
          } catch (err) {
            return { success: false, error: (err as Error).message };
          }
        }
        return { success: false, error: 'Side panel open not supported' };
      }

      case 'GET_USER_PROFILE': {
        try {
          profileService.clearCache();
          const [profile, edu, exp, skills, answers, projects] = await Promise.all([
            profileService.getProfile(),
            profileService.getEducation(),
            profileService.getExperience(),
            profileService.getSkills(),
            answerService.getAnswers(),
            projectService.getProjects(),
          ]);
          return {
            success: true,
            data: { profile, edu, exp, skills, answers, projects },
          };
        } catch (err) {
          console.warn('[happlied Background] GET_USER_PROFILE failed:', err);
          return { success: false, error: (err as Error).message };
        }
      }

      case 'AUTOFILL_ALL_FRAMES': {
        const tabId = (await TabManager.getActiveTab())?.id;
        if (!tabId) return { filledCount: 0 };
        return new Promise((resolve) => {
          chrome.tabs.sendMessage(tabId, { type: 'AUTOFILL_ACTIVE_FRAME' }, (response) => {
            if (chrome.runtime.lastError || !response) {
              resolve({ filledCount: 0 });
              return;
            }
            resolve({ filledCount: response.filledCount || 0 });
          });
        });
      }

      case 'WORKDAY_STEP_CHANGED':
      case 'FORM_STEP_CHANGED': {
        return { success: true };
      }

      case 'HIGHLIGHT_FIELD': {
        const tab = await TabManager.getActiveTab();
        if (tab && tab.id) {
          chrome.tabs.sendMessage(tab.id, message).catch(() => {});
        }
        return { success: true };
      }

      case 'RECORD_APPLICATION': {
        try {
          const payload = (message as { type: 'RECORD_APPLICATION'; data: { companyName?: string; jobTitle?: string; jobUrl?: string; platform?: string } }).data;
          const now = new Date();
          const targetUrl = payload?.jobUrl || (await TabManager.getActiveTab())?.url || '';
          const candidateJobTitle = (payload?.jobTitle || '').trim();

          // Guard against recording authentication / login pages or invalid page titles as job applications
          if (
            applicationService.isAuthOrLoginPage(targetUrl, candidateJobTitle) ||
            applicationService.isInvalidJobTitle(candidateJobTitle)
          ) {
            console.info(`[happlied Tracker] Ignored non-job submission (auth/login or invalid title): "${candidateJobTitle}" on ${targetUrl}`);
            return { success: false, error: 'Filtered out non-job application URL or title' };
          }

          const detectedPlatform = payload?.platform || applicationService.detectPlatformFromUrl(targetUrl);

          const newApp: ApplicationRecord = {
            id: `app_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            companyName: payload?.companyName || 'Company',
            jobTitle: candidateJobTitle || 'Role',
            jobUrl: targetUrl,
            platform: detectedPlatform,
            applicationDate: now.toISOString().split('T')[0],
            status: 'Applied',
            notes: 'Auto-recorded by happlied on form submission',
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          };
          const saved = await applicationService.saveApplication(newApp);
          return { success: true, data: saved };
        } catch (err) {
          return { success: false, error: (err as Error).message };
        }
      }

      case 'SAVE_RAW_JOB': {
        try {
          const rawInput = (message as { type: 'SAVE_RAW_JOB'; data?: { text?: unknown } }).data?.text;
          const rawText = boundTextInput(typeof rawInput === 'string' ? rawInput : '', 50000);
          if (!rawText) {
            return { success: false, error: 'Cannot save empty job text' };
          }

          const now = new Date().toISOString();
          const newId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

          // Deterministic heuristic extraction for immediate non-blocking UI display
          const initialExtraction = JobExtractorService.extractHeuristically(rawText);
          const initialRecord: SavedJobRecord = {
            id: newId,
            rawText,
            ...initialExtraction,
            status: 'to-apply',
            extractionStatus: 'pending',
            createdAt: now,
            updatedAt: now,
          };

          const savedRecord = await savedJobRepository.save(initialRecord);
          const targetId = savedRecord.id;

          // Asynchronously perform full LLM extraction in background service worker
          (async () => {
            try {
              const extracted = await JobExtractorService.extract(rawText);
              await savedJobRepository.update(targetId, {
                ...extracted,
                status: extracted.extractionStatus === 'failed' ? 'needs-review' : 'to-apply',
              });
            } catch (bgErr) {
              console.warn('[MessageRouter] Background job extraction error:', bgErr);
              try {
                await savedJobRepository.update(targetId, {
                  extractionStatus: 'failed',
                  extractionError: bgErr instanceof Error ? bgErr.message : String(bgErr),
                  status: 'needs-review',
                });
              } catch (updateErr) {
                console.warn('[MessageRouter] Failed to mark extraction error:', updateErr);
              }
            }
          })();

          return { success: true, data: savedRecord };
        } catch (err) {
          return { success: false, error: (err as Error).message };
        }
      }

      case 'GET_RECENT_SAVED_JOBS': {
        try {
          const limit = (message as { type: 'GET_RECENT_SAVED_JOBS'; limit?: number }).limit || 5;
          const jobs = await savedJobRepository.getRecent(limit);
          return { success: true, data: jobs };
        } catch (err) {
          return { success: false, error: (err as Error).message };
        }
      }

      case 'GET_ALL_SAVED_JOBS': {
        try {
          const jobs = await savedJobRepository.getAll();
          return { success: true, data: jobs };
        } catch (err) {
          return { success: false, error: (err as Error).message };
        }
      }

      case 'UPDATE_SAVED_JOB': {
        try {
          const { id, partial } = message as { type: 'UPDATE_SAVED_JOB'; id: unknown; partial: unknown };
          if (typeof id !== 'string' || !id.trim() || !partial || typeof partial !== 'object' || Array.isArray(partial)) {
            return { success: false, error: 'Invalid UPDATE_SAVED_JOB payload' };
          }
          const safePartial = stripDangerousKeys(partial as Record<string, unknown>);
          const updated = await savedJobRepository.update(id, safePartial as Partial<SavedJobRecord>);
          return { success: true, data: updated };
        } catch (err) {
          return { success: false, error: (err as Error).message };
        }
      }

      case 'DELETE_SAVED_JOB': {
        try {
          const { id } = message as { type: 'DELETE_SAVED_JOB'; id: unknown };
          if (typeof id !== 'string' || !id.trim()) {
            return { success: false, error: 'Invalid DELETE_SAVED_JOB id' };
          }
          const deleted = await savedJobRepository.delete(id);
          return { success: true, data: deleted };
        } catch (err) {
          return { success: false, error: (err as Error).message };
        }
      }

      case 'RERUN_JOB_EXTRACTION': {
        try {
          const { id } = message as { type: 'RERUN_JOB_EXTRACTION'; id: unknown };
          if (typeof id !== 'string' || !id.trim()) {
            return { success: false, error: 'Invalid RERUN_JOB_EXTRACTION id' };
          }
          const existing = await savedJobRepository.getById(id);
          if (!existing) {
            return { success: false, error: `Saved job with id ${id} not found` };
          }

          await savedJobRepository.update(id, { extractionStatus: 'pending' });

          const extracted = await JobExtractorService.extract(existing.rawText);
          const updated = await savedJobRepository.update(id, {
            ...extracted,
            status: extracted.extractionStatus === 'failed' ? 'needs-review' : existing.status,
          });

          return { success: true, data: updated };
        } catch (err) {
          return { success: false, error: (err as Error).message };
        }
      }

      default:
        return { success: false, error: `Unhandled message type` };
    }
  }
}
