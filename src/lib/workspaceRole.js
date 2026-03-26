/**
 * Workspace personas (UI / nav), derived from Membership.role + TeamMember.rbac_tier.
 * Backend: Membership.role = owner | admin | member; TeamMember.rbac_tier = Owner | Admin | Manager | Lead | Contributor | Viewer
 */

export const PERSONA = {
  SUPER_ADMIN: 'super_admin',
  DEPT_HEAD: 'dept_head',
  EMPLOYEE: 'employee',
};

const RBAC_RANK = {
  Owner: 1,
  Admin: 2,
  Manager: 3,
  Lead: 4,
  Contributor: 5,
  Viewer: 6,
};

/** Legacy login stored numeric rbacTier — map to string tier names. */
export function normalizeRbacTier(raw) {
  if (raw == null || raw === '') return 'Contributor';
  if (typeof raw === 'number') {
    if (raw <= 1) return 'Owner';
    if (raw === 2) return 'Admin';
    if (raw === 3) return 'Manager';
    if (raw === 4) return 'Lead';
    if (raw === 5) return 'Contributor';
    return 'Viewer';
  }
  const s = String(raw);
  if (RBAC_RANK[s] != null) return s;
  const cap = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  if (RBAC_RANK[cap] != null) return cap;
  return 'Contributor';
}

export function derivePersona({ membershipRole, rbacTier }) {
  const tier = normalizeRbacTier(rbacTier);
  const mem = membershipRole || 'member';
  const isSuper =
    mem === 'owner' ||
    mem === 'admin' ||
    tier === 'Owner' ||
    tier === 'Admin';
  if (isSuper) return PERSONA.SUPER_ADMIN;
  if (tier === 'Manager' || tier === 'Lead') return PERSONA.DEPT_HEAD;
  return PERSONA.EMPLOYEE;
}

export function personaLabel(persona) {
  if (persona === PERSONA.SUPER_ADMIN) return 'Super admin';
  if (persona === PERSONA.DEPT_HEAD) return 'Head of department';
  return 'Employee';
}

/** Read dos_user from localStorage (sync). */
export function readStoredAuthUser() {
  try {
    const raw = localStorage.getItem('dos_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function resolvePersonaFromStoredUser(stored, teamMembers) {
  const u = stored || {};
  let membershipRole = u.membershipRole ?? 'member';
  let rbacTier = normalizeRbacTier(u.rbacTier);
  if (u.email && Array.isArray(teamMembers)) {
    const m = teamMembers.find(
      (x) => (x.email || '').toLowerCase() === String(u.email).toLowerCase()
    );
    if (m?.rbac_tier) rbacTier = normalizeRbacTier(m.rbac_tier);
  }
  const persona = derivePersona({ membershipRole, rbacTier });
  return { persona, membershipRole, rbacTier, teamMemberId: u.teamMemberId ?? null };
}

/**
 * Route access: employees lose org governance + leadership analytics; dept heads lose governance only.
 */
export function isRouteAllowed(persona, pathname) {
  const p = pathname || '/';
  if (persona === PERSONA.SUPER_ADMIN) return true;

  const governance =
    p.startsWith('/governance/') ||
    p.startsWith('/system/settings');
  if (governance) return false;

  if (persona === PERSONA.DEPT_HEAD) return true;

  // Employee
  const leadershipIntel =
    p.startsWith('/intelligence/insights') ||
    p.startsWith('/intelligence/okr') ||
    p === '/insights' ||
    p.startsWith('/insights/') ||
    p === '/okr-weights' ||
    p.startsWith('/okr-weights/');
  if (leadershipIntel) return false;

  return true;
}

export function navItemAllowed(persona, item) {
  const req = item.requiredPersonas;
  if (!req || !req.length) return true;
  return req.includes(persona);
}
