import { useState, useLayoutEffect, useCallback, useRef } from 'react';

const PREFIX = 'carrot:v1';
const DEMO_IDS = new Set(['sess_aurora', 'sess_dpia', 'sess_redis']);

function bundleKey(tenantSlug, userId) {
  return `${PREFIX}:bundle:${tenantSlug}:${userId}`;
}

function readBundle(storageKey, tenantSlug, userId) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const p = JSON.parse(raw);
      if (p && typeof p === 'object' && Array.isArray(p.sessions)) {
        return {
          sessions: p.sessions,
          activeSessionId: p.activeSessionId ?? null,
        };
      }
    }
    const legacySessionKeys = [
      `dos:aurora_sessions_${tenantSlug}_${userId}`,
      `dos:aurora_sessions_${userId}`,
    ];
    for (const lk of legacySessionKeys) {
      const old = localStorage.getItem(lk);
      if (old) {
        const sessions = JSON.parse(old);
        let activeSessionId = null;
        try {
          const a = localStorage.getItem('dos:chat_session');
          if (a) activeSessionId = JSON.parse(a);
        } catch {
          /* ignore */
        }
        return {
          sessions: Array.isArray(sessions) ? sessions : [],
          activeSessionId,
        };
      }
    }
  } catch {
    /* ignore */
  }
  return { sessions: [], activeSessionId: null };
}

function writeBundle(storageKey, bundle) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(bundle));
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * Persists Carrot sessions per tenant + user under `carrot:v1:*` (not `dos:*`), so
 * {@link clearSession} does not remove chat history on logout.
 *
 * Writes happen inside state updaters / hydration so we never flush an initial empty
 * `{ sessions: [] }` via a passive effect and wipe storage (that caused “new session after login”).
 */
export function useCarrotSessionStorage(tenantSlug, userId, workspaceReady) {
  const tenant = tenantSlug || 'default';
  const storageKey = userId ? bundleKey(tenant, userId) : null;
  const storageKeyRef = useRef(storageKey);
  storageKeyRef.current = storageKey;

  const [bundle, setBundle] = useState({ sessions: [], activeSessionId: null });

  useLayoutEffect(() => {
    if (!userId) {
      setBundle({ sessions: [], activeSessionId: null });
      return;
    }

    const k = bundleKey(tenant, userId);
    let { sessions, activeSessionId } = readBundle(k, tenant, userId);
    sessions = (sessions || []).filter((s) => !DEMO_IDS.has(s.id));

    if (workspaceReady) {
      if (sessions.length === 0) {
        const id = `sess_${Date.now()}`;
        sessions = [
          {
            id,
            user_id: userId,
            title: 'New session',
            lastActive: Date.now(),
            messages: [],
          },
        ];
        activeSessionId = id;
      } else if (!activeSessionId || !sessions.some((s) => s.id === activeSessionId)) {
        activeSessionId = sessions[0]?.id ?? null;
      }
    }

    const next = { sessions, activeSessionId };
    writeBundle(k, next);
    setBundle(next);
  }, [tenant, userId, workspaceReady]);

  const setSessions = useCallback((action) => {
    setBundle((b) => {
      const next = {
        ...b,
        sessions: typeof action === 'function' ? action(b.sessions) : action,
      };
      const k = storageKeyRef.current;
      if (k) writeBundle(k, next);
      return next;
    });
  }, []);

  const setActiveSessionId = useCallback((action) => {
    setBundle((b) => {
      const next = {
        ...b,
        activeSessionId: typeof action === 'function' ? action(b.activeSessionId) : action,
      };
      const k = storageKeyRef.current;
      if (k) writeBundle(k, next);
      return next;
    });
  }, []);

  return {
    sessions: bundle.sessions,
    activeSessionId: bundle.activeSessionId,
    setSessions,
    setActiveSessionId,
  };
}
