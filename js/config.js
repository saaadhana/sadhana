/**
 * SADHANA Active Configuration
 * Update GOOGLE_CLIENT_ID and WISDOM_GAS_URL before deploying to GitHub Pages.
 */
export const CONFIG = {
  APP_NAME: 'SADHANA',
  APP_VERSION: '1.0.0',
  TIMEZONE: 'Asia/Kolkata',
  GOOGLE_CLIENT_ID: '366975278363-9seuk9jf8nfohdqumoo24noddu3jk2v3.apps.googleusercontent.com',
  GOOGLE_SCOPES: [
    'openid',
    'profile',
    'email',
    'https://www.googleapis.com/auth/drive.file',
  ].join(' '),
  PERSONAL_SHEET_TITLE: 'SADHANA - My Devotional Journal',
  WISDOM_GAS_URL: 'https://script.google.com/macros/s/AKfycbyHM9KPvgGi_7wnxvgvcIHeaQ0Ai8mjWql-dquw19wXywVRI00EdXYH04PhrhWQTMmAhQ/exec',
  ADMIN_EMAILS: ['lokanka503@gmail.com'],
  PRABHUPADA_PORTRAIT_URL: 'assets/srila-prabhupada-placeholder.svg',
};
