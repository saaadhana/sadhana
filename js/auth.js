import { CONFIG } from './config.js';

const SESSION_KEY = 'sadhana_session_v1';
const TOKEN_KEY = 'sadhana_oauth_token_v1';

export class AuthError extends Error {
  constructor(message, code = 'AUTH_ERROR') {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

/**
 * Checks whether a real Google OAuth Client ID has been configured.
 */
export function isGoogleOAuthConfigured() {
  return Boolean(
    CONFIG.GOOGLE_CLIENT_ID &&
    !CONFIG.GOOGLE_CLIENT_ID.startsWith('YOUR_GOOGLE_OAUTH_CLIENT_ID')
  );
}

/**
 * Loads persisted non-sensitive session metadata (profile + linked spreadsheetId).
 */
export function loadSavedSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

/**
 * Stores OAuth access token in localStorage until expiry so new tabs stay signed in.
 */
export function saveAccessToken(accessToken, expiresInSec = 3500) {
  const expiresAt = Date.now() + Math.max(60, expiresInSec - 60) * 1000;
  localStorage.setItem(TOKEN_KEY, JSON.stringify({ accessToken, expiresAt }));
}

export function getValidAccessToken() {
  try {
    const raw = localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed.accessToken || Date.now() >= parsed.expiresAt) {
      localStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      return null;
    }
    return parsed.accessToken;
  } catch {
    return null;
  }
}

/**
 * Fetches verified Google profile using the OAuth Bearer token.
 * Never trusts an unverified email string from localStorage as proof of identity.
 */
export async function fetchGoogleUserProfile(accessToken) {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new AuthError('Unable to verify Google account identity.', 'USERINFO_FAILED');
  }
  const data = await res.json();
  if (!data.sub || !data.email) {
    throw new AuthError('Incomplete Google profile returned.', 'INVALID_PROFILE');
  }
  return {
    sub: data.sub,
    email: data.email,
    name: data.name || data.email.split('@')[0],
    picture: data.picture || '',
  };
}

/**
 * Triggers Google Identity Services OAuth 2.0 Token Flow.
 * @param {Object} options
 * @param {string} [options.prompt] - '' for silent/re-auth or 'consent' / 'select_account'
 * @param {string} [options.loginHint] - Optional email hint for returning user
 * @returns {Promise<{accessToken: string, user: object}>}
 */
export function signInWithGoogle({ prompt = 'select_account', loginHint = '' } = {}) {
  return new Promise((resolve, reject) => {
    if (!isGoogleOAuthConfigured()) {
      reject(
        new AuthError(
          'Google OAuth Client ID is not configured in js/config.js. Add your Client ID or use Local Demo Mode.',
          'NOT_CONFIGURED'
        )
      );
      return;
    }

    if (!window.google?.accounts?.oauth2) {
      reject(
        new AuthError(
          'Google Identity Services script is still loading or blocked. Please check your connection and try again.',
          'GIS_UNAVAILABLE'
        )
      );
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.GOOGLE_CLIENT_ID,
      scope: CONFIG.GOOGLE_SCOPES,
      hint: loginHint || undefined,
      callback: async (tokenResponse) => {
        if (tokenResponse.error) {
          reject(
            new AuthError(
              tokenResponse.error_description || `Google sign-in cancelled (${tokenResponse.error}).`,
              tokenResponse.error
            )
          );
          return;
        }
        const grantedScope = String(tokenResponse.scope || '');
        if (!grantedScope.includes('drive.file')) {
          reject(
            new AuthError(
              'Please check the Google Drive permission box on the consent screen so SADHANA can create your personal Google Sheet.',
              'INSUFFICIENT_SCOPE'
            )
          );
          return;
        }
        try {
          saveAccessToken(tokenResponse.access_token, Number(tokenResponse.expires_in) || 3500);
          const user = await fetchGoogleUserProfile(tokenResponse.access_token);
          resolve({ accessToken: tokenResponse.access_token, user });
        } catch (err) {
          reject(err);
        }
      },
      error_callback: (err) => {
        reject(new AuthError(err?.message || 'Google sign-in popup was closed or blocked.', 'POPUP_ERROR'));
      },
    });

    tokenClient.requestAccessToken({ prompt });
  });
}

/**
 * Creates a safe local demo session for offline evaluation without Google Drive.
 */
export function createDemoSession() {
  const session = {
    isDemo: true,
    user: {
      sub: 'demo-local-devotee',
      email: 'demo@sadhana.local',
      name: 'Narayana Das',
      picture: '',
    },
    spreadsheetId: 'demo-local-sheet',
    onboarded: true,
    createdAt: new Date().toISOString(),
  };
  saveSession(session);
  return session;
}

/**
 * Checks if current authenticated email is in the UI admin allowlist.
 * Note: Server-side GAS enforces real write authorization.
 */
export function isUiAdmin(user) {
  if (!user?.email || !Array.isArray(CONFIG.ADMIN_EMAILS)) return false;
  return CONFIG.ADMIN_EMAILS.map((e) => e.toLowerCase().trim()).includes(user.email.toLowerCase().trim());
}
