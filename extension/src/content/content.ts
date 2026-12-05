/*
 * Purpose: Primary in-page content script orchestrating form scanning, canonical value resolution, autofill execution, Shadow DOM floating pill UI, Alt+A shortcut, SPA/Workday observers, and form-submission tracking.
 * Main exports/functions: Bundled as IIFE dist/content.js; handles runtime messages (PING, SCAN_FORM, FILL_FIELDS, HIGHLIGHT_FIELD, SCRAPE_JOB_DESCRIPTION, EXECUTE_AUTOFILL_SHORTCUT, AUTOFILL_ACTIVE_FRAME), mounts #happlied-shadow-host, and runs executeAutofillFromProfile().
 * Connections: Imports adapterRegistry, ExtensionMessage; sends GET_USER_PROFILE, RECORD_APPLICATION, WORKDAY_STEP_CHANGED, FORM_STEP_CHANGED to background messageRouter.ts. Uses localStorage ('happlied_pill_top') for pill position.
 * Assumptions/risks: Runs on all http(s) frames (all_frames: true); monkeypatches history.pushState/replaceState and attaches a document.body MutationObserver on every page; FILL_FIELDS reads message.values (while Popup.tsx sends message.payload).
 */
import { adapterRegistry } from '../adapters/adapterRegistry';
import { ExtensionMessage } from '../types/messaging';
/**
 * content — Content script injected into job application pages; manages the Shadow DOM
 * floating widget, DOM scanning, field matching, and autofill execution.
 * Connects with: `domScanner.ts`, `fieldMatcher.ts`, `autofillEngine.ts`,
 * `adapters/adapterRegistry.ts`, `background/messageRouter.ts`, and `SidePanel.tsx`.
 */
import { domScanner } from './domScanner';
import { DANCING_SCRIPT_BASE64 } from './dancingScriptBase64';
import { aiService } from '../services/ai/aiService';
import { matchSubdivisionOption } from '../data/subdivisions';

// Safe wrapper to send messages to background/runtime without uncaught promise rejections
function safeSendMessage(message: any, callback?: (response: any) => void): void {
  try {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
      return;
    }
    chrome.runtime.sendMessage(message, (response) => {
      // Accessing chrome.runtime.lastError marks error as handled,
      // preventing "Uncaught (in promise) Error: Could not establish connection"
      const err = chrome.runtime.lastError;
      if (err) {
        return;
      }
      callback?.(response);
    });
  } catch {
    // Context invalidated or extension unloaded
  }
}

function safeSendMessageAsync<T = any>(message: any): Promise<T | null> {
  return new Promise((resolve) => {
    try {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) {
        resolve(null);
        return;
      }
      chrome.runtime.sendMessage(message, (response) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response as T);
      });
    } catch {
      resolve(null);
    }
  });
}

// Listen for messages from background worker or side panel (guarded against duplicate re-injection)
if (
  typeof window !== 'undefined' &&
  typeof chrome !== 'undefined' &&
  chrome.runtime?.onMessage &&
  !(window as any).__happliedContentScriptLoaded
) {
  (window as any).__happliedContentScriptLoaded = true;
  chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender, sendResponse) => {
  if (sender.id && sender.id !== chrome.runtime.id) {
    return false;
  }
  if (!message || typeof message !== 'object') {
    return false;
  }

  if (message.type === 'PING') {
    sendResponse({ type: 'PONG', version: '1.0.0' });
    return false;
  }

  if (message.type === 'AUTOFILL_ACTIVE_FRAME') {
    if (window === window.top) return false;
    executeAutofillFromProfile()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ filledCount: 0, error: err?.message }));
    return true;
  }

  if (message.type === 'SCAN_FORM') {
    handleScanForm()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ success: false, error: err?.message || 'Failed to scan form' }));
    return true;
  }

  if (message.type === 'FILL_FIELDS') {
    handleFillFields(message.values)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ success: false, error: err?.message || 'Failed to fill fields' }));
    return true;
  }

  if (message.type === 'HIGHLIGHT_FIELD') {
    try {
      handleHighlightField(message.fieldId, message.highlight);
      sendResponse({ success: true });
    } catch (err: any) {
      sendResponse({ success: false, error: err?.message });
    }
    return false;
  }

  if (message.type === 'EXECUTE_AUTOFILL_SHORTCUT') {
    executeAutofillFromProfile((message as any).data)
      .then((res) => {
        sendResponse({ success: res.filledCount > 0, ...res });
      })
      .catch((err) => {
        sendResponse({ success: false, error: err?.message || 'Autofill failed' });
      });
    return true;
  }

  if (message.type === 'SCRAPE_JOB_DESCRIPTION') {
    try {
      const jdData = scrapeJobDescriptionFromDOM();
      sendResponse({ success: true, data: jdData });
    } catch (err: any) {
      sendResponse({ success: false, error: err?.message });
    }
    return false;
  }

  return false;
  });
}

function handleHighlightField(fieldId: string, highlight: boolean) {
  const el = domScanner.getElement(fieldId);
  if (!el) return;

  if (highlight) {
    el.style.outline = '2px solid #AEAC78';
    el.style.outlineOffset = '2px';
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } else {
    el.style.outline = '';
    el.style.outlineOffset = '';
  }
}

async function handleScanForm() {
  try {
    const adapter = adapterRegistry.getActiveAdapter();
    const fields = await adapter.scanForm();
    const website = adapter.getMetadata();

    return {
      success: true,
      data: {
        type: 'FORM_SCAN_RESULT',
        fields,
        website,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message || 'Failed to scan form',
    };
  }
}

async function handleFillFields(values: Record<string, string>) {
  try {
    const adapter = adapterRegistry.getActiveAdapter();
    const results = await adapter.fillFields(values);

    const total = results.length;
    const success = results.filter((r) => r.success).length;
    const failed = total - success;

    // Apply 2-second sage visual highlight only to fields that actually succeeded
    for (const res of results) {
      if (!res.success) continue;
      const el = domScanner.getElement(res.fieldId);
      if (el) {
        const prevOutline = el.style.outline;
        const prevOffset = el.style.outlineOffset;
        el.style.outline = '2px solid #AEAC78';
        el.style.outlineOffset = '2px';
        setTimeout(() => {
          el.style.outline = prevOutline;
          el.style.outlineOffset = prevOffset;
        }, 2000);
      }
    }

    return {
      success: true,
      data: {
        type: 'FILL_RESULT',
        results,
        summary: { total, success, failed },
      },
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message || 'Failed to fill fields',
    };
  }
}

// In-Page Floating Quick-Action Widget inside Shadow DOM
let shadowToastTimeout: any = null;
let globalToastFn: ((msg: string, isError?: boolean) => void) | null = null;

function initFloatingWidget(): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  if (typeof window !== 'undefined' && window.top !== window.self) return false;
  if (
    document.getElementById('happlied-shadow-host') ||
    document.getElementById('happlymate-shadow-host') ||
    document.getElementById('applymate-shadow-host')
  ) {
    return true;
  }

  const host = document.createElement('div');
  host.id = 'happlied-shadow-host';
  host.style.all = 'initial';
  host.style.position = 'fixed';
  host.style.right = '0';
  host.style.top = '40%';
  host.style.zIndex = '2147483647';
  host.style.touchAction = 'none';

  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `
    @font-face {
      font-family: 'Dancing Script';
      font-style: normal;
      font-weight: 700;
      font-display: swap;
      src: url('data:font/woff2;base64,${DANCING_SCRIPT_BASE64}') format('woff2');
    }
    * { box-sizing: border-box; margin: 0; }
    .fab-pill {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 14px 4px 16px;
      width: 28px;
      border-radius: 10px 0 0 10px;
      border: 1px solid rgba(174, 172, 120, 0.45);
      border-right: none;
      background: #4C4541;
      color: #FCF0DA;
      box-shadow: -2px 6px 18px rgba(0, 0, 0, 0.35);
      cursor: grab;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
      transition: background 0.15s ease, box-shadow 0.15s ease, transform 0.15s ease;
    }
    .fab-pill:active {
      cursor: grabbing;
    }
    .fab-pill:hover {
      background: #383330;
      box-shadow: -3px 8px 22px rgba(0, 0, 0, 0.45);
      transform: translateX(-3px);
    }
    .fab-text {
      writing-mode: vertical-rl;
      font-family: 'Dancing Script', 'Caveat', 'Segoe Script', 'Brush Script MT', cursive, sans-serif;
      font-size: 19px;
      font-weight: 700;
      letter-spacing: 0.8px;
      line-height: 1;
      color: #FCF0DA;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
    }
    .toast {
      position: absolute;
      right: 42px;
      top: 50%;
      transform: translateY(-50%) translateX(10px);
      padding: 8px 16px;
      border-radius: 20px;
      font-weight: 600;
      font-size: 13px;
      font-family: 'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #D5F5E6;
      color: #17684A;
      box-shadow: 0 10px 24px rgba(23, 104, 74, 0.25);
      display: flex;
      gap: 8px;
      align-items: center;
      opacity: 0;
      transition: opacity 0.25s ease, transform 0.25s ease;
      white-space: nowrap;
      pointer-events: none;
    }
    .toast.show {
      opacity: 1;
      transform: translateY(-50%) translateX(0);
      pointer-events: auto;
    }
    .toast.bad {
      background: #FFE3DA;
      color: #9A3E27;
      box-shadow: 0 10px 24px rgba(154, 62, 39, 0.25);
    }
    .toast button {
      border: 0;
      background: transparent;
      color: inherit;
      font-weight: 700;
      text-decoration: underline;
      cursor: pointer;
    }
    @media (prefers-reduced-motion: reduce) {
      * { transition: none !important; animation: none !important; }
    }
  `;

  const container = document.createElement('div');
  container.style.position = 'relative';

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  const fab = document.createElement('div');
  fab.className = 'fab-pill';
  fab.title = 'happlied - Click to Autofill (Alt+A) • Drag to move';
  fab.setAttribute('role', 'button');
  fab.setAttribute('tabindex', '0');
  fab.setAttribute('aria-label', 'happlied Autofill Form (Alt+A)');

  const fabText = document.createElement('span');
  fabText.className = 'fab-text';
  fabText.textContent = 'happlied';

  fab.appendChild(fabText);

  // Restore saved vertical position if available
  try {
    const savedTop = localStorage.getItem('happlied_pill_top');
    if (savedTop) {
      const parsed = parseInt(savedTop, 10);
      if (!isNaN(parsed) && parsed >= 10 && parsed <= window.innerHeight - 80) {
        host.style.top = `${parsed}px`;
      }
    }
  } catch {}

  // Vertical dragging along right screen edge with pointer capture
  let isDragging = false;
  let startY = 0;
  let startTop = 0;
  let hasMoved = false;

  fab.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.button !== 0) return;
    isDragging = true;
    hasMoved = false;
    startY = e.clientY;
    startTop = host.getBoundingClientRect().top;
    try {
      fab.setPointerCapture(e.pointerId);
    } catch {}
  });

  fab.addEventListener('pointermove', (e: PointerEvent) => {
    if (!isDragging) return;
    const deltaY = e.clientY - startY;
    if (Math.abs(deltaY) > 4) {
      hasMoved = true;
    }
    const newTop = Math.max(10, Math.min(window.innerHeight - 110, startTop + deltaY));
    host.style.top = `${newTop}px`;
  });

  const onPointerFinish = (e: PointerEvent) => {
    if (!isDragging) return;
    isDragging = false;
    try {
      fab.releasePointerCapture(e.pointerId);
    } catch {}

    if (hasMoved) {
      try {
        const finalTop = Math.round(host.getBoundingClientRect().top);
        localStorage.setItem('happlied_pill_top', String(finalTop));
      } catch {}
    }
  };

  fab.addEventListener('pointerup', onPointerFinish);
  fab.addEventListener('pointercancel', onPointerFinish);

  fab.addEventListener('click', async (e) => {
    if (!e.isTrusted) return;
    if (hasMoved) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    await executeAutofillFromProfile();
  });

  const triggerToast = (msg: string, isError = false, onRetry?: () => void) => {
    clearTimeout(shadowToastTimeout);
    toast.className = `toast ${isError ? 'bad' : ''} show`;
    toast.textContent = '';

    const textSpan = document.createElement('span');
    textSpan.textContent = msg;
    toast.appendChild(textSpan);

    if (isError && onRetry) {
      const retryBtn = document.createElement('button');
      retryBtn.id = 'toast-rt';
      retryBtn.textContent = 'Retry';
      retryBtn.addEventListener('click', onRetry);
      toast.appendChild(retryBtn);
    }

    shadowToastTimeout = setTimeout(() => {
      toast.classList.remove('show');
    }, 3000);
  };

  globalToastFn = triggerToast;

  fab.addEventListener('keydown', async (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      await executeAutofillFromProfile();
    }
  });

  container.appendChild(toast);
  container.appendChild(fab);
  shadow.appendChild(style);
  shadow.appendChild(container);
  document.body.appendChild(host);
  return true;
}

// In-Page Keyboard Shortcut Listener (Alt+A / Option+A)
function initKeyboardShortcut() {
  if (typeof window === 'undefined') return;

  const onKeyDown = (e: KeyboardEvent) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
      window.removeEventListener('keydown', onKeyDown, true);
      return;
    }
    if (!e.isTrusted) return;

    const isAltOnly = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
    const isKeyA = e.key === 'a' || e.key === 'A' || e.code === 'KeyA';

    if (isAltOnly && isKeyA) {
      e.preventDefault();
      e.stopPropagation();
      initFloatingWidget();
      executeAutofillFromProfile().catch((err) => {
        console.warn('[happlied] Autofill shortcut error:', err);
      });
    }
  };

  window.addEventListener('keydown', onKeyDown, true);
}

// Dynamic Watcher to handle single-page apps (Zoho Recruit, Greenhouse, Workday, etc.)
let widgetDebounceTimer: any = null;
function initWidgetWatcher() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  initFloatingWidget();

  if (typeof MutationObserver !== 'undefined' && !document.getElementById('happlied-shadow-host')) {
    const observer = new MutationObserver(() => {
      if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
        observer.disconnect();
        return;
      }
      clearTimeout(widgetDebounceTimer);
      widgetDebounceTimer = setTimeout(() => {
        initFloatingWidget();
        if (document.getElementById('happlied-shadow-host')) {
          observer.disconnect();
        }
      }, 300);
    });

    const target = document.body || document.documentElement;
    if (target) {
      observer.observe(target, { childList: true, subtree: true });
    }
  }
}

let isAutofillRunning = false;

async function executeAutofillFromProfile(passedProfileData?: {
  profile?: any;
  edu?: any[];
  exp?: any[];
  skills?: any[];
  answers?: any[];
  projects?: any[];
}): Promise<{ filledCount: number; error?: string }> {
  if (isAutofillRunning) {
    return { filledCount: 0 };
  }
  isAutofillRunning = true;
  try {
    let profileData = passedProfileData;
    if (!profileData || !profileData.profile) {
      try {
        let profileRes = await safeSendMessageAsync<any>({ type: 'GET_USER_PROFILE' });
        if (!profileRes) {
          // Retry once in case MV3 service worker was waking up
          await new Promise((r) => setTimeout(r, 150));
          profileRes = await safeSendMessageAsync<any>({ type: 'GET_USER_PROFILE' });
        }
        if (profileRes && profileRes.success && profileRes.data?.profile) {
          profileData = profileRes.data;
        } else if (!profileRes) {
          const errMsg = 'Extension disconnected — refresh this page (F5) and retry';
          console.warn('[happlied] GET_USER_PROFILE connection failed');
          if (globalToastFn) globalToastFn(errMsg, true);
          return { filledCount: 0, error: errMsg };
        } else {
          const errMsg = profileRes?.error || 'Profile not found';
          console.warn('[happlied] GET_USER_PROFILE failed:', errMsg);
          if (globalToastFn) globalToastFn('Open Options to set up profile first', true);
          return { filledCount: 0, error: errMsg };
        }
      } catch (err: any) {
        console.warn('[happlied] GET_USER_PROFILE message error:', err);
        if (globalToastFn) globalToastFn('Extension disconnected — refresh this page (F5) and retry', true);
        return { filledCount: 0, error: err?.message };
      }
    }

    if (!profileData || !profileData.profile) {
      return { filledCount: 0, error: 'Profile not available' };
    }

    const { profile, edu = [], exp = [], skills = [], answers = [], projects = [] } = profileData;

    // Check if profile has any actual personal data
    const p = profile?.personal;
    const hasAnyData = Boolean(
      p?.firstName ||
      p?.lastName ||
      p?.fullName ||
      p?.email ||
      p?.phone ||
      profile?.address?.city ||
      profile?.address?.country ||
      profile?.links?.linkedInUrl ||
      profile?.links?.linkedin ||
      profile?.links?.githubUrl ||
      profile?.links?.github ||
      (edu && edu.length > 0) ||
      (exp && exp.length > 0) ||
      (skills && skills.length > 0) ||
      (projects && projects.length > 0)
    );

    if (!hasAnyData) {
      if (globalToastFn) globalToastFn('Open Options to set up profile first', true);
      return { filledCount: 0, error: 'Profile is empty' };
    }

    const adapter = adapterRegistry.getActiveAdapter();
    const fields = await adapter.scanForm();

    const values: Record<string, string> = {};
    const canonicalCounters: Record<string, number> = {};
    let alreadyFilledCount = 0;

    for (const f of fields) {
      if (f.fieldType === 'file') continue;

      // Never overwrite values the user has already typed into text/textarea inputs
      const existingEl = domScanner.getElement(f.id);
      if (
        existingEl &&
        (existingEl.tagName === 'INPUT' || existingEl.tagName === 'TEXTAREA') &&
        f.fieldType !== 'checkbox' &&
        f.fieldType !== 'radio' &&
        (existingEl as HTMLInputElement).value.trim() !== ''
      ) {
        alreadyFilledCount++;
        continue;
      }

      const cField = f.canonicalField || '';
      const occurrenceIndex = canonicalCounters[cField] || 0;
      canonicalCounters[cField] = occurrenceIndex + 1;

      const sectionIndex = getFieldSectionIndex(f.id, occurrenceIndex);
      let val = resolveCanonicalValue(f.canonicalField, profile, edu, exp, skills, sectionIndex, projects);

      // Intelligent Degree option mapper
      if (f.canonicalField === 'DEGREE' && f.options && f.options.length > 0) {
        const targetEdu =
          sectionIndex === 0
            ? edu?.find((e: any) => e.level === 'ug') || edu?.[0]
            : edu?.find((e: any) => e.level === '12th' && e.degree && e.degree !== 'N/A') || edu?.[sectionIndex];
        const userDeg = (targetEdu?.degree || '').toLowerCase();
        for (const opt of f.options) {
          const optText = (opt.label || opt.value || '').toLowerCase();
          if (
            (userDeg.includes('bachelor') ||
              userDeg.includes('b.tech') ||
              userDeg.includes('b.e') ||
              userDeg.includes('btech') ||
              userDeg.includes('b.s') ||
              userDeg.includes('bca') ||
              userDeg.includes('undergraduate')) &&
            optText.includes('bachelor')
          ) {
            val = opt.value || opt.label;
            break;
          }
          if (
            (userDeg.includes('master') ||
              userDeg.includes('m.tech') ||
              userDeg.includes('mtech') ||
              userDeg.includes('mba') ||
              userDeg.includes('mca') ||
              userDeg.includes('m.s') ||
              userDeg.includes('postgraduate')) &&
            optText.includes('master')
          ) {
            val = opt.value || opt.label;
            break;
          }
          if (
            (userDeg.includes('12th') || userDeg.includes('high school') || userDeg.includes('secondary') || userDeg.includes('intermediate')) &&
            (optText.includes('high school') || optText.includes('secondary') || optText.includes('intermediate'))
          ) {
            val = opt.value || opt.label;
            break;
          }
        }
      }

      // Intelligent Month option mapper for education dates
      if ((f.canonicalField === 'END_MONTH' || f.canonicalField === 'START_MONTH') && f.options && f.options.length > 0) {
        const eduRecord = edu[sectionIndex] || (sectionIndex === 0 ? edu[0] : null);
        const userMonth = f.canonicalField === 'END_MONTH' ? eduRecord?.endMonth : eduRecord?.startMonth;
        if (userMonth) {
          const monthNum = parseInt(userMonth, 10);
          if (!isNaN(monthNum) && monthNum >= 1 && monthNum <= 12) {
            const monthNames = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
            const targetName = monthNames[monthNum - 1];

            for (const opt of f.options) {
              const optVal = (opt.value || '').toLowerCase().trim();
              const optText = (opt.label || '').toLowerCase().trim();
              if (
                optVal === String(monthNum) ||
                optVal === String(monthNum).padStart(2, '0') ||
                optText.includes(targetName) ||
                optVal.includes(targetName.slice(0, 3))
              ) {
                val = opt.value || opt.label;
                break;
              }
            }
          }
        }
      }

      // Numeric sanitization for Compensation / Pay fields
      if (f.canonicalField === 'EXPECTED_CTC' || f.canonicalField === 'CURRENT_CTC') {
        const el = domScanner.getElement(f.id);
        const isNumericInput =
          el &&
          (el.getAttribute('type') === 'number' ||
            el.getAttribute('inputmode') === 'numeric' ||
            (el as HTMLInputElement).pattern?.includes('\\d') ||
            (f.label || '').toLowerCase().includes('minimum pay'));
        if (isNumericInput && val) {
          const stripped = val.replace(/[^\d.]/g, '');
          if (stripped) {
            val = Math.round(parseFloat(stripped)).toString();
          }
        }
      }

      if (f.canonicalField === 'PHONE') {
        const fullPhone = (profile.personal?.phone || '').trim();
        const spacedMatch = fullPhone.match(/^(\+\d{1,3})[\s-]+(.*)$/);
        const allDigits = fullPhone.replace(/\D/g, '');
        let dialCode = '+1';
        let nationalNum = allDigits;

        if (spacedMatch) {
          dialCode = spacedMatch[1];
          nationalNum = spacedMatch[2].replace(/\D/g, '');
        } else if (fullPhone.startsWith('+')) {
          if (allDigits.length === 12 && allDigits.startsWith('91')) {
            dialCode = '+91';
            nationalNum = allDigits.slice(2);
          } else if (allDigits.length === 11 && allDigits.startsWith('1')) {
            dialCode = '+1';
            nationalNum = allDigits.slice(1);
          } else if (allDigits.length > 10) {
            const ccLen = allDigits.length - 10;
            dialCode = `+${allDigits.slice(0, ccLen)}`;
            nationalNum = allDigits.slice(ccLen);
          }
        }
        const dialDigits = dialCode.replace(/\D/g, '');
        const isCountryCodeField = /country\s*code|dial\s*code/i.test(`${f.label || ''} ${f.name || ''} ${f.id || ''}`);

        if (f.options && f.options.length > 0) {
          const matchedOpt = f.options.find((opt) => {
            const valLower = (opt.value || '').toLowerCase().trim();
            const textLower = (opt.label || '').toLowerCase().trim();
            return (
              valLower === dialCode ||
              valLower === dialDigits ||
              textLower.includes(dialCode) ||
              textLower.includes(`(${dialCode})`) ||
              valLower.includes('mobile') ||
              textLower.includes('mobile') ||
              valLower.includes('cell') ||
              textLower.includes('cell')
            );
          });
          if (matchedOpt) {
            val = matchedOpt.value || matchedOpt.label;
          }
        } else if (isCountryCodeField) {
          val = dialCode;
        } else {
          val = nationalNum.length >= 7 && nationalNum.length <= 15 ? nationalNum : fullPhone;
        }
      }

      // Intelligent Country option mapper (exact match first, then word-boundary match)
      if (f.canonicalField === 'COUNTRY' && f.options && f.options.length > 0 && profile.address?.country) {
        const targetCountry = profile.address.country.toLowerCase().trim();
        const escapedCountry = targetCountry.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const wordRegex = new RegExp(`(?:^|[^a-z0-9])${escapedCountry}(?:$|[^a-z0-9])`, 'i');
        let matchedCountry: string | undefined;

        for (const opt of f.options) {
          const optVal = (opt.value || '').toLowerCase().trim();
          const optText = (opt.label || '').toLowerCase().trim();
          if (!optVal && !optText) continue;
          if (optText.includes('select') || optText.includes('choose')) continue;
          if (optVal === targetCountry || optText === targetCountry) {
            matchedCountry = opt.value || opt.label;
            break;
          }
        }
        if (!matchedCountry) {
          for (const opt of f.options) {
            const optVal = (opt.value || '').toLowerCase().trim();
            const optText = (opt.label || '').toLowerCase().trim();
            if (!optVal && !optText) continue;
            if (optText.includes('select') || optText.includes('choose')) continue;
            if (wordRegex.test(optText) || wordRegex.test(optVal)) {
              matchedCountry = opt.value || opt.label;
              break;
            }
          }
        }
        if (matchedCountry) {
          val = matchedCountry;
        }
      }

      // Intelligent State option mapper
      if (f.canonicalField === 'STATE' && f.options && f.options.length > 0 && profile.address?.state) {
        const countryHint = profile.address?.country;
        for (const opt of f.options) {
          if (matchSubdivisionOption(opt.value, opt.label, profile.address.state, countryHint)) {
            val = opt.value || opt.label;
            break;
          }
        }
      }

      // If not resolved from canonical profile, check candidate's saved Answer Bank only
      // Do NOT run unsolicited AI narrative generation to invent/hallucinate text for missing fields
      if (!val && f.label && answers && answers.length > 0) {
        try {
          const bankMatch = aiService.findBestAnswerBankMatch(f.label.toLowerCase().trim(), answers);
          if (bankMatch && bankMatch.answer) {
            val = bankMatch.answer;
          }
        } catch (genErr) {
          console.warn('[happlied QuickFill] Answer Bank lookup note:', genErr);
        }
      }

      // Intelligent Notice Period / Availability option mapper
      if (f.canonicalField === 'NOTICE_PERIOD' && f.options && f.options.length > 0) {
        const days = parseInt(val || '0', 10);
        let targetHint = (val || 'immediate').toLowerCase();
        if (!isNaN(days)) {
          if (days === 0) targetHint = 'immediately';
          else if (days <= 15) targetHint = '15 days';
          else if (days <= 30) targetHint = '30 days';
          else if (days <= 60) targetHint = '60 days';
          else targetHint = 'more than 60';
        }
        const matchedOpt = f.options.find((opt) => {
          const l = (opt.label || opt.value || '').toLowerCase();
          return l.includes(targetHint) || (targetHint === 'immediately' && l.includes('immediate'));
        });
        if (matchedOpt) val = matchedOpt.value || matchedOpt.label;
      }

      // Intelligent Studying / Working status option mapper
      if (f.canonicalField === 'CURRENTLY_WORKING' && f.options && f.options.length > 0) {
        const hasStudentOpt = f.options.some((o) => (o.label || '').toLowerCase().includes('student'));
        if (hasStudentOpt) {
          const isWorking = exp?.some((e: any) => e.currentlyWorking && e.employmentType === 'Full-time');
          const ug = edu?.find((e: any) => e.level === 'ug' || e.level === 'pg') || edu?.[0];
          const gradYear = parseInt(String(ug?.graduationYear || ''), 10);
          const targetStatus = isWorking
            ? 'working professional'
            : !isNaN(gradYear) && gradYear <= new Date().getFullYear()
              ? 'recently graduated'
              : 'student';
          const matchedOpt = f.options.find((o) => (o.label || '').toLowerCase().includes(targetStatus));
          if (matchedOpt) val = matchedOpt.value || matchedOpt.label;
        }
      }

      // Choice options value reconciliation (e.g. Yes -> 1/true/Yes, or matching dropdown option)
      if (f.options && f.options.length > 0) {
        if (val) {
          const normVal = val.toLowerCase().trim();
          const matchedOpt = f.options.find(
            (opt) =>
              opt.value.toLowerCase().trim() === normVal ||
              opt.label.toLowerCase().trim() === normVal ||
              (f.canonicalField === 'PREFIX' &&
                (opt.label.toLowerCase().replace(/\./g, '').trim() === normVal.replace(/\./g, '') ||
                  opt.value.toLowerCase().replace(/\./g, '').trim() === normVal.replace(/\./g, ''))) ||
              (normVal === 'yes' && (opt.value === '1' || opt.value === 'true' || opt.label.toLowerCase() === 'yes')) ||
              (normVal === 'no' && (opt.value === '0' || opt.value === 'false' || opt.label.toLowerCase() === 'no'))
          );
          if (matchedOpt) {
            val = matchedOpt.value || matchedOpt.label;
          }
        }
      }

      if (val) {
        values[f.id] = val;
      }
    }

    const count = Object.keys(values).length;
    if (count === 0) {
      if (window === window.top) {
        try {
          const frameRes = await safeSendMessageAsync<any>({ type: 'AUTOFILL_ALL_FRAMES' });
          if (frameRes && frameRes.filledCount > 0) {
            if (globalToastFn) globalToastFn(`⚡ Autofilled ${frameRes.filledCount} fields!`);
            return { filledCount: frameRes.filledCount };
          }
        } catch {}
      }
      if (alreadyFilledCount > 0) {
        if (globalToastFn) globalToastFn(`✓ ${alreadyFilledCount} fields already filled`);
        return { filledCount: 0 };
      }
      if (globalToastFn) globalToastFn('No fillable fields matched', true);
      return { filledCount: 0, error: 'No fillable fields matched' };
    }

    const results = await adapter.fillFields(values);
    let successful = results.filter((r) => r.success).length;

    // Also autofill any embedded iframes (skipping top frame since it was just filled)
    if (window === window.top) {
      try {
        const frameRes = await safeSendMessageAsync<any>({ type: 'AUTOFILL_ALL_FRAMES', skipTopFrame: true });
        if (frameRes && frameRes.filledCount > 0) {
          successful += frameRes.filledCount;
        }
      } catch {}
    }

    // Apply brand sage outline for 2s only to fields that succeeded
    for (const res of results) {
      if (!res.success) continue;
      const el = domScanner.getElement(res.fieldId);
      if (el) {
        const prevOutline = el.style.outline;
        const prevOffset = el.style.outlineOffset;
        el.style.outline = '2px solid #AEAC78';
        el.style.outlineOffset = '2px';
        setTimeout(() => {
          el.style.outline = prevOutline;
          el.style.outlineOffset = prevOffset;
        }, 2000);
      }
    }

    if (globalToastFn) {
      globalToastFn(`⚡ Autofilled ${successful} fields!`);
    }

    return { filledCount: successful };
  } catch (err: any) {
    if (globalToastFn) globalToastFn('Could not fill form', true);
    return { filledCount: 0, error: err?.message };
  } finally {
    isAutofillRunning = false;
  }
}

function scrapeJobDescriptionFromDOM(): { text: string; title: string; company: string } {
  const company = extractCompanyName();
  const title = document.title ? document.title.split(/[-|–•]/)[0].trim() : 'Job Opening';

  // Common job description selectors across Greenhouse, Lever, Workday, LinkedIn, Ashby, etc.
  const selectors = [
    '[data-automation-id="jobPostingDescription"]',
    '#content.job-description',
    '#job-description',
    '.job-description',
    '.description__text',
    '.show-more-less-html__markup',
    '.posting-requirements',
    '.section-page',
    '[data-testid="job-description"]',
    '.ashby-job-posting-description',
    'article',
    'main',
  ];

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el && el.textContent && el.textContent.trim().length > 100) {
      return {
        text: el.textContent.trim().slice(0, 8000),
        title,
        company,
      };
    }
  }

  // Fallback: document body text truncated
  const bodyText = (document.body?.innerText || '').slice(0, 5000);
  return {
    text: bodyText,
    title,
    company,
  };
}

function formatDateMMYYYY(dateStr: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  if (/^\d{2}\/\d{4}$/.test(trimmed)) return trimmed;
  const yyyyMm = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (yyyyMm) return `${yyyyMm[2]}/${yyyyMm[1]}`;
  const yyyyMm2 = trimmed.match(/^(\d{4})\/(\d{2})$/);
  if (yyyyMm2) return `${yyyyMm2[2]}/${yyyyMm2[1]}`;
  const mmYyyy = trimmed.match(/^(\d{2})-(\d{4})$/);
  if (mmYyyy) return `${mmYyyy[1]}/${mmYyyy[2]}`;
  const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const monthMatch = trimmed.match(/([a-zA-Z]+)[,\s]+(\d{4})/);
  if (monthMatch) {
    const mStr = monthMatch[1].toLowerCase().slice(0, 3);
    const mIdx = monthNames.indexOf(mStr);
    if (mIdx !== -1) {
      const mm = String(mIdx + 1).padStart(2, '0');
      return `${mm}/${monthMatch[2]}`;
    }
  }
  return trimmed;
}

function getFieldSectionIndex(fieldId: string, occurrenceIndex: number): number {
  const el = domScanner.getElement(fieldId);
  if (!el) return occurrenceIndex;

  // 1. Check closest section container with heading or automation id
  let current: HTMLElement | null = el.parentElement;
  while (current && current !== document.body && current.tagName !== 'FORM') {
    const autoId = current.getAttribute('data-automation-id') || '';
    const autoMatch = autoId.match(/(?:workexperience|education)[-_]?(\d+)/i);
    if (autoMatch) {
      return Math.max(0, parseInt(autoMatch[1], 10) - 1);
    }
    current = current.parentElement;
  }

  // 2. Find nearest preceding heading in document order (e.g. "Education 1", "Education 2", "Work Experience 1")
  try {
    const allHeadings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, [role="heading"], legend, [data-automation-id*="Header"]'));
    const preceding = allHeadings.filter(
      (h) => (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING) !== 0
    );
    if (preceding.length > 0) {
      for (let i = preceding.length - 1; i >= 0; i--) {
        const text = (preceding[i].textContent || '').trim();
        const match = text.match(/(?:Work Experience|Education|Experience)\s*(\d+)/i);
        if (match) {
          return Math.max(0, parseInt(match[1], 10) - 1);
        }
      }
    }
  } catch {
    // Fallback to occurrenceIndex if compareDocumentPosition fails
  }

  return occurrenceIndex;
}

function resolveCanonicalValue(
  canonical: string | undefined,
  profile: any,
  edu: any[],
  exp: any[],
  skills: any[],
  sectionIndex: number = 0,
  projects: any[] = []
): string {
  if (!profile || !canonical) return '';
  switch (canonical) {
    case 'PREFIX': {
      const g = (profile.personal?.gender || '').toLowerCase().trim();
      if (g === 'female' || g === 'f' || g.includes('woman')) return 'Ms.';
      if (g === 'male' || g === 'm' || g === 'man') return 'Mr.';
      return '';
    }
    case 'FIRST_NAME':
      return profile.personal?.firstName || '';
    case 'LAST_NAME':
      return profile.personal?.lastName || '';
    case 'FULL_NAME':
      return profile.personal?.fullName || `${profile.personal?.firstName || ''} ${profile.personal?.lastName || ''}`.trim();
    case 'PREFERRED_NAME':
      return profile.personal?.firstName || '';
    case 'EMAIL':
      return profile.personal?.email || '';
    case 'PHONE':
      return profile.personal?.phone || '';
    case 'ADDRESS':
      return profile.address?.addressLine1 || profile.address?.line1 || '';
    case 'ADDRESS_LINE_2':
      return profile.address?.addressLine2 || profile.address?.line2 || '';
    case 'ADDRESS_LINE_3':
      return (profile.address as any)?.addressLine3 || (profile.address as any)?.line3 || '';
    case 'CITY':
      return profile.address?.city || '';
    case 'STATE':
      return profile.address?.state || '';
    case 'COUNTRY':
      return profile.address?.country || '';
    case 'ZIP_CODE':
      return profile.address?.postalCode || '';
    case 'FULL_LOCATION': {
      const parts = [profile.address?.city, profile.address?.state, profile.address?.country].filter(Boolean);
      return parts.join(', ');
    }
    case 'LINKEDIN_URL':
      return profile.links?.linkedInUrl || profile.links?.linkedin || '';
    case 'GITHUB_URL':
      return profile.links?.githubUrl || profile.links?.github || '';
    case 'PORTFOLIO_URL':
      return profile.links?.portfolioUrl || profile.links?.portfolio || '';
    case 'FACEBOOK_URL':
      return (profile.links as any)?.facebookUrl || (profile.links as any)?.facebook || '';
    case 'TWITTER_URL':
    case 'X_URL':
      return profile.links?.xUrl || (profile.links as any)?.twitterUrl || (profile.links as any)?.twitter || '';
    case 'BEHANCE_URL':
      return profile.links?.behanceUrl || '';
    case 'DRIBBBLE_URL':
      return profile.links?.dribbbleUrl || '';
    case 'LEETCODE_URL':
      return profile.links?.leetcodeUrl || '';
    case 'CODEFORCES_URL':
      return profile.links?.codeforcesUrl || '';
    case 'CODECHEF_URL':
      return profile.links?.codechefUrl || '';
    case 'HACKERRANK_URL':
      return profile.links?.hackerrankUrl || '';
    case 'KAGGLE_URL':
      return profile.links?.kaggleUrl || '';
    case 'MEDIUM_URL':
      return profile.links?.mediumUrl || '';
    case 'GFG_URL':
      return profile.links?.gfgUrl || '';
    case 'RESUME_URL':
      return profile.links?.resumeDriveUrl || (profile.links as any)?.resumeUrl || '';
    case 'COLLEGE': {
      const ugList = edu?.filter((e: any) => (e.level === 'ug' || e.level === 'pg' || e.level === 'other') && e.institution && e.institution !== 'N/A' && e.level !== '10th' && e.level !== '12th') || [];
      const bestUg = ugList.find((e: any) => /b\.?tech|be|bachelor|master|m\.?tech|bsc|bca|mca/i.test(e.degree || '')) || ugList[0] || edu?.find((e: any) => e.level === 'ug') || edu?.[0];
      if (sectionIndex === 0) {
        return bestUg?.institution && bestUg.institution !== 'N/A' ? bestUg.institution : '';
      }
      if (sectionIndex === 1) {
        const sec = edu?.find((e: any) => (e.level === '12th' || e.level === '10th') && e.institution && e.institution !== 'N/A');
        if (sec) return sec.institution;
        const other = edu?.find((e: any, idx: number) => idx > 0 && e.institution && e.institution !== 'N/A');
        return other?.institution || '';
      }
      return '';
    }
    case 'DEGREE': {
      const ugList = edu?.filter((e: any) => (e.level === 'ug' || e.level === 'pg' || e.level === 'other') && e.degree && e.degree !== 'N/A' && e.level !== '10th' && e.level !== '12th') || [];
      const bestUg = ugList.find((e: any) => /b\.?tech|be|bachelor|master|m\.?tech|bsc|bca|mca/i.test(e.degree || '')) || ugList[0] || edu?.find((e: any) => e.level === 'ug') || edu?.[0];
      if (sectionIndex === 0) {
        return bestUg?.degree && bestUg.degree !== 'N/A' ? bestUg.degree : '';
      }
      if (sectionIndex === 1) {
        const sec = edu?.find((e: any) => e.level === '12th' && e.degree && e.degree !== 'N/A');
        if (sec) return sec.degree;
        const other = edu?.find((e: any, idx: number) => idx > 0 && e.degree && e.degree !== 'N/A');
        return other?.degree || (sec ? 'High School Diploma' : '');
      }
      return '';
    }
    case 'BRANCH': {
      const ugList = edu?.filter((e: any) => (e.level === 'ug' || e.level === 'pg' || e.level === 'other') && e.branch && e.branch !== 'N/A' && e.level !== '10th' && e.level !== '12th') || [];
      const bestUg = ugList.find((e: any) => /b\.?tech|be|bachelor|master|m\.?tech|bsc|bca|mca/i.test(e.degree || '')) || ugList[0] || edu?.find((e: any) => e.level === 'ug') || edu?.[0];
      if (sectionIndex === 0) {
        return bestUg?.fieldOfStudy || (bestUg?.branch && bestUg.branch !== 'N/A' && bestUg.branch !== 'General' ? bestUg.branch : '');
      }
      if (sectionIndex === 1) {
        const sec = edu?.find((e: any) => e.level === '12th');
        return sec?.fieldOfStudy || (sec?.branch && sec.branch !== 'N/A' && sec.branch !== 'General' ? sec.branch : '');
      }
      return '';
    }
    case 'CGPA': {
      const ugList = edu?.filter((e: any) => (e.level === 'ug' || e.level === 'pg' || e.level === 'other') && (e.cgpa || e.percentage) && e.level !== '10th' && e.level !== '12th') || [];
      const bestUg = ugList.find((e: any) => /b\.?tech|be|bachelor|master|m\.?tech|bsc|bca|mca/i.test(e.degree || '')) || ugList[0] || edu?.find((e: any) => e.level === 'ug') || edu?.[0];
      if (sectionIndex === 0) {
        return bestUg?.gpa || (bestUg?.cgpa && bestUg.cgpa !== 'N/A' ? bestUg.cgpa : bestUg?.percentage && bestUg.percentage !== 'N/A' ? bestUg.percentage : '');
      }
      if (sectionIndex === 1) {
        const sec = edu?.find((e: any) => e.level === '12th');
        return sec?.percentage || sec?.cgpa || '';
      }
      return '';
    }
    case 'GRADUATION_YEAR': {
      const ugList = edu?.filter((e: any) => (e.level === 'ug' || e.level === 'pg' || e.level === 'other') && e.graduationYear && e.level !== '10th' && e.level !== '12th') || [];
      const bestUg = ugList.find((e: any) => /b\.?tech|be|bachelor|master|m\.?tech|bsc|bca|mca/i.test(e.degree || '')) || ugList[0] || edu?.find((e: any) => e.level === 'ug') || edu?.[0];
      if (sectionIndex === 0) {
        return bestUg?.endDate || (bestUg?.graduationYear && bestUg.graduationYear !== 'N/A' ? bestUg.graduationYear.toString() : '');
      }
      if (sectionIndex === 1) {
        const sec = edu?.find((e: any) => e.level === '12th');
        return sec?.graduationYear ? sec.graduationYear.toString() : '';
      }
      return '';
    }
    case 'START_MONTH': {
      const targetEdu = sectionIndex > 0 ? edu?.[sectionIndex] : edu?.[0];
      return targetEdu?.startMonth || '';
    }
    case 'START_YEAR': {
      const ugList = edu?.filter((e: any) => (e.level === 'ug' || e.level === 'pg' || e.level === 'other') && e.startYear && e.level !== '10th' && e.level !== '12th') || [];
      const bestUg = ugList.find((e: any) => /b\.?tech|be|bachelor|master|m\.?tech|bsc|bca|mca/i.test(e.degree || '')) || ugList[0] || edu?.find((e: any) => e.level === 'ug') || edu?.[0];
      const targetEdu = sectionIndex === 0 ? bestUg : (edu?.find((e: any) => e.level === '12th') || edu?.[sectionIndex]);
      return targetEdu?.startYear && targetEdu.startYear !== 'N/A' ? targetEdu.startYear.toString() : '';
    }
    case 'END_MONTH': {
      const targetEdu = sectionIndex > 0 ? edu?.[sectionIndex] : edu?.[0];
      return targetEdu?.endMonth || '';
    }
    case 'END_YEAR': {
      const ugList = edu?.filter((e: any) => (e.level === 'ug' || e.level === 'pg' || e.level === 'other') && e.graduationYear && e.level !== '10th' && e.level !== '12th') || [];
      const bestUg = ugList.find((e: any) => /b\.?tech|be|bachelor|master|m\.?tech|bsc|bca|mca/i.test(e.degree || '')) || ugList[0] || edu?.find((e: any) => e.level === 'ug') || edu?.[0];
      const targetEdu = sectionIndex === 0 ? bestUg : (edu?.find((e: any) => e.level === '12th') || edu?.[sectionIndex]);
      return targetEdu?.graduationYear && targetEdu.graduationYear !== 'N/A' ? targetEdu.graduationYear.toString() : '';
    }
    case 'CLASS_10_PERCENTAGE': {
      const e10 = edu?.find((e: any) => e.level === '10th');
      return e10?.percentage || e10?.cgpa || '';
    }
    case 'CLASS_10_BOARD': {
      const e10 = edu?.find((e: any) => e.level === '10th');
      return e10?.board && e10.board !== 'N/A' ? e10.board : '';
    }
    case 'CLASS_10_YEAR': {
      const e10 = edu?.find((e: any) => e.level === '10th');
      return e10?.graduationYear && e10.graduationYear !== 'N/A' ? String(e10.graduationYear) : '';
    }
    case 'CLASS_10_SCHOOL': {
      const e10 = edu?.find((e: any) => e.level === '10th');
      return e10?.institution && e10.institution !== 'N/A' ? e10.institution : '';
    }
    case 'CLASS_12_PERCENTAGE': {
      const e12 = edu?.find((e: any) => e.level === '12th');
      return e12?.percentage || e12?.cgpa || '';
    }
    case 'CLASS_12_BOARD': {
      const e12 = edu?.find((e: any) => e.level === '12th');
      return e12?.board && e12.board !== 'N/A' ? e12.board : '';
    }
    case 'CLASS_12_YEAR': {
      const e12 = edu?.find((e: any) => e.level === '12th');
      return e12?.graduationYear && e12.graduationYear !== 'N/A' ? String(e12.graduationYear) : '';
    }
    case 'CLASS_12_SCHOOL': {
      const e12 = edu?.find((e: any) => e.level === '12th');
      return e12?.institution && e12.institution !== 'N/A' ? e12.institution : '';
    }
    case 'UG_ROLL_NO': {
      const ug = edu?.find((e: any) => e.level === 'ug' && e.rollNo && e.rollNo !== 'N/A');
      return ug?.rollNo || '';
    }
    case 'JOB_TITLE': {
      const item = exp?.[sectionIndex];
      const title = item?.designation || '';
      if (/academic background|specialize in|building reliable/i.test(title)) return '';
      return title;
    }
    case 'COMPANY_NAME': {
      const item = exp?.[sectionIndex];
      const comp = item?.companyName || '';
      const fullName = (profile.personal?.fullName || `${profile.personal?.firstName || ''} ${profile.personal?.lastName || ''}`).trim().toLowerCase();
      if (fullName && comp.toLowerCase() === fullName) return '';
      if (/academic background|specialize in|building reliable/i.test(comp)) return '';
      return comp;
    }
    case 'JOB_LOCATION': {
      const item = exp?.[sectionIndex];
      const loc = item?.location || '';
      if (/academic background|specialize in|building reliable/i.test(loc)) return profile.address?.city || '';
      return loc || profile.address?.city || '';
    }
    case 'CURRENTLY_WORKING': {
      const item = exp?.[sectionIndex];
      return item?.currentlyWorking ? 'true' : 'false';
    }
    case 'JOB_START_DATE': {
      const item = exp?.[sectionIndex];
      return formatDateMMYYYY(item?.startDate || '');
    }
    case 'JOB_END_DATE': {
      const item = exp?.[sectionIndex];
      return item?.currentlyWorking ? '' : formatDateMMYYYY(item?.endDate || '');
    }
    case 'ROLE_DESCRIPTION': {
      const item = exp?.[sectionIndex];
      const desc = item?.description || item?.responsibilities || '';
      if (/academic background.*specialize in/i.test(desc) && (!item?.companyName || item?.companyName === profile.personal?.fullName)) {
        return '';
      }
      return desc;
    }
    case 'EXPERIENCE': {
      const expYears = (profile.preferences as any)?.yearsOfExperience || (profile as any)?.yearsOfExperience;
      if (expYears) return String(expYears);
      return exp?.[0] ? `${exp[0].designation} at ${exp[0].companyName}` : '';
    }
    case 'SKILLS':
      return skills?.map((s: any) => s.name).join(', ') || '';
    case 'WORK_AUTHORIZATION':
      return profile.preferences?.workAuthorizationStatus || '';
    case 'VISA_SPONSORSHIP':
      return profile.preferences?.requiresVisaSponsorship !== undefined ? (profile.preferences.requiresVisaSponsorship ? 'Yes' : 'No') : '';
    case 'RELOCATION':
      return profile.preferences?.willingToRelocate !== undefined ? (profile.preferences.willingToRelocate ? 'Yes' : 'No') : '';
    case 'BACKLOGS':
      return '';
    case 'UNIVERSITY_NOC':
      return '';
    case 'INTERNSHIP_DURATION':
      return '';
    case 'IN_OFFICE': {
      if (!profile.preferences?.workModel) return '';
      return profile.preferences.workModel === 'Remote' ? 'No' : 'Yes';
    }
    case 'US_CITIZEN':
      return '';
    case 'CITIZENSHIP':
      return profile.address?.country || '';
    case 'FOREIGN_RESIDENCY':
      return '';
    case 'FOREIGN_RESIDENCY_NON_CITIZEN':
      return '';
    case 'FUTURE_OPPORTUNITIES':
      return '';
    case 'CONSENT_DATA_PROTECTION':
    case 'CONSENT_TERMS':
    case 'CONSENT_DEMOGRAPHIC':
      return '';
    case 'NOTICE_PERIOD':
      return profile.preferences?.noticePeriodDays || '';
    case 'CURRENT_CTC':
      return profile.preferences?.currentCompensation || '';
    case 'EXPECTED_CTC':
      return profile.preferences?.expectedCompensation || '';
    case 'GENDER':
      return profile.personal?.gender || '';
    case 'RACE_ETHNICITY':
      return profile.personal?.race || '';
    case 'VETERAN_STATUS':
      return profile.preferences?.veteranStatus || '';
    case 'DISABILITY_STATUS':
      return profile.preferences?.disabilityStatus || '';
    case 'DEGREE_AND_SPECIALIZATION': {
      const ug = edu?.find((e: any) => e.level === 'ug' || e.level === 'pg') || edu?.[0];
      if (!ug?.degree) return '';
      return ug.branch && ug.branch !== 'N/A' ? `${ug.degree} in ${ug.branch}` : ug.degree;
    }
    case 'POSITION_APPLIED':
      return profile.preferences?.preferredTitles?.[0] || '';
    case 'EXPERIENCE_LEVEL': {
      if (!exp || exp.length === 0) return '';
      const hasFullTime = exp.some((e: any) => e.employmentType === 'Full-time');
      const hasIntern = exp.some((e: any) => e.employmentType === 'Internship');
      if (hasFullTime) return '1–2 years';
      if (hasIntern) return 'Internship experience';
      return '';
    }
    case 'PROJECT_1_LIVE_URL':
      return projects[0]?.liveUrl || '';
    case 'PROJECT_1_GITHUB_URL':
      return projects[0]?.githubUrl || '';
    case 'PROJECT_1_TECH_STACK':
      return projects[0]?.technologies?.join(', ') || '';
    case 'PROJECT_2_LIVE_URL':
      return projects[1]?.liveUrl || '';
    case 'PROJECT_2_GITHUB_URL':
      return projects[1]?.githubUrl || '';
    case 'PROJECT_2_TECH_STACK':
      return projects[1]?.technologies?.join(', ') || '';
    default: {
      if (canonical && profile.links?.otherLinks) {
        const norm = canonical.toLowerCase();
        const found = profile.links.otherLinks.find(
          (l: any) => l.label && (norm.includes(l.label.toLowerCase()) || l.label.toLowerCase().includes(norm))
        );
        if (found) return found.url;
      }
      return '';
    }
  }
}

let isSubmitDetectionInitialized = false;
let lastRecordedTime = 0;
let lastRecordedUrl = '';

function isAuthPageOrForm(targetForm?: HTMLFormElement | null): boolean {
  if (typeof window === 'undefined') return false;
  const url = window.location.href.toLowerCase();
  const pathname = window.location.pathname.toLowerCase();
  const title = (document.title || '').toLowerCase().trim();

  // 1. Auth URL patterns
  const authUrlKeywords = [
    '/login',
    '/signin',
    '/sign-in',
    '/auth',
    '/oauth',
    '/sso',
    '/session',
    '/accounts/login',
    '/user/login',
    '/password',
    '/checkpoint',
    '/authenticate',
    '/register',
    '/signup',
    '/sign-up',
    '/forgot-password',
    '/reset-password',
    '/verify',
    '/otp',
    '/2fa',
    '/two-factor',
    '/mfa',
  ];
  if (authUrlKeywords.some((kw) => pathname.includes(kw) || url.includes(kw))) {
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
  if (authTitleKeywords.some((kw) => title.includes(kw))) {
    return true;
  }

  // 3. Active form check: password input without resume/job fields
  const form = targetForm || document.activeElement?.closest('form') || document.querySelector('form');
  if (form) {
    const hasPassword = !!form.querySelector('input[type="password"]');
    const hasResumeUpload = !!form.querySelector('input[type="file"]');
    const formText = (form.innerText || '').toLowerCase();
    const hasJobKeywords = /resume|curriculum vitae|\bcv\b|portfolio|cover letter|experience|education|applicant|position/i.test(formText);
    if (hasPassword && !hasResumeUpload && !hasJobKeywords) {
      return true;
    }
  }

  return false;
}

function initSubmitDetection() {
  if (typeof document === 'undefined' || isSubmitDetectionInitialized) return;
  isSubmitDetectionInitialized = true;

  document.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    recordApplicationOnSubmit(form);
  }, true);

  document.addEventListener(
    'click',
    (e) => {
      const target = e.target as HTMLElement;
      if (!target) return;
      const btn = target.closest('button, input[type="submit"], [role="button"]');
      if (btn) {
        const text = (btn.textContent || btn.getAttribute('value') || '').toLowerCase().trim();
        if (
          text === 'submit application' ||
          text.includes('submit application') ||
          text === 'send application' ||
          text.includes('send application') ||
          text === 'apply now' ||
          (text === 'apply' && !text.includes('filter') && !text.includes('coupon'))
        ) {
          const form = btn.closest('form') as HTMLFormElement | null;
          recordApplicationOnSubmit(form);
        }
      }
    },
    true
  );
}

function extractCompanyName(): string {
  const host = window.location.hostname.toLowerCase();
  const pathParts = window.location.pathname.split('/').filter(Boolean);

  if (host.includes('greenhouse.io') || host.includes('lever.co')) {
    if (pathParts.length > 0 && pathParts[0] !== 'jobs' && pathParts[0] !== 'apply') {
      return pathParts[0].charAt(0).toUpperCase() + pathParts[0].slice(1);
    }
  }

  if (host.includes('myworkdayjobs.com')) {
    const sub = host.split('.')[0];
    return sub.charAt(0).toUpperCase() + sub.slice(1);
  }

  // Generic: strip common prefixes
  const cleanHost = host.replace(/^(www|careers|jobs|app)\./, '');
  const mainDomain = cleanHost.split('.')[0];
  if (mainDomain && mainDomain !== 'docs' && mainDomain !== 'forms') {
    return mainDomain.charAt(0).toUpperCase() + mainDomain.slice(1);
  }

  // Fallback: title splitting
  const titleParts = document.title.split(/[-|–•]/);
  if (titleParts.length > 1) {
    const candidate = titleParts[titleParts.length - 1].trim();
    if (candidate.length < 30) return candidate;
  }

  return 'Company';
}

function recordApplicationOnSubmit(targetForm?: HTMLFormElement | null) {
  try {
    const now = Date.now();
    // Cooldown: prevent multiple events (click + submit) or double firing within 30 seconds
    if (now - lastRecordedTime < 30000 && lastRecordedUrl === window.location.href) {
      return;
    }

    // 1. Guard against auth / login / signup pages
    if (isAuthPageOrForm(targetForm)) {
      return;
    }

    // 2. Job title sanity check (ensure it is not a login/dashboard title)
    const rawTitle = (document.title || '').split(/[-|–•]/)[0].trim();
    if (
      !rawTitle ||
      /^(sign in|log in|login|signin|register|signup|reset password|forgot password|welcome|dashboard|home|untitled|search|authentication)/i.test(rawTitle)
    ) {
      return;
    }

    // 3. Adapter & Generic Form validation
    const adapter = adapterRegistry.getActiveAdapter();
    const isGeneric = adapter.name.toLowerCase().includes('generic');

    if (isGeneric) {
      // For generic web pages, require positive indicators of an actual job application
      const form = targetForm || document.activeElement?.closest('form') || document.querySelector('form');
      const hasFile = !!form?.querySelector('input[type="file"]');
      const formText = (form?.innerText || '').toLowerCase();
      const hasJobTerms = /resume|curriculum vitae|\bcv\b|portfolio|cover letter|work experience|employment history|years of experience|expected ctc|expected salary|notice period|work authorization/i.test(formText);
      const urlHasJob = /\/(jobs|careers|apply|openings|positions|job)\b/i.test(window.location.pathname);

      if (!hasFile && !hasJobTerms && !urlHasJob) {
        // Not a job application form
        return;
      }
    }

    lastRecordedTime = now;
    lastRecordedUrl = window.location.href;

    const jobTitle = rawTitle || (document.title ? document.title.split(/[-|–•]/)[0].trim() : '') || 'Job Application';
    const companyName = extractCompanyName();
    const platform = adapter.name
      .replace(/ (Job Board|Application Form|Application Portal|Career Portal|Easy Apply|Web Form)/gi, '')
      .trim();

    safeSendMessage({
      type: 'RECORD_APPLICATION',
      data: {
        companyName,
        jobTitle,
        jobUrl: window.location.href,
        platform: platform || 'Company Portal',
      },
    });
  } catch {
    // Ignore error
  }
}

// ----------------------------------------------------------------------------
// Workday & Multi-Step Wizard Automator
// ----------------------------------------------------------------------------
let lastWizardUrl = typeof window !== 'undefined' ? window.location.href : '';
let lastWizardStepTitle = '';
let wizardDebounceTimer: any = null;

function detectCurrentStepIndicator(): string {
  if (typeof document === 'undefined') return '';

  try {
    const adapter = adapterRegistry.getActiveAdapter();
    if ((adapter as any).getCurrentStepTitle) {
      const title = (adapter as any).getCurrentStepTitle();
      if (title) return title;
    }

    // Workday / Generic / Google Forms step headers (avoid full document.body.innerText reflow)
    const headerMatch = document.querySelector(
      '[data-automation-id*="pageHeader"], [data-automation-id*="wizard"], [role="progressbar"], [aria-label*="Page "]'
    );
    if (headerMatch) {
      const text = (headerMatch.textContent || headerMatch.getAttribute('aria-label') || headerMatch.getAttribute('aria-valuenow') || '').trim();
      if (text) return text.slice(0, 50);
    }
  } catch {
    // ignore
  }

  return '';
}

function checkWizardStepChange() {
  clearTimeout(wizardDebounceTimer);
  wizardDebounceTimer = setTimeout(async () => {
    if (typeof window === 'undefined') return;
    const currentUrl = window.location.href;
    const currentStepTitle = detectCurrentStepIndicator();

    if (currentUrl !== lastWizardUrl || (currentStepTitle && currentStepTitle !== lastWizardStepTitle)) {
      lastWizardUrl = currentUrl;
      lastWizardStepTitle = currentStepTitle;

      try {
        const scanResult = await handleScanForm();
        if (scanResult.success && scanResult.data) {
          safeSendMessage({
            type: 'FORM_STEP_CHANGED',
            data: {
              ...scanResult.data,
              stepTitle: currentStepTitle,
            },
          });

          if (globalToastFn && currentStepTitle && currentStepTitle !== 'Application Form') {
            globalToastFn(`Step: ${currentStepTitle} (${scanResult.data.fields.length} fields detected)`);
          }
        }
      } catch (err) {
        console.warn('[happlied] Step change scan error:', err);
      }
    }
  }, 400);
}

function initWorkdayWizardWatcher() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  window.addEventListener('popstate', checkWizardStepChange);
  window.addEventListener('hashchange', checkWizardStepChange);

  let observer: MutationObserver | null = null;
  if (typeof MutationObserver !== 'undefined' && document.body) {
    observer = new MutationObserver(() => {
      if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
        observer?.disconnect();
        return;
      }
      checkWizardStepChange();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.addEventListener(
    'pagehide',
    () => {
      clearTimeout(wizardDebounceTimer);
      window.removeEventListener('popstate', checkWizardStepChange);
      window.removeEventListener('hashchange', checkWizardStepChange);
      observer?.disconnect();
      observer = null;
    },
    { once: true }
  );
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const startAll = () => {
    if ((window as any).__happliedContentScriptInitialized) return;
    (window as any).__happliedContentScriptInitialized = true;

    initWidgetWatcher();
    initKeyboardShortcut();
    initSubmitDetection();
    initWorkdayWizardWatcher();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startAll);
    window.addEventListener('load', startAll);
  } else {
    startAll();
    window.addEventListener('load', startAll);
  }
}
