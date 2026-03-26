import { useQuery } from '@tanstack/react-query';
import { API, fetchAuthJSON, getAccessToken, getEffectiveTenantSlug } from '../lib/apiClient';

/**
 * Tenant-scoped bootstrap payload from Mongo (`GET /api/data`).
 * @deprecated Prefer name `useBootstrapData` — alias kept for existing imports.
 */
/** Prefix for GET /api/data — invalidate with `['bootstrap']` after mutations so UI refetches. */
export const BOOTSTRAP_QUERY_KEY = 'bootstrap';

export function useBootstrapData() {
  const slug = typeof localStorage !== 'undefined' ? getEffectiveTenantSlug() : '';
  const token = typeof localStorage !== 'undefined' ? getAccessToken() : null;
  return useQuery({
    queryKey: [BOOTSTRAP_QUERY_KEY, slug, token?.slice(-8)],
    queryFn: () => fetchAuthJSON(`${API}/data`),
    staleTime: 30_000,
    enabled: !!token,
  });
}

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
