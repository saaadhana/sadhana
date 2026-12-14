/**
 * SADHANA Configuration Example
 * Copy this file to `js/config.js` and fill in your public Google OAuth Client ID
 * and optional Google Apps Script Web App URL for the shared Daily Wisdom library.
 *
 * SECURITY NOTE:
 * - Never put OAuth Client Secrets, Service Account JSON, or API private keys here.
 * - OAuth Client ID for Web Applications is public and restricted by Authorized
 *   JavaScript Origins in Google Cloud Console.
 */
export const CONFIG = {
  APP_NAME: 'SADHANA',
  APP_VERSION: '1.0.0',
  TIMEZONE: 'Asia/Kolkata',

  // Public Google Cloud OAuth 2.0 Web Client ID
  GOOGLE_CLIENT_ID: 'YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com',

  // Least-privilege scopes: identity + only files created/opened by SADHANA
  GOOGLE_SCOPES: [
    'openid',
    'profile',
    'email',
    'https://www.googleapis.com/auth/drive.file',
  ].join(' '),

  // Personal spreadsheet title in each devotee's own Google Drive
  PERSONAL_SHEET_TITLE: 'SADHANA - My Devotional Journal',

  // Optional: Deployed Google Apps Script Web App URL for shared Daily Wisdom library
  WISDOM_GAS_URL: '',

  // Optional: Admin email allowlist for showing the Quote Admin tab in UI
  // (Actual write authorization is enforced server-side in Google Apps Script!)
  ADMIN_EMAILS: [],

  // Portrait URL for Srila Prabhupada (Wikimedia Commons / local asset fallback)
  PRABHUPADA_PORTRAIT_URL: 'assets/srila-prabhupada-placeholder.svg',
};
