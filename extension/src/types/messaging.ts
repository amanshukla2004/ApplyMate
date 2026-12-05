/*
 * Purpose: Declares typed IPC message contracts and payload interfaces exchanged between UI surfaces, background service worker, and content scripts.
 * Main exports/functions: SelectOption, DetectedField, FillResult, WebsiteMetadata, ExtensionMessage, MessageResponse.
 * Connections: Imports ApplicationField from canonicalFields.ts and SavedJobRecord from savedJob.ts; imported by messageRouter.ts, serviceWorker.ts, content.ts, adapters, Popup.tsx, SidePanel.tsx, and Options.tsx.
 * Assumptions/risks: Some runtime messages (e.g. EXECUTE_AUTOFILL_SHORTCUT, AUTOFILL_ALL_FRAMES, PROFILE_UPDATED, HAPPLIED_DATA_UPDATED) are used in code without all variants strictly enforced in ExtensionMessage.
 */
import { ApplicationField } from './canonicalFields';
import { SavedJobRecord } from './savedJob';

export interface SelectOption {
  label: string;
  value: string;
}

export type FieldStatus = 'MATCHED' | 'UNMATCHED' | 'NEEDS_REVIEW' | 'UNSUPPORTED';

export interface DetectedField {
  id: string; // Internal stable identifier
  tagName: string; // 'INPUT' | 'TEXTAREA' | 'SELECT'
  fieldType: string; // 'text', 'email', 'radio', etc.
  name?: string;
  elementId?: string;
  label?: string;
  placeholder?: string;
  ariaLabel?: string;
  autocomplete?: string;
  required: boolean;
  options?: SelectOption[];
  canonicalField?: ApplicationField;
  confidence: number;
  status: FieldStatus;
  proposedValue?: string;
}

export interface FillResult {
  fieldId: string;
  success: boolean;
  message?: string;
  errorCode?: string;
}

export interface WebsiteMetadata {
  url: string;
  hostname: string;
  adapterName: string;
  title: string;
}

export type ExtensionMessage =
  | { type: 'PING' }
  | { type: 'PONG'; version: string }
  | { type: 'AUTOFILL_ALL_FRAMES' }
  | { type: 'AUTOFILL_ACTIVE_FRAME' }
  | { type: 'SCAN_FORM'; tabId?: number }
  | { type: 'FORM_SCAN_RESULT'; fields: DetectedField[]; website?: WebsiteMetadata }
  | { type: 'FILL_FIELDS'; values: Record<string, string>; tabId?: number }
  | { type: 'FILL_RESULT'; results: FillResult[]; summary: { total: number; success: number; failed: number } }
  | { type: 'GET_ACTIVE_TAB_INFO' }
  | { type: 'ACTIVE_TAB_INFO_RESULT'; tabId?: number; url?: string; title?: string }
  | { type: 'OPEN_SIDE_PANEL' }
  | { type: 'OPEN_OPTIONS' }
  | { type: 'RELOAD_ACTIVE_TAB' }
  | { type: 'HIGHLIGHT_FIELD'; fieldId: string; highlight: boolean; tabId?: number }
  | { type: 'GET_USER_PROFILE' }
  | {
      type: 'EXECUTE_AUTOFILL_SHORTCUT';
      data?: {
        profile?: any;
        edu?: any[];
        exp?: any[];
        skills?: any[];
        answers?: any[];
        projects?: any[];
      };
    }
  | { type: 'SCRAPE_JOB_DESCRIPTION' }
  | { type: 'WORKDAY_STEP_CHANGED'; data: { stepTitle: string; fields: DetectedField[]; website: WebsiteMetadata } }
  | { type: 'FORM_STEP_CHANGED'; data: { stepTitle: string; fields: DetectedField[]; website: WebsiteMetadata } }
  | { type: 'RECORD_APPLICATION'; data: { companyName?: string; jobTitle?: string; jobUrl?: string; platform?: string } }
  | { type: 'SAVE_RAW_JOB'; data: { text: string } }
  | { type: 'GET_RECENT_SAVED_JOBS'; limit?: number }
  | { type: 'GET_ALL_SAVED_JOBS' }
  | { type: 'UPDATE_SAVED_JOB'; id: string; partial: Partial<SavedJobRecord> }
  | { type: 'DELETE_SAVED_JOB'; id: string }
  | { type: 'RERUN_JOB_EXTRACTION'; id: string }
  | { type: 'PROFILE_UPDATED' }
  | { type: 'HAPPLIED_DATA_UPDATED' };

export type MessageResponse<T = unknown> = {
  success: boolean;
  data?: T;
  error?: string;
};
