import { Navigate, useLocation } from 'react-router-dom';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { isRouteAllowed } from '../lib/workspaceRole';

/**
 * Redirects to home when the current path is not allowed for this user's persona
 * (including demo "view as" selection).
 */
export default function RoleRouteGuard({ children }) {
  const location = useLocation();
  const { persona } = useWorkspacePersona();

  if (!isRouteAllowed(persona, location.pathname)) {
    return <Navigate to="/" replace />;
  }

  return children;
}
