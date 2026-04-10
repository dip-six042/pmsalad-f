import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { X, Bell, Zap, AtSign, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useWorkspaceData, API, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import {
  getNotificationTarget,
  formatNotificationSource,
  OPEN_TASK_STORAGE_KEY,
} from '../lib/notificationNavigation';
import {
  filterNotificationsByTab,
  countNotificationsByTab,
} from '../lib/notificationFilters';

const TAB_CONFIG = [
  { id: 'general', label: 'General', Icon: null },
  { id: 'urgent', label: 'Urgent', Icon: Zap },
  { id: 'mentions', label: 'Mentions', Icon: AtSign },
  { id: 'approvals', label: 'Approvals', Icon: Shield },
];

function emptyMessageForTab(tabId) {
  switch (tabId) {
    case 'urgent':
      return 'No urgent notifications';
    case 'mentions':
      return 'No mentions yet';
    case 'approvals':
      return 'No approval notifications';
    case 'general':
      return 'No notifications yet';
    default:
      return 'No notifications yet';
  }
}

export default function NotificationsModal() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notificationsModalOpen, closeNotificationsModal, currentUserId, setSelectedProjectId } = useApp();
  const { data } = useWorkspaceData();
  const notifications = data?.notifications || [];
  const [activeTab, setActiveTab] = useState('general');

  const mine = useMemo(
    () => notifications.filter((n) => n.user_id === currentUserId),
    [notifications, currentUserId],
  );
  const unreadCount = useMemo(() => mine.filter((n) => !n.read).length, [mine]);
  const tabCounts = useMemo(() => countNotificationsByTab(mine, currentUserId), [mine, currentUserId]);

  const filteredSorted = useMemo(() => {
    const filtered = filterNotificationsByTab(mine, activeTab, currentUserId);
    return [...filtered].reverse();
  }, [mine, activeTab, currentUserId]);

  useEffect(() => {
    if (!notificationsModalOpen) setActiveTab('general');
  }, [notificationsModalOpen]);

  const onTabKeyDown = useCallback(
    (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const idx = TAB_CONFIG.findIndex((t) => t.id === activeTab);
      const next =
        e.key === 'ArrowRight'
          ? Math.min(idx + 1, TAB_CONFIG.length - 1)
          : Math.max(idx - 1, 0);
      setActiveTab(TAB_CONFIG[next].id);
    },
    [activeTab],
  );

  async function handleNotificationActivate(n) {
    if (!n.read && n.id) {
      try {
        await fetchAuthJSON(`${API}/notifications/${encodeURIComponent(n.id)}/read`, {
          method: 'PATCH',
          body: JSON.stringify({ user_id: currentUserId }),
        });
      } catch {
        /* still navigate if mark-read fails (e.g. legacy / static id) */
      }
      void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    }

    const target = getNotificationTarget(n, { tasks: data?.tasks, projects: data?.projects });
    closeNotificationsModal();
    const openPayload = target.openTask || target.openNode;
    if (openPayload) {
      try {
        const normalized = openPayload.taskId
          ? openPayload
          : { taskId: openPayload.nodeId, projectId: openPayload.projectId };
        sessionStorage.setItem(OPEN_TASK_STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        /* ignore */
      }
    }
    const ctxProjectId = (target.openTask || target.openNode)?.projectId || target.projectId;
    if (target.path === '/execution/map' && ctxProjectId) {
      setSelectedProjectId(ctxProjectId);
    }
    if (target.path === '/execution/kanban' && target.projectId) {
      setSelectedProjectId(target.projectId);
    }
    navigate({ pathname: target.path, search: target.search || '' });
  }

  useEffect(() => {
    if (!notificationsModalOpen) return;
    function onKey(e) {
      if (e.key === 'Escape') closeNotificationsModal();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [notificationsModalOpen, closeNotificationsModal]);

  if (!notificationsModalOpen) return null;

  const listId = 'notifications-modal-panel';

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notifications-modal-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
        aria-label="Close notifications"
        onClick={closeNotificationsModal}
      />
      <div className="relative w-full max-w-lg max-h-[min(85vh,640px)] rounded-2xl border border-[#f1dde6] bg-dos-surface shadow-2xl shadow-black/20 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-dos-border shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#fff5f8] flex items-center justify-center shrink-0">
              <Bell size={18} className="text-dos-accent" />
            </div>
            <div className="min-w-0">
              <h2 id="notifications-modal-title" className="text-base font-semibold text-dos-text truncate">
                Notifications
              </h2>
              <p className="text-xs text-dos-muted">
                {mine.length} total
                {unreadCount > 0 ? ` · ${unreadCount} unread` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeNotificationsModal}
            className="w-9 h-9 rounded-lg border border-dos-border flex items-center justify-center text-dos-muted hover:bg-dos-surface2 hover:text-dos-text transition-colors shrink-0"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div
          className="flex gap-0.5 px-3 pt-2 pb-0 border-b border-dos-border shrink-0 overflow-x-auto"
          role="tablist"
          aria-label="Filter notifications"
          onKeyDown={onTabKeyDown}
        >
          {TAB_CONFIG.map(({ id, label, Icon }) => {
            const count = tabCounts[id] ?? 0;
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={`notifications-tab-${id}`}
                aria-selected={selected}
                aria-controls={listId}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(id)}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded-t-lg text-xs font-medium whitespace-nowrap transition-colors border-b-2 -mb-px shrink-0 ${
                  selected
                    ? 'text-dos-accent border-dos-accent bg-dos-accent/5'
                    : 'text-dos-muted border-transparent hover:text-dos-text hover:bg-dos-surface2/60'
                }`}
              >
                {Icon && <Icon size={12} className="shrink-0 opacity-90" aria-hidden />}
                <span>{label}</span>
                {id !== 'general' && count > 0 && (
                  <span className={`tabular-nums ${selected ? 'text-dos-accent' : 'text-dos-muted'}`}>
                    ({count})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto min-h-0" id={listId} role="tabpanel" aria-labelledby={`notifications-tab-${activeTab}`}>
          {mine.length === 0 ? (
            <div className="px-5 py-16 text-center text-sm text-dos-muted">{emptyMessageForTab('general')}</div>
          ) : filteredSorted.length === 0 ? (
            <div className="px-5 py-16 text-center text-sm text-dos-muted">{emptyMessageForTab(activeTab)}</div>
          ) : (
            <ul className="divide-y divide-dos-border">
              {filteredSorted.map((n) => (
                <li key={n.id} className={!n.read ? 'bg-dos-accent/5' : ''}>
                  <button
                    type="button"
                    onClick={() => handleNotificationActivate(n)}
                    className={`w-full px-5 py-4 flex gap-3 text-left hover:bg-dos-surface2/80 transition-colors rounded-none ${n.read ? 'opacity-80' : ''}`}
                  >
                    <div
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${!n.read ? 'bg-dos-accent' : 'bg-dos-border'}`}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm leading-snug ${n.read ? 'text-dos-muted' : 'text-dos-text'}`}>{n.message}</p>
                      <p className="text-xs text-dos-muted mt-1">
                        {formatNotificationSource(n, {
                          team_members: data?.team_members,
                          projects: data?.projects,
                        })}
                        {' · '}
                        {new Date(n.created_at).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {n.read && ' · Read'}
                        {!n.read && (n.node_id || n.project_id) ? ' · Open' : ''}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
