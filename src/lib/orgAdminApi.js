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

export async function postOrgMember(body) {
  return fetchAuthJSON(`${API}/org/members`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function postOrgMembersBatch(members) {
  return fetchAuthJSON(`${API}/org/members/batch`, {
    method: 'POST',
    body: JSON.stringify({ members }),
  });
}

export async function deleteOrgMember(memberId) {
  return fetchAuthJSON(`${API}/org/members/${encodeURIComponent(memberId)}`, {
    method: 'DELETE',
  });
}

export async function postOrgMemberPasswordRecovery(memberId) {
  return fetchAuthJSON(`${API}/org/members/${encodeURIComponent(memberId)}/password-recovery`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function fetchOrgAuditEvents() {
  return fetchAuthJSON(`${API}/org/audit-events`);
}
