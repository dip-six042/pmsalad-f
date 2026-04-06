import { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { usePageState } from '../data/usePageState';
import { useWorkspacePersona } from './useWorkspacePersona';
import { WORKSPACE_ROLE } from '../lib/workspaceRole';

export function isBroadWorkspaceScope(scope) {
  return scope === 'department' || scope === 'organization';
}

export function deptMatches(a, b) {
  const x = String(a || '').trim().toLowerCase();
  const y = String(b || '').trim().toLowerCase();
  return x.length > 0 && y.length > 0 && x === y;
}

/**
 * Scope toggle: CEO — Personal + Organization only (no Department).
 * All other leaders — Personal + Department only (no Organization).
 */
export function useLeadershipCapabilities() {
  const { currentUserId } = useApp();
  const { data } = useWorkspaceData();
  const { workspaceRole } = useWorkspacePersona();
  const member = data?.team_members?.find((m) => m.id === currentUserId);
  const roleType = member?.role_type;
  const isCEO = roleType === 'ceo';
  const isPM = roleType === 'pm';
  const isTeamLead = roleType === 'team_lead';

  const organizationScopeEligible = isCEO;

  const canBroadenScope =
    isCEO ||
    workspaceRole === WORKSPACE_ROLE.OWNER ||
    workspaceRole === WORKSPACE_ROLE.WORKSPACE_ADMIN ||
    isPM ||
    isTeamLead ||
    workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT;

  const departmentScopeEligible = canBroadenScope && !isCEO;

  /** Second pill: Organization for CEO only; Department for every other broadening role */
  const broadScopeTarget = isCEO ? 'organization' : 'department';

  return {
    currentUserId,
    member,
    workspaceRole,
    isCEO,
    isPM,
    isTeamLead,
    canBroadenScope,
    organizationScopeEligible,
    departmentScopeEligible,
    broadScopeTarget,
    department: member?.department,
  };
}

/** Persisted: 'personal' | 'department' | 'organization' */
export function useWorkspaceViewScope() {
  const [scope, setScope] = usePageState('workspace_view_scope', 'personal');
  const { organizationScopeEligible, departmentScopeEligible } = useLeadershipCapabilities();

  useEffect(() => {
    if (scope === 'organization' && !organizationScopeEligible) {
      setScope(departmentScopeEligible ? 'department' : 'personal');
    } else if (scope === 'department' && !departmentScopeEligible) {
      setScope(organizationScopeEligible ? 'organization' : 'personal');
    }
  }, [scope, organizationScopeEligible, departmentScopeEligible, setScope]);

  return [scope, setScope];
}
