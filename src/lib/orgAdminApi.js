import { API, fetchAuthJSON } from './apiClient';

export async function fetchOrgOverview() {
  return fetchAuthJSON(`${API}/org/overview`);
}

export async function putOrgDepartments(names) {
  return fetchAuthJSON(`${API}/org/departments`, {
    method: 'PUT',
    body: JSON.stringify({ names }),
  });
}

export async function patchOrgMember(memberId, body) {
  return fetchAuthJSON(`${API}/org/members/${encodeURIComponent(memberId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function postOrgInvite(body) {
  return fetchAuthJSON(`${API}/org/invites`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function deleteOrgInvite(email) {
  return fetchAuthJSON(`${API}/org/invites`, {
    method: 'DELETE',
    body: JSON.stringify({ email }),
  });
}
