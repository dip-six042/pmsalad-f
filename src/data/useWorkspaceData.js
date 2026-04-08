import { useQuery } from '@tanstack/react-query';
import { API, fetchAuthJSON, getAccessToken, getEffectiveTenantSlug } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import { BOOTSTRAP_QUERY_KEY } from '../lib/queryConstants';

export { BOOTSTRAP_QUERY_KEY };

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
    staleTime: 120_000,
    enabled: !!token,
  });
}

/** Workspace bootstrap (same query as useBootstrapData; preferred name for app pages). */
export function useWorkspaceData() {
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
