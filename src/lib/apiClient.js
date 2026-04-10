/**
 * Pmsalad API — auth + tenant headers for subdomain dev (lvh.me) and localhost.
 */
import { clearBrandingLocal, persistBrandingFromAuthUser } from './branding.js';
import { queryClient } from './queryClient.js';
import { BOOTSTRAP_QUERY_KEY } from './queryConstants.js';

const RAW = import.meta.env.VITE_API_BASE_URL || '';
export const API_ORIGIN = String(RAW).replace(/\/$/, '');

/** Base for `/api/*` — use proxy in dev when VITE_API_BASE_URL is empty */
export const API = API_ORIGIN ? `${API_ORIGIN}/api` : '/api';

export function getAccessToken() {
  return typeof localStorage !== 'undefined' ? localStorage.getItem('dos_access_token') : null;
}

export function getRefreshToken() {
  return typeof localStorage !== 'undefined' ? localStorage.getItem('dos_refresh_token') : null;
}

/** Subdomain slug from host (e.g. acme.lvh.me → acme) or localStorage after workspace create */
export function getTenantSlug() {
  if (typeof window === 'undefined') return '';
  const host = window.location.hostname;
  const parts = host.split('.');
  if (parts.length >= 3 && host.endsWith('.lvh.me')) {
    return parts[0].toLowerCase();
  }
  return (localStorage.getItem('tenant_slug') || '').trim().toLowerCase();
}

export function setTenantSlug(slug) {
  if (slug) localStorage.setItem('tenant_slug', String(slug).toLowerCase());
  else localStorage.removeItem('tenant_slug');
}

/** Tenant slug from subdomain, localStorage tenant_slug, or stored user (localhost dev). */
export function getEffectiveTenantSlug() {
  const fromHost = getTenantSlug();
  if (fromHost) return fromHost;
  try {
    const raw = localStorage.getItem('dos_user');
    if (!raw) return '';
    const u = JSON.parse(raw);
    return (u?.companySlug || '').trim().toLowerCase();
  } catch {
    return '';
  }
}

export function authHeaders(extra = {}) {
  const h = { 'Content-Type': 'application/json', ...extra };
  const t = getAccessToken();
  if (t) h.Authorization = `Bearer ${t}`;
  const slug = getEffectiveTenantSlug();
  if (slug) h['X-Tenant-Slug'] = slug;
  return h;
}

/** Dispatched after `dos_user` is written so AppContext can sync `currentUserId` (SPA login / refresh). */
export const AUTH_USER_UPDATED_EVENT = 'dos-auth-user-updated';

export function notifyAuthUserUpdated() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(AUTH_USER_UPDATED_EVENT));
}

/** Clear auth + tenant hints (same as manual log out). */
export function clearSession() {
  try {
    localStorage.removeItem('dos_access_token');
    localStorage.removeItem('dos_refresh_token');
    localStorage.removeItem('dos_user');
    localStorage.removeItem('tenant_slug');
    // Clear all persisted page state so stale data from a previous company/workspace
    // never bleeds into the next session (escalation results, OKR scores, etc.)
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('dos:')) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
  clearBrandingLocal();
}

function requestUrl(input) {
  if (typeof input === 'string') return input;
  if (typeof Request !== 'undefined' && input instanceof Request) return input.url;
  return '';
}

function mutatingMethodTriggersBootstrapRefresh(method) {
  const m = String(method || 'GET').toUpperCase();
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(m);
}

/** After successful writes to tenant API, refetch GET /api/data for open screens. */
function invalidateWorkspaceBootstrapIfNeeded(url, method) {
  if (!mutatingMethodTriggersBootstrapRefresh(method)) return;
  const u = requestUrl(url);
  if (u.includes('/api/health')) return;
  if (u.includes('/api/') || u.includes('/onboarding/')) {
    queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }
}

function skipAuthRefreshForUrl(url) {
  return (
    url.includes('/auth/refresh')
    || url.includes('/auth/login')
    || url.includes('/auth/register')
    || url.includes('/auth/accept-invite')
    || url.includes('/auth/change-password')
  );
}

/** Full-page redirect so RequireAuth and queries reset after session loss. */
export function redirectToLoginAfterSessionExpired() {
  if (typeof window === 'undefined') return;
  const path = window.location.pathname || '';
  if (path === '/login' || path === '/signup' || path.startsWith('/accept-invite')) return;
  window.location.replace(`${window.location.origin}/login`);
}

let refreshInFlight = null;

/**
 * Authenticated fetch: on 401, tries one refresh-token rotation, then retries.
 * If still unauthorized or refresh fails, clears session and redirects to /login.
 */
export async function authFetch(input, init = {}) {
  const url = requestUrl(input);

  const doRequest = () =>
    fetch(input, {
      ...init,
      headers: {
        ...authHeaders(),
        ...init.headers,
      },
    });

  let res = await doRequest();

  if (res.status !== 401 || skipAuthRefreshForUrl(url)) {
    return res;
  }

  const rt = getRefreshToken();
  if (!rt) {
    clearSession();
    redirectToLoginAfterSessionExpired();
    throw new Error('SESSION_EXPIRED');
  }

  try {
    if (!refreshInFlight) {
      refreshInFlight = refreshSession().finally(() => {
        refreshInFlight = null;
      });
    }
    await refreshInFlight;
  } catch {
    clearSession();
    redirectToLoginAfterSessionExpired();
    throw new Error('SESSION_EXPIRED');
  }

  res = await doRequest();
  if (res.status === 401) {
    clearSession();
    redirectToLoginAfterSessionExpired();
    throw new Error('SESSION_EXPIRED');
  }
  return res;
}

/**
 * JSON helper on top of authFetch (401 → refresh → retry → logout).
 */
export async function fetchAuthJSON(url, opts = {}) {
  const res = await authFetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...opts.headers,
    },
  });
  if (res.status === 401) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Session expired');
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Request failed');
  }
  const text = await res.text();
  let parsed = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = {};
  }
  invalidateWorkspaceBootstrapIfNeeded(url, opts.method);
  return parsed;
}

export function authUrl(path) {
  const p = path.startsWith('/') ? path : `/${path}`;
  if (API_ORIGIN) return `${API_ORIGIN}${p}`;
  return p;
}

export async function refreshSession() {
  const rt = getRefreshToken();
  if (!rt) throw new Error('No refresh token');
  const res = await fetch(authUrl('/auth/refresh'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: rt }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || 'Refresh failed');
  const { data } = json;
  if (data?.accessToken) localStorage.setItem('dos_access_token', data.accessToken);
  if (data?.refreshToken) localStorage.setItem('dos_refresh_token', data.refreshToken);
  if (data?.user) {
    localStorage.setItem('dos_user', JSON.stringify(data.user));
    persistBrandingFromAuthUser(data.user);
    notifyAuthUserUpdated();
  }
  return data;
}
