/**
 * Workspace roles (UI / nav / permissions), derived from Membership.role,
 * TeamMember.rbac_tier, and TeamMember.role_type. No impersonation — always the signed-in user.
 */

export const WORKSPACE_ROLE = {
  CEO: 'ceo',
  OWNER: 'owner',
  WORKSPACE_ADMIN: 'workspace_admin',
  HEAD_OF_DEPARTMENT: 'head_of_department',
  PROJECT_MANAGER: 'project_manager',
  LEAD: 'lead',
  CONTRIBUTOR: 'contributor',
};

/** Every role — use for nav items visible to all */
export const ALL_WORKSPACE_ROLES = Object.values(WORKSPACE_ROLE);

/** Org-wide governance & sensitive analytics (Insights, Audit, org OKR weights) */
export const ORG_FULL_ACCESS_ROLES = [
  WORKSPACE_ROLE.CEO,
  WORKSPACE_ROLE.OWNER,
  WORKSPACE_ROLE.WORKSPACE_ADMIN,
];

/** Leadership analytics / home quick links (excludes individual contributors) */
export const LEADERSHIP_WORKSPACE_ROLES = [
  ...ORG_FULL_ACCESS_ROLES,
  WORKSPACE_ROLE.HEAD_OF_DEPARTMENT,
  WORKSPACE_ROLE.PROJECT_MANAGER,
  WORKSPACE_ROLE.LEAD,
];

/**
 * Meetings AI — aligned with z Sidebar MANAGERS (managers and above, not contributors).
 * Same membership as LEADERSHIP_WORKSPACE_ROLES; named explicitly for nav / palette parity.
 */
export const MEETINGS_AI_MANAGERS_ROLES = [
  WORKSPACE_ROLE.CEO,
  WORKSPACE_ROLE.OWNER,
  WORKSPACE_ROLE.WORKSPACE_ADMIN,
  WORKSPACE_ROLE.HEAD_OF_DEPARTMENT,
  WORKSPACE_ROLE.PROJECT_MANAGER,
  WORKSPACE_ROLE.LEAD,
];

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

/**
 * @param {object} member — team_members row (needs rbac_tier, optional role_type)
 * @param {string} membershipRole — workspace membership: owner | admin | member
 */
export function deriveWorkspaceRole(member, membershipRole = 'member') {
  if (!member) return WORKSPACE_ROLE.CONTRIBUTOR;
  const tier = normalizeRbacTier(member.rbac_tier);
  const mem = membershipRole || 'member';
  const rt = member.role_type;

  if (rt === 'ceo') return WORKSPACE_ROLE.CEO;
  if (mem === 'owner' || tier === 'Owner') return WORKSPACE_ROLE.OWNER;
  if (tier === 'Admin') return WORKSPACE_ROLE.WORKSPACE_ADMIN;
  if (rt === 'pm') return WORKSPACE_ROLE.PROJECT_MANAGER;
  if (tier === 'Manager') return WORKSPACE_ROLE.HEAD_OF_DEPARTMENT;
  if (rt === 'team_lead' || tier === 'Lead') return WORKSPACE_ROLE.LEAD;
  return WORKSPACE_ROLE.CONTRIBUTOR;
}

/** When team member row is not resolved yet */
export function deriveWorkspaceRoleFromRbacFallback(membershipRole, rbacTier) {
  const tier = normalizeRbacTier(rbacTier);
  const mem = membershipRole || 'member';
  if (mem === 'owner' || tier === 'Owner') return WORKSPACE_ROLE.OWNER;
  if (tier === 'Admin') return WORKSPACE_ROLE.WORKSPACE_ADMIN;
  if (tier === 'Manager') return WORKSPACE_ROLE.HEAD_OF_DEPARTMENT;
  if (tier === 'Lead') return WORKSPACE_ROLE.LEAD;
  return WORKSPACE_ROLE.CONTRIBUTOR;
}

export function workspaceRoleLabel(role) {
  switch (role) {
    case WORKSPACE_ROLE.CEO: return 'CEO';
    case WORKSPACE_ROLE.OWNER: return 'Owner';
    case WORKSPACE_ROLE.WORKSPACE_ADMIN: return 'Administrator';
    case WORKSPACE_ROLE.HEAD_OF_DEPARTMENT: return 'Head of department';
    case WORKSPACE_ROLE.PROJECT_MANAGER: return 'Project manager';
    case WORKSPACE_ROLE.LEAD: return 'Lead';
    case WORKSPACE_ROLE.CONTRIBUTOR: return 'Contributor';
    default: return 'Contributor';
  }
}

export function hasOrgWideScope(role) {
  return ORG_FULL_ACCESS_ROLES.includes(role);
}

export function canConfigureOrgWeights(role) {
  return hasOrgWideScope(role);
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

export function resolveWorkspaceRoleFromStoredUser(stored, teamMembers) {
  const u = stored || {};
  let membershipRole = u.membershipRole ?? 'member';
  let rbacTier = normalizeRbacTier(u.rbacTier);
  if (u.email && Array.isArray(teamMembers)) {
    const m = teamMembers.find(
      (x) => (x.email || '').toLowerCase() === String(u.email).toLowerCase()
    );
    if (m?.rbac_tier) rbacTier = normalizeRbacTier(m.rbac_tier);
  }
  const member = teamMembers?.find((m) => m.id === u.teamMemberId)
    || (u.email && teamMembers?.find(
      (x) => (x.email || '').toLowerCase() === String(u.email).toLowerCase()
    ));
  const workspaceRole = member
    ? deriveWorkspaceRole(member, membershipRole)
    : deriveWorkspaceRoleFromRbacFallback(membershipRole, rbacTier);
  return {
    workspaceRole,
    membershipRole,
    rbacTier,
    teamMemberId: member?.id ?? u.teamMemberId ?? null,
  };
}

/**
 * Route access: contributors lose org governance + leadership-only analytics.
 * Meetings AI is gated on per-workspace project ownership, not workspace role.
 */
export function isRouteAllowed(workspaceRole, pathname, opts = {}) {
  const p = pathname || '/';
  const { isWorkspaceOwner = false, meetingsAiEnabled = false } = opts;

  // Meetings AI + meeting tooling — gated by backend canAccessMeetingsAI()
  // (Phase 0: owner only; Phase 1: owner OR calendar organizer).
  const meetingsAi =
    p.startsWith('/workflow/meetings') ||
    p === '/meeting-extract' ||
    p.startsWith('/meeting-search');
  if (meetingsAi) return meetingsAiEnabled || isWorkspaceOwner;

  if (hasOrgWideScope(workspaceRole)) return true;

  const governance = p.startsWith('/governance/');
  if (governance) return false;

  const leadershipIntel =
    p.startsWith('/intelligence/insights') ||
    p === '/insights' ||
    p.startsWith('/insights/');
  if (leadershipIntel) {
    return LEADERSHIP_WORKSPACE_ROLES.includes(workspaceRole);
  }

  // Quarterly plan — managers/leads and above, not contributors.
  if (p.startsWith('/intelligence/quarterly')) {
    return MEETINGS_AI_MANAGERS_ROLES.includes(workspaceRole);
  }

  return true;
}

/** @param item {{ requiredWorkspaceRoles?: string[] }} */
export function navItemAllowed(workspaceRole, item) {
  const req = item.requiredWorkspaceRoles;
  if (!req || !req.length) return true;
  return req.includes(workspaceRole);
}

/**
 * True if the current user owns at least one project in the tenant. Used to
 * gate Meetings AI, which is restricted to per-workspace owners.
 */
export function isPerWorkspaceOwner(currentUserId, projects = []) {
  if (!currentUserId) return false;
  return (projects || []).some(
    (p) => String(p.owner_id || '') === String(currentUserId)
  );
}
