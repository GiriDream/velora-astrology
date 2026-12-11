const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * Session handling (security):
 *  - The short-lived ACCESS token lives only in this module's memory (never localStorage/sessionStorage),
 *    so an XSS payload cannot read it from storage and it disappears when the tab closes.
 *  - The REFRESH token is an HttpOnly cookie set by the server; JavaScript can never read it.
 *  - localStorage only holds a harmless boolean hint ("this browser had a session") so we know whether
 *    to try restoring the session on page load.
 */
const SESSION_HINT_KEY = 'velora_session_hint';
const CSRF_HEADERS = { 'X-Requested-With': 'velora-web' };
const AUTH_CREDENTIAL_PATH_RE = /^\/auth\/(login|register|refresh|logout|password\/)/;

let accessToken = null;
let currentUser = null;
let currentChannels = null;
const inflightGets = new Map();
const sessionListeners = new Set();

// One-time cleanup of tokens that older versions stored in localStorage.
try {
  ['jyotish_access_token', 'jyotish_refresh_token', 'jyotish_user'].forEach((k) => localStorage.removeItem(k));
} catch {
  /* storage unavailable */
}

/**
 * Subscribe to forced session termination events (401/403 after refresh failure or account block).
 * Returns an unsubscribe callback.
 */
export function onSessionExpired(listener) {
  sessionListeners.add(listener);
  return () => { sessionListeners.delete(listener); };
}

function emitSessionExpired(detail) {
  sessionListeners.forEach((listener) => {
    try {
      listener(detail);
    } catch {
      /* ignore listener errors */
    }
  });
}

export function getStoredSession() {
  return { accessToken, user: currentUser, otpChannels: currentChannels };
}

export function setStoredSession({ accessToken: token, user, otpChannels }) {
  if (token) accessToken = token;
  if (user) currentUser = user;
  if (otpChannels) currentChannels = otpChannels;
  try {
    localStorage.setItem(SESSION_HINT_KEY, '1');
  } catch {
    /* storage unavailable */
  }
}

export function clearStoredSession() {
  accessToken = null;
  currentUser = null;
  currentChannels = null;
  inflightGets.clear();
  try {
    localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function hasSessionHint() {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

let refreshPromise = null;

async function refreshAccessToken() {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...CSRF_HEADERS },
    })
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) {
          const data = await res.json().catch(() => ({}));
          const hadInMemorySession = Boolean(accessToken || currentUser);
          const blocked = res.status === 403 || data.code === 'ACCOUNT_BLOCKED';
          clearStoredSession();
          if (hadInMemorySession || blocked) {
            emitSessionExpired({
              code: blocked ? 'ACCOUNT_BLOCKED' : (data.code || 'SESSION_EXPIRED'),
              message: blocked
                ? (data.error || 'Your account has been suspended by an administrator.')
                : (data.error || 'Your session has expired or was revoked. Please sign in again.'),
            });
          }
          return null;
        }
        if (!res.ok) return null; // temporary server problem: keep the hint, try again later
        const data = await res.json();
        setStoredSession(data);
        return data.accessToken;
      })
      .catch(() => null) // network error: keep the hint
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/** Try to restore a session from the HttpOnly refresh cookie. Resolves to the user or null. */
export async function restoreSession() {
  if (!hasSessionHint()) return null;
  const token = await refreshAccessToken();
  return token ? currentUser : null;
}

async function fetchWithSession(path, buildRequest) {
  const isAuthCredentialPath = AUTH_CREDENTIAL_PATH_RE.test(path);
  let res = await fetch(`${API_BASE}${path}`, buildRequest(accessToken));

  // Expired access token -> silently refresh once (skip credential/login/reset routes).
  if (res.status === 401 && !isAuthCredentialPath) {
    const newAccess = await refreshAccessToken();
    if (newAccess) {
      res = await fetch(`${API_BASE}${path}`, buildRequest(newAccess));
    }
  }

  if (!isAuthCredentialPath && (res.status === 401 || res.status === 403)) {
    const peek = await res.clone().json().catch(() => ({}));
    const blocked = res.status === 403 && peek.code === 'ACCOUNT_BLOCKED';
    if (blocked || (res.status === 401 && Boolean(accessToken || currentUser))) {
      clearStoredSession();
      emitSessionExpired({
        code: blocked ? 'ACCOUNT_BLOCKED' : (peek.code || 'SESSION_EXPIRED'),
        message: blocked
          ? (peek.error || 'Your account has been suspended by an administrator.')
          : (peek.error || 'Your session has expired or was revoked. Please sign in again.'),
      });
    }
  }

  return res;
}

export async function apiFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const isDeduplicableGet = method === 'GET' && !options.signal && !options.headers;
  const dedupeKey = isDeduplicableGet ? `${accessToken || 'anon'}:${path}` : null;

  if (dedupeKey && inflightGets.has(dedupeKey)) {
    return inflightGets.get(dedupeKey);
  }

  const execute = async () => {
    const res = await fetchWithSession(path, (token) => ({
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...CSRF_HEADERS,
        ...(options.headers || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    }));

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const firstDetail = data.details ? Object.values(data.details).flat()[0] : null;
      const err = new Error(firstDetail || data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.details = data.details;
      err.code = data.code;
      err.retryAfter = data.retryAfter;
      throw err;
    }
    return data;
  };

  if (!dedupeKey) return execute();
  const p = execute().finally(() => { inflightGets.delete(dedupeKey); });
  inflightGets.set(dedupeKey, p);
  return p;
}

/** Downloads a binary file (for example a PDF report) with the same auth/refresh handling as apiFetch. */
export async function apiDownload(path, filename) {
  const res = await fetchWithSession(path, (token) => ({
    credentials: 'include',
    headers: { ...CSRF_HEADERS, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  }));

  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const data = await res.json();
      if (data.error) message = data.error;
    } catch { /* not JSON */ }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
