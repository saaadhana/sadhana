# SADHANA — A Personal Companion for Krishna Consciousness

**SADHANA** is a private, responsive, ₹0-recurring-cost devotional companion web application built with HTML, CSS, JavaScript, Google Identity Services (OAuth 2.0), Google Sheets API v4, and Google Apps Script.

---

## Core Principles

1. **Strict Personal Data Ownership:** Every devotee's devotional journal (`SADHANA - My Devotional Journal`) is created and stored in **their own Google Drive** under **their own Google account**. No central database stores personal sadhana records.
2. **Least-Privilege Authorization:** Uses `https://www.googleapis.com/auth/drive.file` so SADHANA can access *only* the spreadsheet it creates for that devotee—never any other files in their Drive.
3. **IST (`Asia/Kolkata`) Consistency:** All daily entries, streaks, and Daily Wisdom quotations use `Asia/Kolkata` calendar dates so all devotees see the same verified quotation on the same day.
4. **Authentic Daily Wisdom:** Only `VERIFIED` direct quotations of His Divine Grace A.C. Bhaktivedanta Swami Prabhupada with confirmed primary sources enter the automatic daily rotation.

---

## Project Structure

```
sadhana/
├── index.html                  # App shell (Auth, Onboarding, Responsive Sidebar & Mobile Nav)
├── css/
│   ├── tokens.css              # Brand palette (#176B63, #F7F3EA, #83A58A, #C58B35, #DED0B8, #713747)
│   ├── layout.css              # Responsive desktop sidebar & mobile bottom navigation
│   ├── components.css          # Cards, buttons, badges, forms, progress bars, toasts
│   └── screens.css             # Screen-specific layouts
├── js/
│   ├── config.example.js       # Template configuration (copy to js/config.js)
│   ├── config.js               # Active public configuration (OAuth Client ID, GAS URL)
│   ├── timezone.js             # Asia/Kolkata (IST) date & greeting utilities
│   ├── auth.js                 # Google Identity Services OAuth 2.0 & session management
│   ├── drive-sheets.js         # Personal Google Drive & Sheets API v4 integration
│   ├── sadhana-store.js        # Validation, scoring, duplicate-safe upsert, demo store
│   ├── wisdom.js               # Verified Srila Prabhupada quote library & IST date selection
│   ├── companion.js            # Rule-based encouraging devotional companion
│   ├── analytics.js            # Streak, weekly, and monthly analytics
│   ├── charts.js               # Zero-dependency responsive SVG charts
│   ├── export.js               # CSV & JSON data export
│   ├── admin.js                # Quote administration validation & GAS sync
│   ├── ui.js                   # Screen renderers with HTML escaping
│   └── app.js                  # Application controller & router
├── gas/
│   ├── Code.gs                 # Google Apps Script backend for shared Master Quote Library
│   └── appsscript.json         # Apps Script manifest (Asia/Kolkata)
├── assets/
│   └── srila-prabhupada-placeholder.svg
├── tests/
│   └── sadhana.test.mjs        # Automated unit & integration tests (Node.js)
├── docs/                       # Architecture, OAuth, GAS, GitHub Pages, Security, Testing & Maintenance guides
└── CHANGELOG.md
```

---

## Quick Start

1. **Preview Locally:** Serve the `sadhana/` folder with any static server (e.g. `npx serve .` or VS Code Live Server) and click **Preview in Local Demo Mode (Offline)**.
2. **Enable Google Sign-In & Personal Google Sheets:** Follow [docs/OAUTH_SETUP.md](docs/OAUTH_SETUP.md) and update `js/config.js`.
3. **Optional Shared Daily Wisdom Admin Backend:** Follow [docs/GAS_SETUP.md](docs/GAS_SETUP.md).
4. **Deploy to GitHub Pages:** Follow [docs/GITHUB_PAGES_SETUP.md](docs/GITHUB_PAGES_SETUP.md).
5. **Run Automated Tests:** `node --test tests/sadhana.test.mjs` (see [docs/TESTING.md](docs/TESTING.md)).
