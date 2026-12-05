/*
 * Purpose: Resolves the active browser tab, filters out restricted browser URLs, and dynamically injects dist/content.js when the content script does not answer PING.
 * Main exports/functions: TabManager.getActiveTab(), TabManager.ensureContentScriptInjected(tabId).
 * Connections: Imported by serviceWorker.ts and messageRouter.ts; injects content.js into active tab via chrome.scripting.executeScript and sends PING via chrome.tabs.sendMessage.
 * Assumptions/risks: Injects only into the top frame (missing allFrames: true) and skips chrome://, edge://, about:, chrome-extension:// URLs.
 */
/**
 * TabManager — Helper for querying active tabs and sending messages to content scripts.
 * Connects with: `serviceWorker.ts` and `messageRouter.ts`.
 */
export class TabManager {
  static async getActiveTab(): Promise<chrome.tabs.Tab | null> {
    if (typeof chrome === 'undefined' || !chrome.tabs) {
      return null;
    }

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id) return null;

      // Ensure tab is not an internal browser page
      if (
        tab.url?.startsWith('chrome://') ||
        tab.url?.startsWith('edge://') ||
        tab.url?.startsWith('chrome-extension://') ||
        tab.url?.startsWith('about:')
      ) {
        return null;
      }

      return tab;
    } catch {
      return null;
    }
  }

  static async ensureContentScriptInjected(tabId: number): Promise<boolean> {
    if (typeof chrome === 'undefined' || !chrome.scripting) {
      return false;
    }

    try {
      // Test ping first with a timeout
      const isAlive = await new Promise<boolean>((resolve) => {
        let responded = false;
        const timer = setTimeout(() => {
          if (!responded) resolve(false);
        }, 500);

        try {
          chrome.tabs.sendMessage(tabId, { type: 'PING' }, (response) => {
            responded = true;
            clearTimeout(timer);
            if (chrome.runtime.lastError || !response) {
              resolve(false);
            } else {
              resolve(true);
            }
          });
        } catch {
          clearTimeout(timer);
          resolve(false);
        }
      });

      if (isAlive) {
        return true;
      }

      // Inject content script if not responsive
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        files: ['content.js'],
      });

      // Brief delay to allow the content script to execute and register listeners
      await new Promise((r) => setTimeout(r, 150));
      return true;
    } catch (err) {
      console.warn('[HapplyMate] Script injection warning:', err);
      return false;
    }
  }
}
