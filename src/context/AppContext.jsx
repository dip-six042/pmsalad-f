import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { usePageState } from '../data/usePageState';
import { AUTH_USER_UPDATED_EVENT } from '../lib/apiClient';

const AppContext = createContext(null);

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
  // ownerOverrides: { [nodeId]: memberObject | null }
  // null = explicitly unassigned, undefined key = no override (use real data)
  const [ownerOverrides, setOwnerOverrides] = usePageState('owner_overrides', {});
  const [nodePositions, setNodePositions] = usePageState('node_positions', {});
  const [selectedProjectId, setSelectedProjectId] = usePageState('selected_project_id', null);
  const [slackConnected, setSlackConnected] = usePageState('slack_connected', false);
  const [avatarMap, setAvatarMap] = usePageState('app_user_avatars', {});

  const setAvatarForUser = useCallback((userId, dataUrl) => {
    setAvatarMap((prev) => {
      const next = { ...(prev && typeof prev === 'object' ? prev : {}) };
      if (dataUrl == null) delete next[userId];
      else next[userId] = dataUrl;
      return next;
    });
  }, [setAvatarMap]);

  const syncCurrentUserFromSession = useCallback(() => {
    try {
      const raw = localStorage.getItem('dos_user');
      if (!raw) return;
      const u = JSON.parse(raw);
      const id = u?.teamMemberId || u?.id;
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
  const [drawerNodeId, setDrawerNodeId] = useState(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [notificationsModalOpen, setNotificationsModalOpen] = useState(false);

  const openDrawer    = useCallback((nodeId) => setDrawerNodeId(nodeId), []);
  const closeDrawer   = useCallback(() => setDrawerNodeId(null), []);
  const togglePalette = useCallback(() => setCommandPaletteOpen((v) => !v), []);
  const openNotificationsModal = useCallback(() => setNotificationsModalOpen(true), []);
  const closeNotificationsModal = useCallback(() => setNotificationsModalOpen(false), []);

  // Set owner for a node. Pass null to mark Unassigned, or a member object.
  const setOwnerOverride = useCallback((nodeId, member) => {
    setOwnerOverrides((prev) => ({ ...prev, [nodeId]: member }));
  }, [setOwnerOverrides]);

  const setNodePosition = useCallback((nodeId, pos) => {
    setNodePositions((prev) => ({ ...prev, [nodeId]: pos }));
  }, [setNodePositions]);

  const clearNodePositions = useCallback(() => {
    setNodePositions({});
  }, [setNodePositions]);

  // Helper: resolve the effective owner for a node given the raw members list
  const resolveOwner = useCallback((node, members) => {
    if (!node) return null;
    if (node.id in ownerOverrides) return ownerOverrides[node.id]; // may be null
    return members.find((m) => m.id === node.owner_id) || null;
  }, [ownerOverrides]);

  return (
    <AppContext.Provider value={{
      currentUserId, setCurrentUserId,
      drawerNodeId, openDrawer, closeDrawer,
      commandPaletteOpen, setCommandPaletteOpen, togglePalette,
      notificationsModalOpen, openNotificationsModal, closeNotificationsModal,
      sidebarCollapsed, setSidebarCollapsed,
      ownerOverrides, setOwnerOverride, resolveOwner,
      nodePositions, setNodePosition, clearNodePositions,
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
