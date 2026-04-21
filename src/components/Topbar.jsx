import React from 'react';
import { Search, Bell } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { useLocation } from 'react-router-dom';

const ROUTE_LABELS = {
  '/': 'Home',
  '/execution/projects': 'Projects',
  '/execution/map': 'Execution Map',
  '/execution/tasks': 'My Tasks',
  '/execution/whiteboard': 'Whiteboard',
  '/workflow/meetings': 'Meetings AI',
  '/workflow/approvals': 'Approvals',
  '/workflow/escalations': 'Escalations',
  '/people/org-chart': 'Org Chart',
  '/people/okr-impact': 'OKR Impact',
  '/people/teams': 'Teams',
  '/intelligence/assistant': 'Carrot 🥕',
  '/intelligence/insights': 'Insights',
  '/intelligence/okr': 'OKR Impact',
  '/intelligence/quarterly': 'Quarterly Plan',
  '/intelligence/wiki': 'Wiki Draft',
  '/governance/audit': 'Audit Log',
  '/system/settings': 'Settings',
};

function NotificationBellButton({ currentUserId, notifications, onOpen }) {
  const mine = notifications.filter((n) => n.user_id === currentUserId);
  const unread = mine.filter((n) => !n.read).length;
  const badgeText = unread > 99 ? '99+' : String(unread);
  const hasUnread = unread > 0;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative w-8 h-8 flex items-center justify-center rounded-lg hover:bg-dos-surface2 text-dos-muted transition-all"
      title="Notifications"
      aria-label={`Notifications${hasUnread ? `, ${unread} unread` : ''}`}
    >
      <span
        className="inline-flex"
        style={{
          transformOrigin: '50% 0%',
          animation: hasUnread ? 'bellRing 1.6s ease-in-out infinite' : 'none',
        }}
      >
        <Bell size={14} />
      </span>
      {hasUnread && (
        <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-dos-danger text-white text-[9px] leading-4 font-semibold text-center">
          {badgeText}
        </span>
      )}
      <style>{`
        @keyframes bellRing {
          0%, 60%, 100% { transform: rotate(0deg); }
          5%  { transform: rotate(14deg); }
          10% { transform: rotate(-12deg); }
          15% { transform: rotate(10deg); }
          20% { transform: rotate(-8deg); }
          25% { transform: rotate(6deg); }
          30% { transform: rotate(-4deg); }
          35% { transform: rotate(2deg); }
          40% { transform: rotate(0deg); }
        }
      `}</style>
    </button>
  );
}

export default function Topbar() {
  const { currentUserId, togglePalette, openNotificationsModal } = useApp();
  const { data } = useWorkspaceData();
  const location = useLocation();
  const notifications = data?.notifications || [];
  const companyName = data?.org?.name || 'Pmsalad';

  const breadcrumb = ROUTE_LABELS[location.pathname] || 'Pmsalad';

  return (
    <header className="h-12 w-full min-w-0 flex shrink-0 items-center justify-between border-b border-dos-border bg-gradient-to-r from-dos-surface via-white to-dos-surface2/80 px-4 backdrop-blur-sm z-30">
      {/* Left: breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs text-dos-muted hidden sm:block truncate max-w-[140px]">{companyName}</span>
        <span className="text-dos-border hidden sm:block">/</span>
        <span className="text-xs font-medium text-dos-text truncate">{breadcrumb}</span>
      </div>

      {/* Right: search + notifications */}
      <div className="flex items-center gap-1.5">
        {/* Search trigger */}
        <button
          onClick={togglePalette}
          className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted text-xs hover:border-dos-accent/40 transition-all"
        >
          <Search size={12} />
          <span>Search…</span>
          <kbd className="text-[10px] bg-dos-surface border border-dos-border px-1 rounded font-mono">⌘K</kbd>
        </button>
        <button
          onClick={togglePalette}
          className="md:hidden w-8 h-8 flex items-center justify-center rounded-lg hover:bg-dos-surface2 text-dos-muted transition-all"
        >
          <Search size={14} />
        </button>

        {/* Notifications — opens centered modal */}
        <NotificationBellButton
          currentUserId={currentUserId}
          notifications={notifications}
          onOpen={openNotificationsModal}
        />

      </div>
    </header>
  );
}
