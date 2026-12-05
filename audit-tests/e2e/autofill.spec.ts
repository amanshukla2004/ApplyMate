import { test, expect, chromium, BrowserContext, Page } from '@playwright/test';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_PATH = path.resolve(__dirname, '../../extension/dist');

let server: http.Server;
let baseUrl: string;
let userDataDir: string;
let context: BrowserContext;

function createMockServer(): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });

      if (urlPath === '/react-form') {
        res.end(`<!doctype html>
<html>
<head><title>React Controlled Form</title></head>
<body>
  <form id="app-form">
    <label for="first_name">First Name</label>
    <input id="first_name" name="first_name" type="text" />
    <label for="email">Email</label>
    <input id="email" name="email" type="email" />
    <div id="react-state">{"first_name":"","email":"","inputEvents":0,"changeEvents":0,"blurEvents":0}</div>
  </form>
  <script>
    (function() {
      const state = { first_name: '', email: '', inputEvents: 0, changeEvents: 0, blurEvents: 0 };
      const out = document.getElementById('react-state');
      function render() { out.textContent = JSON.stringify(state); }
      ['first_name', 'email'].forEach((id) => {
        const el = document.getElementById(id);
        // Simulate React 16+ _valueTracker behavior
        el._valueTracker = { getValue: () => '', setValue: () => {} };
        el.addEventListener('input', (e) => {
          state[id] = e.target.value;
          state.inputEvents++;
          render();
        });
        el.addEventListener('change', (e) => {
          state[id] = e.target.value;
          state.changeEvents++;
          render();
        });
        el.addEventListener('blur', () => {
          state.blurEvents++;
          render();
        });
      });
      window.__resetEventCounts = () => {
        state.inputEvents = 0;
        state.changeEvents = 0;
        state.blurEvents = 0;
        render();
      };
    })();
  </script>
</body>
</html>`);
        return;
      }

      if (urlPath === '/shadow-dom') {
        res.end(`<!doctype html>
<html>
<head><title>Shadow DOM Form</title></head>
<body>
  <h1>Application (Shadow DOM)</h1>
  <div id="shadow-host"></div>
  <script>
    const host = document.getElementById('shadow-host');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = \`
      <form>
        <label for="sd-fname">First Name</label>
        <input id="sd-fname" name="first_name" placeholder="First Name" type="text" />
        <label for="sd-email">Email</label>
        <input id="sd-email" name="email" placeholder="Email Address" type="email" />
      </form>
    \`;
  </script>
</body>
</html>`);
        return;
      }

      if (urlPath === '/iframe-form') {
        res.end(`<!doctype html>
<html>
<head><title>Iframe Host Form</title></head>
<body>
  <h1>Job Portal Wrapper</h1>
  <iframe id="job-frame" src="/iframe-inner" width="600" height="300"></iframe>
</body>
</html>`);
        return;
      }

      if (urlPath === '/iframe-inner') {
        res.end(`<!doctype html>
<html>
<head><title>Embedded Iframe Form</title></head>
<body>
  <form id="inner-form">
    <label for="if-fname">First Name</label>
    <input id="if-fname" name="first_name" placeholder="First Name" type="text" />
    <label for="if-email">Email</label>
    <input id="if-email" name="email" placeholder="Email Address" type="email" />
  </form>
</body>
</html>`);
        return;
      }

      if (urlPath.startsWith('/spa')) {
        res.end(`<!doctype html>
<html>
<head><title>SPA Multi-Step Form</title></head>
<body>
  <div id="spa-root">
    <label for="spa-fname">First Name</label>
    <input id="spa-fname" name="first_name" placeholder="First Name" type="text" />
    <label for="spa-email">Email</label>
    <input id="spa-email" name="email" placeholder="Email" type="email" />
    <button id="next-step" type="button">Next Step</button>
  </div>
  <script>
    document.getElementById('next-step').addEventListener('click', () => {
      history.pushState({ step: 2 }, '', '/spa/step-2');
      document.getElementById('spa-root').innerHTML = \`
        <label for="spa-linkedin">LinkedIn URL</label>
        <input id="spa-linkedin" name="linkedin" placeholder="LinkedIn Profile" type="url" />
        <label for="spa-github">GitHub URL</label>
        <input id="spa-github" name="github" placeholder="GitHub Profile" type="url" />
      \`;
    });
  </script>
</body>
</html>`);
        return;
      }

      res.end('<html><body>OK</body></html>');
    });

    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({ server: srv, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

async function getExtensionId(ctx: BrowserContext): Promise<string> {
  let [sw] = ctx.serviceWorkers();
  if (!sw) {
    sw = await ctx.waitForEvent('serviceworker', { timeout: 15_000 });
  }
  const url = new URL(sw.url());
  return url.hostname;
}

async function seedProfileInExtension(extPage: Page): Promise<void> {
  await extPage.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('JobMateDB', 2);
      req.onupgradeneeded = () => {
        const d = req.result;
        const stores = [
          'profiles',
          'education',
          'experience',
          'skills',
          'resumes',
          'projects',
          'answers',
          'applications',
          'saved_jobs',
        ];
        for (const s of stores) {
          if (!d.objectStoreNames.contains(s)) {
            d.createObjectStore(s, { keyPath: 'id' });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('profiles', 'readwrite');
      tx.objectStore('profiles').put({
        id: 'default-profile',
        personal: {
          firstName: 'Ada',
          lastName: 'Lovelace',
          fullName: 'Ada Lovelace',
          email: 'ada@analytical.io',
          phone: '+1-555-0199',
        },
        address: {
          addressLine1: '10 Downing St',
          city: 'London',
          state: 'London',
          country: 'United Kingdom',
          postalCode: 'SW1A 2AA',
        },
        links: {
          linkedInUrl: 'https://linkedin.com/in/ada-lovelace',
          githubUrl: 'https://github.com/ada-lovelace',
          portfolioUrl: 'https://ada.dev',
          otherUrl: '',
        },
        preferences: {
          workAuthorization: 'Yes',
          requiresSponsorship: 'No',
          noticePeriod: '2 weeks',
        },
        updatedAt: new Date().toISOString(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  });
}

test.describe('Playwright E2E — Autofill against Local Mock Forms', () => {
  test.beforeAll(async () => {
    const started = await createMockServer();
    server = started.server;
    baseUrl = started.baseUrl;
    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'happlied-pw-'));

    context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      args: [
        `--disable-extensions-except=${EXT_PATH}`,
        `--load-extension=${EXT_PATH}`,
        '--headless=new',
      ],
    });

    const extId = await getExtensionId(context);
    const extPage = await context.newPage();
    await extPage.goto(`chrome-extension://${extId}/sidepanel.html`);
    await seedProfileInExtension(extPage);
    await extPage.close();
  });

  test.afterAll(async () => {
    await context?.close();
    server?.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  });

  test('autofills React-style controlled inputs and dispatches input/change/blur events', async () => {
    const page = await context.newPage();
    await page.goto(`${baseUrl}/react-form`);
    await page.waitForSelector('#happlied-shadow-host', { state: 'attached', timeout: 5000 });
    await page.bringToFront();
    await page.waitForTimeout(300);
    await page.locator('#first_name').click();

    // Trigger Alt+A autofill shortcut
    await page.keyboard.press('Alt+a');
    await expect(async () => {
      const stateText = await page.locator('#react-state').textContent();
      const state = JSON.parse(stateText || '{}');
      expect(state.first_name).toBe('Ada');
      expect(state.email).toBe('ada@analytical.io');
      expect(state.inputEvents).toBeGreaterThanOrEqual(2);
      expect(state.changeEvents).toBeGreaterThanOrEqual(2);
      expect(state.blurEvents).toBeGreaterThanOrEqual(2);
    }).toPass({ timeout: 5000 });
    await page.close();
  });

  test('autofills dynamically added fields after SPA pushState navigation', async () => {
    const page = await context.newPage();
    await page.goto(`${baseUrl}/spa`);
    await page.waitForTimeout(400);

    await page.keyboard.press('Alt+a');
    await page.waitForTimeout(600);
    expect(await page.locator('#spa-fname').inputValue()).toBe('Ada');

    // Navigate SPA to step 2
    await page.click('#next-step');
    await page.waitForSelector('#spa-linkedin');
    await page.waitForTimeout(400);

    await page.keyboard.press('Alt+a');
    await page.waitForTimeout(700);
    expect(await page.locator('#spa-linkedin').inputValue()).toBe('https://linkedin.com/in/ada-lovelace');
    expect(await page.locator('#spa-github').inputValue()).toBe('https://github.com/ada-lovelace');
    await page.close();
  });

  // Reproduces AUDIT_FINAL F-05 (High): autofillEngine rejects Shadow DOM elements via !document.body.contains(el)
  test('[F-05] autofills inputs inside open Shadow DOM', async () => {
    const page = await context.newPage();
    await page.goto(`${baseUrl}/shadow-dom`);
    await page.waitForTimeout(500);

    await page.keyboard.press('Alt+a');
    await page.waitForTimeout(800);

    const values = await page.evaluate(() => {
      const host = document.getElementById('shadow-host');
      const sr = host?.shadowRoot;
      return {
        firstName: (sr?.querySelector('#sd-fname') as HTMLInputElement | null)?.value || '',
        email: (sr?.querySelector('#sd-email') as HTMLInputElement | null)?.value || '',
      };
    });

    expect(values.firstName).toBe('Ada');
    expect(values.email).toBe('ada@analytical.io');
    await page.close();
  });

  // Reproduces AUDIT_FINAL F-04 (High): iframe forms are skipped because SCAN_FORM/FILL_FIELDS lack frameId & allFrames
  test('[F-04] discovers and autofills form inside embedded iframe via extension SCAN_FORM/FILL_FIELDS', async () => {
    const extId = await getExtensionId(context);
    const formPage = await context.newPage();
    await formPage.goto(`${baseUrl}/iframe-form`);
    await formPage.waitForTimeout(600);

    const extPage = await context.newPage();
    await extPage.goto(`chrome-extension://${extId}/sidepanel.html`);

    const scanRes = await extPage.evaluate(async (targetUrl) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((t) => t.url === targetUrl);
      if (!tab?.id) return { error: 'tab not found' };
      return new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'SCAN_FORM', tabId: tab.id }, resolve);
      });
    }, `${baseUrl}/iframe-form`);

    expect((scanRes as { fields?: unknown[] })?.fields?.length || 0).toBeGreaterThanOrEqual(2);

    await extPage.evaluate(async (targetUrl) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((t) => t.url === targetUrl);
      if (!tab?.id) return;
      await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: 'FILL_FIELDS', tabId: tab.id }, resolve);
      });
    }, `${baseUrl}/iframe-form`);

    const frame = formPage.frameLocator('#job-frame');
    expect(await frame.locator('#if-fname').inputValue()).toBe('Ada');
    expect(await frame.locator('#if-email').inputValue()).toBe('ada@analytical.io');

    await extPage.close();
    await formPage.close();
  });

  // Reproduces AUDIT_FINAL F-06 (High): re-injecting content.js registers duplicate keydown/onMessage listeners
  test('[F-06] does not execute Alt+A autofill twice after content.js is re-injected', async () => {
    const extId = await getExtensionId(context);
    const page = await context.newPage();
    await page.goto(`${baseUrl}/react-form`);
    await page.waitForTimeout(400);

    const extPage = await context.newPage();
    await extPage.goto(`chrome-extension://${extId}/sidepanel.html`);

    // Simulate background re-injecting content.js into the same tab
    await extPage.evaluate(async (targetUrl) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((t) => t.url === targetUrl);
      if (!tab?.id) throw new Error('Target tab not found');
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
    }, `${baseUrl}/react-form`);

    // Count GET_USER_PROFILE messages in the service worker on a single Alt+A press
    const [sw] = context.serviceWorkers();
    await sw.evaluate(() => {
      (globalThis as unknown as { __profileReqCount: number }).__profileReqCount = 0;
      chrome.runtime.onMessage.addListener((msg) => {
        if (msg?.type === 'GET_USER_PROFILE') {
          (globalThis as unknown as { __profileReqCount: number }).__profileReqCount++;
        }
      });
    });

    await page.bringToFront();
    await page.keyboard.press('Alt+a');
    await page.waitForTimeout(800);

    const profileReqCount = await sw.evaluate(
      () => (globalThis as unknown as { __profileReqCount: number }).__profileReqCount
    );
    // A single Alt+A press should trigger only 1 GET_USER_PROFILE request, not 2 from duplicate listeners
    expect(profileReqCount).toBe(1);

    await extPage.close();
    await page.close();
  });
});
