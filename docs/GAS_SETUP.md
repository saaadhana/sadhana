# Google Apps Script (GAS) Setup — Autonomous Daily Quotation System

1. Create a Google Sheet named `SADHANA - Quotation Pipeline` and copy its Spreadsheet ID from the URL.
2. Open [script.google.com](https://script.google.com/) → **New Project**.
3. Replace `Code.gs` with `gas/Code.gs` and `appsscript.json` with `gas/appsscript.json`.
4. Go to **Project Settings → Script Properties** and add:
   - `QUOTE_SHEET_ID`: `<your Quotation Pipeline Spreadsheet ID>`
   - `ADMIN_EMAILS`: `admin@gmail.com` (comma-separated for multiple admins)
   - `ADMIN_SIGNING_SECRET`: A long random secret string (used for HMAC-SHA256 signed Approve/Reject email links)
   - `RESEARCH_FEED_URLS` *(optional)*: Comma-separated archival JSON feed URLs returning `{ candidates: [...] }`
5. Click **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone** (so devotees can read `getDailyQuote`, and admins can click signed `adminDecision` email links; `ADMIN_SIGNING_SECRET` protects approval links from tampering).
6. In the Apps Script Editor, select `installAutomatedTriggers` and click **Run** once. This installs:
   - `publishDailyQuotation`: Runs daily at `00:00–01:00 Asia/Kolkata` to alternate `Strong` and `Encouraging` approved quotes.
   - `runScheduledResearchJob`: Runs every 6 hours to research, verify, deduplicate, and email only verified candidates to the admin.
7. Paste your Web App URL into `js/config.js` as `WISDOM_GAS_URL`.
