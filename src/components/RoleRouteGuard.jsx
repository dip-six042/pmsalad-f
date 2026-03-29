import { Navigate, useLocation } from 'react-router-dom';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { isRouteAllowed } from '../lib/workspaceRole';

/**
 * Redirects to home when the current path is not allowed for this user's workspace role.
 */
export default function RoleRouteGuard({ children }) {
  const location = useLocation();
  const { workspaceRole } = useWorkspacePersona();

  if (!isRouteAllowed(workspaceRole, location.pathname)) {
    return <Navigate to="/" replace />;
  }

  return children;
}
