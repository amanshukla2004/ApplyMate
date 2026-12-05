/*
 * Purpose: Centralized chrome.runtime.onMessage router mediating between UI pages (Popup, SidePanel, Options) and active-tab content scripts/background services.
 * Main exports/functions: MessageRouter.init(), MessageRouter.handleMessage(). Handles PING, GET_ACTIVE_TAB_INFO, SCAN_FORM, FILL_FIELDS, RELOAD_ACTIVE_TAB, OPEN_OPTIONS, OPEN_SIDE_PANEL, GET_USER_PROFILE, AUTOFILL_ALL_FRAMES, WORKDAY_STEP_CHANGED, FORM_STEP_CHANGED, HIGHLIGHT_FIELD, RECORD_APPLICATION, SAVE_RAW_JOB, GET_RECENT_SAVED_JOBS, GET_ALL_SAVED_JOBS, UPDATE_SAVED_JOB, DELETE_SAVED_JOB, RERUN_JOB_EXTRACTION.
 * Connections: Imported by serviceWorker.ts; imports TabManager, profileService, answerService, projectService, applicationService, savedJobRepository, JobExtractorService; relays SCAN_FORM/FILL_FIELDS/AUTOFILL_ACTIVE_FRAME/HIGHLIGHT_FIELD to content.ts.
 * Assumptions/risks: Always returns true in onMessage listener; chrome.tabs.sendMessage callbacks lack a timeout; does not handle PROFILE_UPDATED or HAPPLIED_DATA_UPDATED messages; SAVE_RAW_JOB runs extraction in a detached background IIFE.
 */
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
  private static fieldFrameMap = new Map<number, Map<string, number>>();

  private static async resolveTargetTabId(
    requestedTabId?: unknown,
    sender?: chrome.runtime.MessageSender
  ): Promise<number | null> {
    if (
      typeof requestedTabId === 'number' &&
      Number.isInteger(requestedTabId) &&
      sender?.id === chrome.runtime?.id
    ) {
      return requestedTabId;
    }
    const tab = await TabManager.getActiveTab();
    return tab?.id ?? null;
  }

  private static async discoverFrameIds(tabId: number): Promise<number[]> {
    try {
      if (typeof chrome !== 'undefined' && chrome.scripting?.executeScript) {
        const results = await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          func: () => true,
        });
        if (Array.isArray(results) && results.length > 0) {
          const ids = results
            .map((r) => r.frameId)
            .filter((id): id is number => typeof id === 'number');
          if (ids.length > 0) {
            return Array.from(new Set(ids));
          }
        }
      }
    } catch {
      // Fallback to top frame
    }
    return [0];
  }

  private static sendMessageToTabWithTimeout(
    tabId: number,
    message: unknown,
    frameId?: number,
    timeoutMs = 5000
  ): Promise<any> {
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve({
            success: false,
            error: 'Timed out waiting for the webpage tab to respond.',
          });
        }
      }, timeoutMs);

      const callback = (response: any) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (chrome.runtime?.lastError) {
          resolve({
            success: false,
            error: 'Could not connect to the webpage tab. Please refresh the webpage tab (F5) once and try again.',
          });
        } else {
          resolve(response ?? { success: false, error: 'Empty response from webpage tab.' });
        }
      };

      try {
        if (typeof frameId === 'number') {
          chrome.tabs.sendMessage(tabId, message, { frameId }, callback);
        } else {
          chrome.tabs.sendMessage(tabId, message, callback);
        }
      } catch (err) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve({
            success: false,
            error: err instanceof Error ? err.message : 'Failed to send message to tab.',
          });
        }
      }
    });
  }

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
      this.handleMessage(message, sender)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    });
  }

  static async handleMessage(message: ExtensionMessage, sender?: chrome.runtime.MessageSender): Promise<unknown> {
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
        const tabId = await this.resolveTargetTabId((message as { tabId?: unknown }).tabId, sender);
        if (!tabId) {
          return {
            success: false,
            error: 'No active job application tab found. Please open or switch to a job posting tab.',
          };
        }

        await TabManager.ensureContentScriptInjected(tabId);
        const frameIds = await this.discoverFrameIds(tabId);
        const useFrameTargeting = frameIds.length > 1 || (frameIds.length === 1 && frameIds[0] !== 0);

        const allFields: any[] = [];
        let website: any = undefined;
        let anySuccess = false;
        let firstError: string | undefined;
        const frameMap = new Map<string, number>();

        const responses = await Promise.all(
          frameIds.map(async (frameId) => ({
            frameId,
            res: await this.sendMessageToTabWithTimeout(
              tabId,
              { type: 'SCAN_FORM' },
              useFrameTargeting ? frameId : undefined
            ),
          }))
        );

        for (const { frameId, res } of responses) {
          if (res?.success) {
            anySuccess = true;
            const frameFields = res?.data?.fields ?? res?.fields ?? [];
            if (Array.isArray(frameFields)) {
              for (const f of frameFields) {
                if (f?.id) frameMap.set(f.id, frameId);
                allFields.push(f);
              }
            }
            if (!website && res?.data?.website) {
              website = res.data.website;
            }
          } else if (!firstError && res?.error) {
            firstError = res.error;
          }
        }

        this.fieldFrameMap.set(tabId, frameMap);

        if (!anySuccess) {
          return {
            success: false,
            error: firstError || 'Could not connect to the webpage tab. Please refresh the webpage tab (F5) once and try again.',
          };
        }

        return {
          success: true,
          data: {
            type: 'FORM_SCAN_RESULT',
            fields: allFields,
            website,
          },
          fields: allFields,
        };
      }

      case 'FILL_FIELDS': {
        const tabId = await this.resolveTargetTabId((message as { tabId?: unknown }).tabId, sender);
        if (!tabId) {
          return {
            success: false,
            error: 'No active job application tab found.',
          };
        }

        await TabManager.ensureContentScriptInjected(tabId);
        const frameIds = await this.discoverFrameIds(tabId);
        const useFrameTargeting = frameIds.length > 1 || (frameIds.length === 1 && frameIds[0] !== 0);
        const values = (message as { values?: Record<string, string> }).values;

        if (!values || typeof values !== 'object' || Object.keys(values).length === 0) {
          const results = await Promise.all(
            frameIds.map((frameId) =>
              this.sendMessageToTabWithTimeout(
                tabId,
                { type: 'EXECUTE_AUTOFILL_SHORTCUT' },
                useFrameTargeting ? frameId : undefined
              )
            )
          );
          const totalFilled = results.reduce((sum, r) => sum + (r?.filledCount || 0), 0);
          return { success: true, filledCount: totalFilled };
        }

        const frameMap = this.fieldFrameMap.get(tabId);
        const grouped = new Map<number, Record<string, string>>();
        for (const [fieldId, val] of Object.entries(values)) {
          const targetFrame = frameMap?.get(fieldId) ?? 0;
          if (!grouped.has(targetFrame)) grouped.set(targetFrame, {});
          grouped.get(targetFrame)![fieldId] = val;
        }

        const entries = Array.from(grouped.entries());
        const responses = await Promise.all(
          entries.map(([frameId, frameValues]) =>
            this.sendMessageToTabWithTimeout(
              tabId,
              { type: 'FILL_FIELDS', values: frameValues },
              useFrameTargeting || frameId !== 0 ? frameId : undefined
            )
          )
        );

        const allResults: any[] = [];
        let anySuccess = false;
        let firstError: string | undefined;
        for (const res of responses) {
          if (res?.success) {
            anySuccess = true;
            if (Array.isArray(res?.data?.results)) {
              allResults.push(...res.data.results);
            }
          } else if (!firstError && res?.error) {
            firstError = res.error;
          }
        }

        if (!anySuccess) {
          return {
            success: false,
            error: firstError || 'Could not connect to the webpage tab. Please refresh the webpage tab (F5) once and try again.',
          };
        }

        const total = allResults.length;
        const successCount = allResults.filter((r) => r.success).length;
        return {
          success: true,
          data: {
            type: 'FILL_RESULT',
            results: allResults,
            summary: { total, success: successCount, failed: total - successCount },
          },
        };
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
        await TabManager.ensureContentScriptInjected(tabId);
        const allFrameIds = await this.discoverFrameIds(tabId);
        const skipTop = Boolean((message as { skipTopFrame?: boolean }).skipTopFrame);
        const frameIds = skipTop ? allFrameIds.filter((id) => id !== 0) : allFrameIds;
        if (frameIds.length === 0) return { filledCount: 0 };
        const useFrameTargeting = frameIds.length > 1 || (frameIds.length === 1 && frameIds[0] !== 0);
        const responses = await Promise.all(
          frameIds.map((frameId) =>
            this.sendMessageToTabWithTimeout(
              tabId,
              { type: 'AUTOFILL_ACTIVE_FRAME' },
              useFrameTargeting ? frameId : undefined
            )
          )
        );
        const filledCount = responses.reduce((sum, r) => sum + (r?.filledCount || 0), 0);
        return { filledCount };
      }

      case 'WORKDAY_STEP_CHANGED':
      case 'FORM_STEP_CHANGED': {
        return { success: true };
      }

      case 'PROFILE_UPDATED':
      case 'HAPPLIED_DATA_UPDATED': {
        profileService.clearCache();
        return { success: true };
      }

      case 'HIGHLIGHT_FIELD': {
        const tabId = await this.resolveTargetTabId((message as { tabId?: unknown }).tabId, sender);
        if (tabId) {
          const frameId = this.fieldFrameMap.get(tabId)?.get((message as { fieldId: string }).fieldId) ?? 0;
          await this.sendMessageToTabWithTimeout(
            tabId,
            message,
            frameId !== 0 ? frameId : undefined,
            2000
          );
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

          let finalRecord = savedRecord;
          try {
            const extracted = await JobExtractorService.extract(rawText);
            finalRecord = await savedJobRepository.update(targetId, {
              ...extracted,
              status: extracted.extractionStatus === 'failed' ? 'needs-review' : 'to-apply',
            });
          } catch (bgErr) {
            console.warn('[MessageRouter] Background job extraction error:', bgErr);
            try {
              finalRecord = await savedJobRepository.update(targetId, {
                extractionStatus: 'failed',
                extractionError: bgErr instanceof Error ? bgErr.message : String(bgErr),
                status: 'needs-review',
              });
            } catch (updateErr) {
              console.warn('[MessageRouter] Failed to mark extraction error:', updateErr);
            }
          }

          return { success: true, data: finalRecord };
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
