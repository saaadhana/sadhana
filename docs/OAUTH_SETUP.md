# Google OAuth 2.0 & APIs Setup Guide

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a free project (e.g. `sadhana-companion`).
2. Enable these two APIs under **APIs & Services → Library**:
   - **Google Drive API**
   - **Google Sheets API**
3. Configure **OAuth consent screen**:
   - User Type: **External**
   - App name: `SADHANA`
   - Scopes: `openid`, `profile`, `email`, and `https://www.googleapis.com/auth/drive.file`
   - While in Testing mode, add your test devotees' Gmail addresses under **Test users** (or submit for verification for public use).
4. Create Credentials → **OAuth client ID** → **Web application**:
   - **Authorized JavaScript origins**:
     - `http://localhost:5500` (or your local dev port)
     - `https://<your-github-username>.github.io`
   - Copy the **Client ID** (never copy or expose any Client Secret).
5. Paste the Client ID into `js/config.js` as `GOOGLE_CLIENT_ID`.
