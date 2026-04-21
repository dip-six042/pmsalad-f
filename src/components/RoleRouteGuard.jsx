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

  if (!isRouteAllowed(workspaceRole, location.pathname, { isWorkspaceOwner })) {
    return <Navigate to="/" replace />;
  }

  return children;
}
