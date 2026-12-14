# GitHub Pages Deployment Guide

1. Create a GitHub repository (e.g. `sadhana`).
2. Copy the contents of `sadhana/` into your repository root.
3. Verify `js/config.js` contains only your **public** `GOOGLE_CLIENT_ID` and `WISDOM_GAS_URL` (no secrets).
4. Push to `main`.
5. In GitHub: **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: `main` / `/ (root)`
6. Add `https://<username>.github.io` to **Authorized JavaScript origins** in Google Cloud Console.
