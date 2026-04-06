import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { getAccessToken } from '../lib/apiClient';

export default function RequireAuth({ children }) {
  const location = useLocation();
  const token = getAccessToken();
  if (!token) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('dos_user') : null;
    if (raw) {
      const u = JSON.parse(raw);
      if (u?.mustChangePassword) {
        return <Navigate to="/login" replace state={{ from: location.pathname }} />;
      }
    }
  } catch {
    /* ignore */
  }
  return children;
}
