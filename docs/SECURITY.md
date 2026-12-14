# Security & Privacy Documentation

1. **No Central Database of Personal Records:** Personal sadhana entries are written directly from the user's browser to their own Google Sheet using their own OAuth token.
2. **Least-Privilege Drive Scope:** `drive.file` restricts SADHANA to files created or opened by SADHANA itself.
3. **Ownership Verification:** Before reading or writing a spreadsheet, `verifySpreadsheetOwnership()` checks `owners` and `appProperties.sadhanaOwnerSub` against the authenticated Google `sub`.
4. **No `no-cors` Writes:** All API requests use CORS-enabled JSON `fetch` and check HTTP status codes (`401`, `4xx`, `5xx`).
5. **No Passwords in Sheets / No Secrets in Frontend:** No passwords are ever stored in Google Sheets, and no OAuth client secrets or service account keys exist in frontend code.
6. **XSS Protection:** All dynamic UI rendering escapes user-entered strings via `escapeHtml()`.
7. **Admin Authorization:** Server-side `gas/Code.gs` validates the caller's Google OAuth token via `oauth2/v3/tokeninfo` and checks `ADMIN_EMAILS` in Script Properties before allowing quote writes.
