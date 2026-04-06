import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useBootstrapData } from '../data/useWorkspaceData';
import {
  readStoredAuthUser,
  deriveWorkspaceRole,
  deriveWorkspaceRoleFromRbacFallback,
  workspaceRoleLabel,
  normalizeRbacTier,
} from '../lib/workspaceRole';

/**
 * Effective workspace role for the signed-in user (currentUserId). No "view as" / impersonation.
 */
export function useWorkspacePersona() {
  const { currentUserId } = useApp();
  const { data } = useBootstrapData();
  return useMemo(() => {
    const stored = readStoredAuthUser();
    const members = data?.team_members || [];
    const membershipRole = stored?.membershipRole ?? 'member';
    const member = members.find((m) => m.id === currentUserId);

    if (!member) {
      const rbacTier = normalizeRbacTier(stored?.rbacTier);
      const workspaceRole = deriveWorkspaceRoleFromRbacFallback(membershipRole, rbacTier);
      return {
        workspaceRole,
        workspaceRoleLabel: workspaceRoleLabel(workspaceRole),
        rbacTier,
        membershipRole,
        teamMemberId: stored?.teamMemberId ?? null,
      };
    }

    const workspaceRole = deriveWorkspaceRole(member, membershipRole);
    const rbacTier = normalizeRbacTier(member.rbac_tier || stored?.rbacTier);

    return {
      workspaceRole,
      workspaceRoleLabel: workspaceRoleLabel(workspaceRole),
      rbacTier,
      membershipRole,
      teamMemberId: member.id,
    };
  }, [data?.team_members, currentUserId]);
}
