import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { usePageState } from '../data/usePageState';
import { AUTH_USER_UPDATED_EVENT } from '../lib/apiClient';

// Avatars are stored outside the dos: namespace so clearSession() never wipes them.
// The only removal path is the explicit "Remove" button in Settings.
const AVATAR_STORAGE_KEY = 'dos_user_avatars';

function loadAvatars() {
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function persistAvatars(map) {
  try {
    localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(map));
  } catch { /* ignore quota errors */ }
}

const AppContext = createContext(null);

/**
 * Clear all `dos:*` persisted page-state keys from localStorage.
 * Called whenever the active company changes so stale cross-company data
 * (escalation results, OKR scores, map positions, etc.) never bleeds into
 * a different workspace session.
 */
function clearAllPageState() {
  try {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('dos:')) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

/**
 * On every module load, check whether the stored company slug matches the one
 * in the current auth session.  If they differ, wipe all page-state keys so
 * the new session starts clean.  This runs synchronously before any React
 * useState initialiser, ensuring hooks never read stale cross-company data.
 */
(function checkCompanyOnLoad() {
  try {
    const storedSlug = localStorage.getItem('dos:app_company_slug');
    const raw = localStorage.getItem('dos_user');
    const u = raw ? JSON.parse(raw) : null;
    const currentSlug = u?.companySlug || null;
    if (storedSlug && currentSlug && storedSlug !== currentSlug) {
      clearAllPageState();
    }
    if (currentSlug) {
      localStorage.setItem('dos:app_company_slug', currentSlug);
    }
  } catch {
    /* ignore */
  }
}());

export const TIERS = {
  owner: 1, admin: 2, manager: 3, lead: 4, contributor: 5, viewer: 6,
};

export function canAccess(userTier, requiredTier) {
  return TIERS[userTier] <= TIERS[requiredTier];
}

export function AppProvider({ children }) {
  // Persisted
  const [currentUserId, setCurrentUserId] = usePageState('app_current_user', null);
  const [sidebarCollapsed, setSidebarCollapsed] = usePageState('app_sidebar_collapsed', false);
  // ownerOverrides: { [taskId]: memberObject | null }
  // null = explicitly unassigned, undefined key = no override (use real data)
  const [ownerOverrides, setOwnerOverrides] = usePageState('owner_overrides', {});
  const [taskPositions, setTaskPositions] = usePageState('task_positions', {}, 'node_positions');
  const [selectedProjectId, setSelectedProjectId] = usePageState('selected_project_id', null);
  const [slackConnected, setSlackConnected] = usePageState('slack_connected', false);
  const [avatarMap, setAvatarMap] = useState(loadAvatars);

  const setAvatarForUser = useCallback((userId, dataUrl) => {
    setAvatarMap((prev) => {
      const next = { ...(prev && typeof prev === 'object' ? prev : {}) };
      if (dataUrl == null) delete next[userId];
      else next[userId] = dataUrl;
      persistAvatars(next);
      return next;
    });
  }, []);

  const syncCurrentUserFromSession = useCallback(() => {
    try {
      const raw = localStorage.getItem('dos_user');
      if (!raw) return;
      const u = JSON.parse(raw);
      const id = u?.teamMemberId || u?.id;
      const newSlug = u?.companySlug || null;
      // Detect mid-session company switch and clear stale page state + reload
      const prevSlug = localStorage.getItem('dos:app_company_slug');
      if (newSlug && prevSlug && prevSlug !== newSlug) {
        clearAllPageState();
        localStorage.setItem('dos:app_company_slug', newSlug);
        window.location.reload();
        return;
      }
      if (newSlug) localStorage.setItem('dos:app_company_slug', newSlug);
      if (id) setCurrentUserId(id);
    } catch {
      // ignore
    }
  }, [setCurrentUserId]);

  useEffect(() => {
    syncCurrentUserFromSession();
  }, [syncCurrentUserFromSession]);

  useEffect(() => {
    function onAuthUserUpdated() {
      syncCurrentUserFromSession();
    }
    window.addEventListener(AUTH_USER_UPDATED_EVENT, onAuthUserUpdated);
    return () => window.removeEventListener(AUTH_USER_UPDATED_EVENT, onAuthUserUpdated);
  }, [syncCurrentUserFromSession]);

  // Transient
  const [drawerTaskId, setDrawerTaskId] = useState(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [notificationsModalOpen, setNotificationsModalOpen] = useState(false);

  const openDrawer    = useCallback((taskId) => setDrawerTaskId(taskId), []);
  const closeDrawer   = useCallback(() => setDrawerTaskId(null), []);
  const togglePalette = useCallback(() => setCommandPaletteOpen((v) => !v), []);
  const openNotificationsModal = useCallback(() => setNotificationsModalOpen(true), []);
  const closeNotificationsModal = useCallback(() => setNotificationsModalOpen(false), []);

  // Set owner for a task. Pass null to mark Unassigned, or a member object.
  const setOwnerOverride = useCallback((taskId, member) => {
    setOwnerOverrides((prev) => ({ ...prev, [taskId]: member }));
  }, [setOwnerOverrides]);

  const setTaskPosition = useCallback((taskId, pos) => {
    setTaskPositions((prev) => ({ ...prev, [taskId]: pos }));
  }, [setTaskPositions]);

  const clearTaskPositions = useCallback(() => {
    setTaskPositions({});
  }, [setTaskPositions]);

  // Helper: resolve the effective owner for a task given the raw members list
  const resolveOwner = useCallback((task, members) => {
    if (!task) return null;
    if (task.id in ownerOverrides) return ownerOverrides[task.id]; // may be null
    return members.find((m) => m.id === task.owner_id) || null;
  }, [ownerOverrides]);

  return (
    <AppContext.Provider value={{
      currentUserId, setCurrentUserId,
      drawerTaskId, openDrawer, closeDrawer,
      commandPaletteOpen, setCommandPaletteOpen, togglePalette,
      notificationsModalOpen, openNotificationsModal, closeNotificationsModal,
      sidebarCollapsed, setSidebarCollapsed,
      ownerOverrides, setOwnerOverride, resolveOwner,
      taskPositions, setTaskPosition, clearTaskPositions,
      selectedProjectId, setSelectedProjectId,
      slackConnected, setSlackConnected,
      avatarMap: avatarMap && typeof avatarMap === 'object' ? avatarMap : {},
      setAvatarForUser,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
