import { useQuery } from '@tanstack/react-query';
import { API, fetchAuthJSON, getAccessToken, getEffectiveTenantSlug } from '../lib/apiClient';
import { useApp } from '../context/AppContext';

/** Prefix for GET /api/data — invalidate with `['bootstrap']` after mutations so UI refetches. */
export const BOOTSTRAP_QUERY_KEY = 'bootstrap';

/**
 * Tenant-scoped bootstrap payload.
 * Passes currentUserId so the backend returns user-scoped projects.
 * Query key includes userId so switching users invalidates the cache.
 */
export function useBootstrapData() {
  const slug = typeof localStorage !== 'undefined' ? getEffectiveTenantSlug() : '';
  const token = typeof localStorage !== 'undefined' ? getAccessToken() : null;
  const { currentUserId } = useApp();
  return useQuery({
    queryKey: [BOOTSTRAP_QUERY_KEY, slug, token?.slice(-8), currentUserId],
    queryFn: () => fetchAuthJSON(`${API}/data${currentUserId ? `?user_id=${currentUserId}` : ''}`),
    staleTime: 30_000,
    enabled: !!token,
  });
}

/** @deprecated alias kept for existing imports */
export function useDummyData() {
  return useBootstrapData();
}

export function useMeetingTranscript(meetingId) {
  const token = typeof localStorage !== 'undefined' ? getAccessToken() : null;
  return useQuery({
    queryKey: ['meeting', meetingId],
    queryFn: () => fetchAuthJSON(`${API}/data/meeting/${meetingId}`),
    enabled: !!meetingId && !!token,
  });
}

export async function apiPost(path, body) {
  return fetchAuthJSON(`${API}${path.startsWith('/') ? path : `/${path}`}`, {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
  });
}

export function useHealthCheck() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => fetchAuthJSON(`${API}/health`),
    refetchInterval: 30000,
  });
}

export { API };
