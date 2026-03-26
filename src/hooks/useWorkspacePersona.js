import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { useBootstrapData } from '../data/useDummyData';
import {
  readStoredAuthUser,
  resolvePersonaFromStoredUser,
  personaLabel,
  derivePersona,
  normalizeRbacTier,
} from '../lib/workspaceRole';

/**
 * Effective UI persona. When the logged-in user picks another team member (super admin demo switcher),
 * nav and route access follow that member's rbac_tier.
 */
export function useWorkspacePersona() {
  const { currentUserId } = useApp();
  const { data } = useBootstrapData();
  return useMemo(() => {
    const stored = readStoredAuthUser();
    const members = data?.team_members || [];
    const selfTm = stored?.teamMemberId;

    if (selfTm && currentUserId && currentUserId !== selfTm) {
      const acting = members.find((m) => m.id === currentUserId);
      if (acting) {
        const persona = derivePersona({ membershipRole: 'member', rbacTier: acting.rbac_tier });
        return {
          persona,
          personaLabel: personaLabel(persona),
          rbacTier: normalizeRbacTier(acting.rbac_tier),
          membershipRole: 'member',
          teamMemberId: acting.id,
          isImpersonating: true,
        };
      }
    }

    const r = resolvePersonaFromStoredUser(stored, members);
    return {
      persona: r.persona,
      personaLabel: personaLabel(r.persona),
      rbacTier: r.rbacTier,
      membershipRole: r.membershipRole,
      teamMemberId: r.teamMemberId,
      isImpersonating: false,
    };
  }, [data?.team_members, currentUserId]);
}
