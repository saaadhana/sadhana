# Troubleshooting Guide

- **Error: "Google OAuth Client ID is not configured"**
  - Update `GOOGLE_CLIENT_ID` in `js/config.js` with your Web Client ID from Google Cloud Console.
- **Error: `redirect_uri_mismatch` or `origin_mismatch`**
  - Ensure your exact URL (including `http://localhost:PORT` or `https://username.github.io` without a trailing slash) is listed in **Authorized JavaScript origins** in Google Cloud Console.
- **Error: `401` / "Your Google session expired"**
  - Browser OAuth access tokens expire after ~1 hour. Sign in again or click the reconnect prompt; your data in Google Sheets is safe.
- **Error: "Access blocked: This app's request is invalid" or "not verified"**
  - While your OAuth consent screen is in **Testing** mode, add your Google email under **Test users** in Google Cloud Console.
