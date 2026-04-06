import React, { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { X, Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useWorkspaceData, API, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { getNotificationTarget, OPEN_TASK_STORAGE_KEY } from '../lib/notificationNavigation';

export default function NotificationsModal() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notificationsModalOpen, closeNotificationsModal, currentUserId, setSelectedProjectId } = useApp();
  const { data } = useWorkspaceData();
  const notifications = data?.notifications || [];

  const mine = notifications.filter((n) => n.user_id === currentUserId);
  const sorted = [...mine].reverse();
  const unreadCount = mine.filter((n) => !n.read).length;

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
      await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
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
    if (target.path === '/execution/map' && ((target.openTask || target.openNode)?.projectId || target.projectId)) {
      setSelectedProjectId((target.openTask || target.openNode)?.projectId || target.projectId);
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

        <div className="flex-1 overflow-y-auto min-h-0">
          {sorted.length === 0 ? (
            <div className="px-5 py-16 text-center text-sm text-dos-muted">No notifications yet</div>
          ) : (
            <ul className="divide-y divide-dos-border">
              {sorted.map((n) => (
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
                        <span className="capitalize">{n.type}</span>
                        {' · '}
                        {new Date(n.created_at).toLocaleString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                        {n.read && ' · Read'}
                        {!n.read && n.node_id ? ' · Open' : ''}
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
