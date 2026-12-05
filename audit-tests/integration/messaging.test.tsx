import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MessageRouter } from '@ext/background/messageRouter';
import { TabManager } from '@ext/background/tabManager';
import { Popup } from '@ext/popup/Popup';
import { SidePanel } from '@ext/sidepanel/SidePanel';
import { indexedDBClient, STORES } from '@ext/services/storage/indexedDB';
import { profileService } from '@ext/services/profileService';
import { savedJobRepository } from '@ext/services/savedJob/savedJobRepository';
import { JobExtractorService } from '@ext/services/savedJob/jobExtractorService';

describe('Integration Tests — Messaging, SW Stop Recovery & Bug Reproductions', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await chrome.storage.local.clear();
    profileService.clearCache();
    await indexedDBClient.clearAllStores();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Reproduces AUDIT_FINAL F-01 (High): Popup SCAN_FORM reads response.fields & FILL_FIELDS sends payload instead of values
  it('[F-01] Popup reads detected field count from SCAN_FORM and sends valid FILL_FIELDS/EXECUTE_AUTOFILL_SHORTCUT payload', async () => {
    (chrome.tabs.sendMessage as any) = vi.fn((_tabId: number, msg: any, cb?: (res: any) => void) => {
      if (msg.type === 'SCAN_FORM') {
        cb?.({
          success: true,
          data: {
            type: 'FORM_SCAN_RESULT',
            fields: [
              { id: 'jm-1', tagName: 'INPUT', fieldType: 'text', label: 'First Name', required: true, confidence: 1, status: 'MATCHED' },
              { id: 'jm-2', tagName: 'INPUT', fieldType: 'email', label: 'Email', required: true, confidence: 1, status: 'MATCHED' },
            ],
            website: { url: 'https://example.com', hostname: 'example.com', adapterName: 'Generic', title: 'Apply' },
          },
        });
        return;
      }
      if (msg.type === 'FILL_FIELDS') {
        if (!msg.values) {
          cb?.({ success: false, error: 'Cannot convert undefined or null to object' });
        } else {
          cb?.({ success: true, data: { summary: { total: 2, success: 2, failed: 0 } } });
        }
        return;
      }
      cb?.({ success: true, filledCount: 2 });
    });

    render(<Popup />);

    await waitFor(() => {
      expect(screen.getByText(/2 fields? detected/i)).toBeTruthy();
    });

    const fillBtn = screen.getByRole('button', { name: /Autofill form now/i });
    fireEvent.click(fillBtn);

    await waitFor(() => {
      const calls = (chrome.tabs.sendMessage as any).mock.calls;
      const fillCall = calls.find((c: any[]) => c[1]?.type === 'FILL_FIELDS' || c[1]?.type === 'EXECUTE_AUTOFILL_SHORTCUT');
      expect(fillCall).toBeDefined();
      if (fillCall[1].type === 'FILL_FIELDS') {
        expect(fillCall[1].values).toBeDefined();
      }
    });
  });

  // Reproduces AUDIT_FINAL F-02 (High): MessageRouter tabs.sendMessage lacks timeout
  it('[F-02] MessageRouter SCAN_FORM settles within timeout when tab never invokes sendResponse', async () => {
    vi.useFakeTimers();
    try {
      (chrome.tabs.sendMessage as any) = vi.fn((_tabId: number, msg: any, cb?: (res: any) => void) => {
        if (msg.type === 'PING') {
          cb?.({ type: 'PONG' });
        }
        // SCAN_FORM intentionally never calls cb() to simulate frozen/navigating tab
      });

      const promise = MessageRouter.handleMessage(
        { type: 'SCAN_FORM' },
        { id: chrome.runtime.id } as chrome.runtime.MessageSender
      );

      await vi.advanceTimersByTimeAsync(15000);
      const raced = await Promise.race([
        promise.then(() => 'settled'),
        Promise.resolve().then(() => 'hung'),
      ]);

      expect(raced).toBe('settled');
    } finally {
      vi.useRealTimers();
    }
  });

  // Reproduces AUDIT_FINAL F-03 (High): SAVE_RAW_JOB returns pending before background extraction finishes (SW can be killed mid-flow)
  it('[F-03] SAVE_RAW_JOB completes extraction before resolving so MV3 SW termination cannot strand pending jobs', async () => {
    vi.spyOn(JobExtractorService, 'extract').mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 50));
      return {
        type: 'email',
        jobTitle: 'Staff Engineer',
        company: 'Acme',
        applyEmail: 'jobs@acme.com',
        requiredSubject: 'Staff Engineer',
        requiredInstructions: null,
        formLink: null,
        formQuestions: [],
        deadline: null,
        applyPhone: null,
        jobDescription: 'Staff role',
        summary: 'Staff role',
        extractionStatus: 'success',
      };
    });

    const resp = await MessageRouter.handleMessage(
      { type: 'SAVE_RAW_JOB', data: { text: 'Apply to jobs@acme.com for Staff Engineer' } },
      { id: chrome.runtime.id } as chrome.runtime.MessageSender
    );

    expect(resp.success).toBe(true);
    const stored = await savedJobRepository.getById(resp.data.id);
    // If SAVE_RAW_JOB returned before extraction finished, extractionStatus is still 'pending'
    expect(stored?.extractionStatus).toBe('success');
  });

  // Reproduces AUDIT_FINAL F-04 (High): TabManager.ensureContentScriptInjected omits allFrames: true
  it('[F-04] TabManager.ensureContentScriptInjected injects content.js into all frames', async () => {
    (chrome.tabs.sendMessage as any) = vi.fn((_tabId: number, _msg: any, cb?: (res: any) => void) => {
      cb?.(undefined);
    });
    const execSpy = vi.spyOn(chrome.scripting, 'executeScript').mockResolvedValue([]);

    await TabManager.ensureContentScriptInjected(42);
    expect(execSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        target: expect.objectContaining({ tabId: 42, allFrames: true }),
      })
    );
  });

  // Reproduces AUDIT_FINAL F-08 (High): PROFILE_UPDATED ignored by MessageRouter & SidePanel
  it('[F-08] MessageRouter handles PROFILE_UPDATED without returning Unhandled message type', async () => {
    const resp = await MessageRouter.handleMessage(
      { type: 'PROFILE_UPDATED' } as any,
      { id: chrome.runtime.id } as chrome.runtime.MessageSender
    );
    expect(resp.success).toBe(true);
  });

  it('reconciles pending saved jobs after simulated MV3 service worker restart', async () => {
    // Simulate a job stranded in 'pending' when SW was killed mid-flow
    await indexedDBClient.put(STORES.SAVED_JOBS, {
      id: 'stranded-1',
      rawText: 'Send CV to hr@startup.io with subject Backend Dev',
      type: 'other',
      jobTitle: null,
      company: null,
      applyEmail: null,
      requiredSubject: null,
      requiredInstructions: null,
      formLink: null,
      formQuestions: [],
      deadline: null,
      applyPhone: null,
      jobDescription: null,
      summary: null,
      status: 'needs-review',
      extractionStatus: 'pending',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    });

    // Run the same reconciliation logic used on SW boot
    const jobs = await savedJobRepository.getAll();
    const pending = jobs.filter((j) => j.extractionStatus === 'pending');
    expect(pending.length).toBe(1);

    for (const job of pending) {
      const extracted = await JobExtractorService.extract(job.rawText);
      await savedJobRepository.update(job.id, {
        ...extracted,
        status: extracted.extractionStatus === 'failed' ? 'needs-review' : 'to-apply',
      });
    }

    const healed = await savedJobRepository.getById('stranded-1');
    expect(healed?.extractionStatus).toBe('success');
    expect(healed?.applyEmail).toBe('hr@startup.io');
  });

  it('SidePanel ignores FILL_FIELDS error response if not checked (F-18 reproduction)', async () => {
    await profileService.updateProfile({
      personal: {
        firstName: 'Ada',
        lastName: 'Lovelace',
        fullName: 'Ada Lovelace',
        email: 'ada@analytical.io',
        phone: '555-0199',
      },
    });
    const listeners: any[] = [];
    (chrome.runtime.onMessage.addListener as any) = vi.fn((fn: any) => listeners.push(fn));
    (chrome.runtime.sendMessage as any) = vi.fn((msg: any, cb?: (res: any) => void) => {
      if (msg.type === 'SCAN_FORM') {
        cb?.({
          success: true,
          data: {
            type: 'FORM_SCAN_RESULT',
            website: { url: 'https://example.com', hostname: 'example.com', adapterName: 'Generic', title: 'Apply' },
            fields: [
              { id: 'f1', tagName: 'INPUT', fieldType: 'text', label: 'First Name', required: true, canonicalField: 'FIRST_NAME', confidence: 1, status: 'MATCHED' },
            ],
          },
        });
      } else if (msg.type === 'FILL_FIELDS') {
        cb?.({ success: false, error: 'Tab closed mid-fill' });
      } else {
        cb?.({ success: true });
      }
      return Promise.resolve({ success: true });
    });

    render(<SidePanel />);
    const fillBtn = await screen.findByText(/Fill all matched/i, {}, { timeout: 3000 });
    fireEvent.click(fillBtn);

    await waitFor(() => {
      expect(screen.getByText(/Tab closed mid-fill|Could not fill fields/i)).toBeTruthy();
    });
  });
});
