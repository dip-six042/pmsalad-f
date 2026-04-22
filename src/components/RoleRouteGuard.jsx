import { Navigate, useLocation } from 'react-router-dom';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { useApp } from '../context/AppContext';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { isRouteAllowed, isPerWorkspaceOwner } from '../lib/workspaceRole';

/**
 * Redirects to home when the current path is not allowed for this user's workspace role.
 */
export default function RoleRouteGuard({ children }) {
  const location = useLocation();
  const { workspaceRole } = useWorkspacePersona();
  const { currentUserId } = useApp();
  const { data } = useWorkspaceData();
  const isWorkspaceOwner = isPerWorkspaceOwner(currentUserId, data?.projects || []);
  // Phase 0: use backend-computed gate (owner OR calendar organizer in Phase 1)
  const meetingsAiEnabled = data?.meetings_ai?.enabled === true;

  if (!isRouteAllowed(workspaceRole, location.pathname, { isWorkspaceOwner, meetingsAiEnabled })) {
    return <Navigate to="/" replace />;
  }

  return children;
}
