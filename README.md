# happlied

**A privacy-first, local-first AI job application assistant and career copilot for Chrome (Manifest V3).**

[![Tests](https://img.shields.io/badge/tests-143%20passed-brightgreen)](#run-locally)
[![Manifest](https://img.shields.io/badge/Chrome-Manifest%20V3-blue)](#install-from-chrome-web-store)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

<!-- Demo GIF Placeholder -->
> **Demo GIF:** `![happlied demo](./docs/assets/demo.gif)` *(Add a 15–30s screen recording of 1-click autofill + Side Panel AI drafting)*

---

## Screenshots

| Extension Popup & Quick Save | Side Panel Scan & AI Draft | Full-Page Profile & Saved Jobs |
| :---: | :---: | :---: |
| `![Popup](./docs/assets/screenshot-popup.png)` | `![Side Panel](./docs/assets/screenshot-sidepanel.png)` | `![Dashboard](./docs/assets/screenshot-dashboard.png)` |

*(Recommended Chrome Web Store screenshot size: `1280x800`)*

---

## The Problem It Solves

Job seekers waste hours re-typing identical personal, education, work experience, and project details across incompatible ATS portals (Workday, Greenhouse, Lever, Ashby, Zoho Recruit, Oracle Cloud HCM, LinkedIn Easy Apply, and Google Forms). Worse, existing autofill tools either misclassify fields (like putting 10th-grade marks into college CGPA) or send your private resume data to third-party servers.

**happlied** solves this by combining **deterministic DOM/ATS adapters**, **client-side PDF resume parsing**, and **5-stage Contextual RAG**—keeping 100% of your profile, resumes, and application history inside your browser's local IndexedDB sandbox.

---

## Key Features

* **1-Click & Shortcut Autofill (`Alt + A`):** Shadow DOM floating pill and keyboard shortcut for instant form filling across multi-page wizards without breaking host page styles.
* **9 Platform-Aware Adapters:** Specialized adapters for **Google Forms**, **Workday**, **Greenhouse**, **Lever**, **Ashby**, **Zoho Recruit**, **Oracle Cloud HCM**, **LinkedIn Easy Apply**, plus a **Generic Web Form** fallback.
* **85+ Canonical Fields with Negative Guards:** Accurately distinguishes `10th`/`12th` marks from college `CGPA`, `PREFIX` (`Mr.`/`Ms.`) from `JOB_TITLE`, `RESUME_URL` from file uploads, `Project 1` vs. `Project 2` URLs/tech stacks, and exact country/state ISO 3166-2 subdivisions.
* **5-Stage Client-Side Contextual RAG (`AIService`):**
  1. Deterministic profile, screener, compliance, technical MCQ, and multi-select skill checkbox resolution.
  2. Answer Bank token-similarity retrieval (`Jaccard + Overlap`).
  3. Grounded prompt generation with optional BYOK **Groq (`llama-3.3-70b-versatile`)** or **Google Gemini (`gemini-1.5-flash`)**.
  4. On-device **Chrome Built-in AI (Gemini Nano)** fallback.
  5. Offline **STAR-framework local synthesizer** grounded in your actual projects and experience.
* **Zero-Cloud PDF Resume Parser:** Extracts personal info, coding profiles (LeetCode, Codeforces, CodeChef, GFG, HackerRank), tiered education (`10th`, `12th`, `ug`, `pg`), experience, projects (with GitHub/live URLs), and categorized skills directly in the browser.
* **Saved Jobs & Application Pipeline:** Save jobs from any tab or pasted text, deduplicate automatically, track statuses (`Saved` → `Applied` → `Interview` → `Offer`), and export/import sanitized JSON backups.

---

## Tech Stack

* **Frontend:** React 18, TypeScript, Tailwind CSS, Lucide Icons
* **Extension Platform:** Chrome Extensions Manifest V3 (Service Worker, Side Panel API, Action Popup, Options Page, Shadow DOM Content Script)
* **Local Storage:** IndexedDB (`JobMateDB` v2 — 9 object stores) + `chrome.storage.local`
* **Validation & Build:** Zod v4, Vite 6 (`vite.config.ts` + `vite.content.config.ts`)
* **Testing:** Vitest, jsdom, `@testing-library/react`, `fake-indexeddb`

---

## Architecture Overview

```mermaid
flowchart LR
    subgraph Browser["Chrome Browser (100% Client-Side)"]
        POP["Popup / Side Panel / Options"] <-->|chrome.runtime| SW["Service Worker<br/>(messageRouter.ts)"]
        SW <-->|chrome.tabs| CS["Content Script<br/>(Shadow DOM + Alt+A)"]
        CS --> AR["AdapterRegistry<br/>(8 ATS + Generic)"]
        AR --> FM["DOMScanner + FieldMatcher<br/>+ AutofillEngine"]
        POP --> AI["AIService<br/>(5-Stage Contextual RAG)"]
        POP --> RP["ResumeParserService<br/>(Zero-Cloud PDF)"]
        AI --> IDB[("IndexedDB<br/>(JobMateDB)")]
        SW --> IDB
    end
    AI -.->|"Optional BYOK Only"| LLM["Groq / Gemini API"]
```

For full details, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Install from Chrome Web Store

1. Visit the **happlied** listing on the Chrome Web Store *(link to be added upon publication)*.
2. Click **Add to Chrome** → **Add Extension**.
3. Open **Options** to upload your PDF resume or complete onboarding, then press `Alt + A` on any job application form.

---

## Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/amanshukla/happlied.git
cd happlied/extension

# 2. Install dependencies
npm install

# 3. Run unit & integration tests (143 tests)
npm test

# 4. Build production bundle (outputs to extension/dist/)
npm run build
```

**Load in Chrome:**
1. Open `chrome://extensions/` and enable **Developer mode** (top right).
2. Click **Load unpacked** and select the `extension/dist` folder.

---

## Project Structure

```text
ApplyMate/
├── docs/                        # Architecture, Development, Privacy & Changelog docs
├── extension/
│   ├── public/                  # manifest.json & 16/32/48/128/512 PNG/SVG icons
│   ├── scripts/                 # Release verification script (verifyRelease.js)
│   ├── src/
│   │   ├── adapters/            # Google Forms, Workday, Greenhouse, Lever, Ashby, Zoho, Oracle, LinkedIn, Generic
│   │   ├── background/          # MV3 serviceWorker.ts, messageRouter.ts, tabManager.ts
│   │   ├── components/          # Shared UI components & OnboardingWizard
│   │   ├── content/             # content.ts, domScanner.ts, labelExtractor.ts, fieldMatcher.ts, autofillEngine.ts
│   │   ├── data/                # ISO 3166-2 country/state subdivision mappings
│   │   ├── options/             # Full-page Dashboard (15 views)
│   │   ├── popup/               # Extension Popup
│   │   ├── services/            # aiService, resumeParserService, pdfParserService, jobExtractorService, storage/
│   │   ├── sidepanel/           # 5-tab Chrome Side Panel
│   │   ├── types/               # canonicalFields.ts, profile.ts, messaging.ts, savedJob.ts
│   │   └── utils/               # security.ts (XSS/protocol/clipboard/input bounds)
│   └── tests/                   # 16 Vitest suites (143 tests)
├── .env.example                 # Placeholder environment variables
├── CONTRIBUTING.md
└── LICENSE
```

---

## Privacy Note

**happlied** is **100% local-first**:
* **Where data is stored:** All profile fields, education, experience, projects, resumes (PDF blobs), Answer Bank entries, saved jobs, and application records are stored exclusively in your browser's **IndexedDB** (`JobMateDB`). Extension preferences and optional BYOK API keys are stored in **`chrome.storage.local`**.
* **No tracking or backend server:** happlied operates **no** remote database, telemetry, or analytics server.
* **Optional AI:** External network calls occur **only** if you explicitly enable AI and enter your own Groq or Gemini API key in Settings—requests go directly from your browser to that provider.

Read the full policy in [docs/PRIVACY.md](docs/PRIVACY.md).

---

## Roadmap

- [ ] Optional encrypted cloud sync / backend proxy mode for teams
- [ ] Additional ATS adapters (iCIMS, SmartRecruiters, Taleo)
- [ ] Automated Playwright E2E suite against live sandbox forms
- [ ] Custom user-defined field mapping rules in Settings

---

## License

MIT — see [LICENSE](LICENSE).

## Contact

Built by **Aman Shukla** — open an issue or pull request in this repository for feedback, bug reports, or contributions.
