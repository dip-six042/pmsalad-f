import { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useDummyData } from '../data/useDummyData';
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
 * Organization-wide view: CEO (role_type) or workspace Owner only.
 * Department view: workspace Administrator, HoD, PM, team lead, etc.
 */
export function useLeadershipCapabilities() {
  const { currentUserId } = useApp();
  const { data } = useDummyData();
  const { workspaceRole } = useWorkspacePersona();
  const member = data?.team_members?.find((m) => m.id === currentUserId);
  const roleType = member?.role_type;
  const isCEO = roleType === 'ceo';
  const isPM = roleType === 'pm';
  const isTeamLead = roleType === 'team_lead';

  const organizationScopeEligible =
    isCEO || workspaceRole === WORKSPACE_ROLE.OWNER;

  const canBroadenScope =
    organizationScopeEligible ||
    workspaceRole === WORKSPACE_ROLE.WORKSPACE_ADMIN ||
    isPM ||
    isTeamLead ||
    workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT;

  const departmentScopeEligible = canBroadenScope && !organizationScopeEligible;

  /** Second tab: 'organization' only for CEO / Owner; everyone else gets 'department' */
  const broadScopeTarget = organizationScopeEligible ? 'organization' : 'department';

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
