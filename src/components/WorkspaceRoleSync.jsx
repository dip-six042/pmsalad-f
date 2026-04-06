import { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useBootstrapData } from '../data/useWorkspaceData';
import { readStoredAuthUser } from '../lib/workspaceRole';

/**
 * Sets `currentUserId` to the logged-in user's TeamMember.id when missing or invalid (e.g. stale usr_001).
 */
export default function WorkspaceRoleSync() {
  const { currentUserId, setCurrentUserId } = useApp();
  const { data } = useBootstrapData();
  useEffect(() => {
    const u = readStoredAuthUser();
    const members = data?.team_members;
    if (!members?.length) return;

    const matchSelf = u?.email
      ? members.find((x) => (x.email || '').toLowerCase() === String(u.email).toLowerCase())
      : null;
    const canonical = u?.teamMemberId || matchSelf?.id;
    if (!canonical) return;

    const inOrg = currentUserId && members.some((m) => m.id === currentUserId);
    const staleDemo = currentUserId === 'usr_001' || !currentUserId;
    const currentMember = members.find((m) => m.id === currentUserId);
    const sessionEmail = String(u?.email || '').toLowerCase();
    const currentEmail = String(currentMember?.email || '').toLowerCase();
    const sessionUserMismatch =
      sessionEmail && currentMember && currentEmail && currentEmail !== sessionEmail;

    if (!inOrg || staleDemo || sessionUserMismatch) {
      setCurrentUserId(canonical);
    }

    if (matchSelf && u) {
      const next = {
        ...u,
        teamMemberId: matchSelf.id,
        rbacTier: matchSelf.rbac_tier || u.rbacTier,
      };
      try {
        if (JSON.stringify({ teamMemberId: next.teamMemberId, rbacTier: next.rbacTier }) !== JSON.stringify({ teamMemberId: u.teamMemberId, rbacTier: u.rbacTier })) {
          localStorage.setItem('dos_user', JSON.stringify(next));
        }
      } catch { /* ignore */ }
    }

  }, [data?.team_members, currentUserId, setCurrentUserId]);

  return null;
}
