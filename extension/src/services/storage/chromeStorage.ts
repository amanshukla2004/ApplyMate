/**
 * chromeStorageClient — Wrapper around `chrome.storage.local` for extension settings
 * (theme, AI provider/model, API keys) with localStorage fallback.
 * Connects with: `SettingsView.tsx`, `Options.tsx`, `SidePanel.tsx`, and `aiService.ts`.
 */
import { AppSettings } from '../../types/profile';

const DEFAULT_SETTINGS: AppSettings = {
  aiEnabled: false,
  aiProvider: 'groq',
  autofillHighlight: true,
  showConfidenceScores: true,
  soundEffects: false,
  theme: 'light',
};

const SETTINGS_KEY = 'jobmate_settings';

export class ChromeStorageClient {
  private hasChromeStorage(): boolean {
    return typeof chrome !== 'undefined' && !!chrome?.storage?.local;
  }

  async getSettings(): Promise<AppSettings> {
    if (this.hasChromeStorage()) {
      return new Promise((resolve) => {
        chrome.storage.local.get([SETTINGS_KEY], (result) => {
          if (chrome.runtime?.lastError) {
            console.warn('[chromeStorage] Read warning:', chrome.runtime.lastError.message);
            resolve(DEFAULT_SETTINGS);
            return;
          }
          if (result && result[SETTINGS_KEY]) {
            resolve({ ...DEFAULT_SETTINGS, ...result[SETTINGS_KEY] });
          } else {
            resolve(DEFAULT_SETTINGS);
          }
        });
      });
    }

    // LocalStorage fallback for tests / standalone browser dev
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      }
    } catch {
      // Ignore fallback errors
    }
    return DEFAULT_SETTINGS;
  }

  async saveSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings();
    const updated = { ...current, ...settings };

    if (this.hasChromeStorage()) {
      return new Promise((resolve, reject) => {
        chrome.storage.local.set({ [SETTINGS_KEY]: updated }, () => {
          if (chrome.runtime?.lastError) {
            console.warn('[chromeStorage] Write error:', chrome.runtime.lastError.message);
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          resolve(updated);
        });
      });
    }

    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
    } catch {
      // Ignore fallback errors
    }
    return updated;
  }

  async clearSettings(): Promise<void> {
    if (this.hasChromeStorage()) {
      return new Promise((resolve) => {
        chrome.storage.local.remove([SETTINGS_KEY], () => {
          if (chrome.runtime?.lastError) {
            console.warn('[chromeStorage] Clear warning:', chrome.runtime.lastError.message);
          }
          resolve();
        });
      });
    }
    localStorage.removeItem(SETTINGS_KEY);
  }
}

export const chromeStorageClient = new ChromeStorageClient();
