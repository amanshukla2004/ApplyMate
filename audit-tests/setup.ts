import 'fake-indexeddb/auto';
import { vi } from 'vitest';

// Minimal fresh Chrome API mock reset per test file; individual integration tests override handlers as needed.
const storageData: Record<string, unknown> = {};

(globalThis as unknown as { chrome: unknown }).chrome = {
  runtime: {
    id: 'test-extension-id',
    lastError: undefined,
    sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => {
      cb?.({ success: true });
      return Promise.resolve({ success: true });
    }),
    onMessage: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
    },
    onInstalled: {
      addListener: vi.fn(),
    },
    openOptionsPage: vi.fn(),
  },
  tabs: {
    query: vi.fn((_q: unknown, cb?: (tabs: unknown[]) => void) => {
      const tabs = [{ id: 1, title: 'Mock Job Form', url: 'https://example.com/apply' }];
      cb?.(tabs);
      return Promise.resolve(tabs);
    }),
    sendMessage: vi.fn((_tabId: number, _msg: unknown, cb?: (res: unknown) => void) => {
      cb?.({ success: true });
    }),
    reload: vi.fn(),
    onActivated: { addListener: vi.fn(), removeListener: vi.fn() },
    onUpdated: { addListener: vi.fn(), removeListener: vi.fn() },
  },
  scripting: {
    executeScript: vi.fn(async () => []),
  },
  sidePanel: {
    setPanelBehavior: vi.fn(async () => {}),
    open: vi.fn(async () => {}),
  },
  commands: {
    onCommand: { addListener: vi.fn() },
  },
  storage: {
    local: {
      get: vi.fn((keys: string | string[] | null, cb?: (items: Record<string, unknown>) => void) => {
        const result: Record<string, unknown> = {};
        if (keys === null) {
          Object.assign(result, storageData);
        } else if (Array.isArray(keys)) {
          for (const k of keys) {
            if (k in storageData) result[k] = storageData[k];
          }
        } else if (typeof keys === 'string') {
          if (keys in storageData) result[keys] = storageData[keys];
        }
        cb?.(result);
        return Promise.resolve(result);
      }),
      set: vi.fn((items: Record<string, unknown>, cb?: () => void) => {
        Object.assign(storageData, items);
        cb?.();
        return Promise.resolve();
      }),
      remove: vi.fn((keys: string | string[], cb?: () => void) => {
        const arr = Array.isArray(keys) ? keys : [keys];
        for (const k of arr) delete storageData[k];
        cb?.();
        return Promise.resolve();
      }),
      clear: vi.fn((cb?: () => void) => {
        for (const k of Object.keys(storageData)) delete storageData[k];
        cb?.();
        return Promise.resolve();
      }),
    },
    onChanged: {
      addListener: vi.fn(),
      removeListener: vi.fn(),
    },
  },
};
