import React, { useState, useRef, useEffect } from 'react';
import { Search, Bell, ChevronDown, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useDummyData } from '../data/useDummyData';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { clearSession } from '../lib/apiClient';
import { PERSONA, readStoredAuthUser, resolvePersonaFromStoredUser } from '../lib/workspaceRole';
import { useLocation, useNavigate } from 'react-router-dom';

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
  '/people/teams': 'Teams',
  '/intelligence/assistant': 'AI Assistant',
  '/intelligence/insights': 'Insights',
  '/intelligence/okr': 'OKR Impact',
  '/intelligence/wiki': 'Wiki Draft',
  '/governance/audit': 'Audit Log',
  '/system/settings': 'Settings',
};

function UserMenu({ currentUserId, setCurrentUserId, members, allowImpersonation, workspaceRoleLabel }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const current = members.find((m) => m.id === currentUserId) || members[0];

  function logout() {
    clearSession();
    setOpen(false);
    navigate('/login');
  }

  useEffect(() => {
    function onClick(e) { if (!ref.current?.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  if (!current) {
    return (
      <button
        type="button"
        onClick={logout}
        className="rounded-lg px-2 py-1.5 text-xs text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
      >
        Log out
      </button>
    );
  }

  const initials = (current.name || '?')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-dos-surface2 transition-all"
      >
        <div className="w-7 h-7 rounded-full bg-dos-accent/20 border border-dos-accent/30 flex items-center justify-center text-xs font-semibold text-dos-accent">
          {initials}
        </div>
        <div className="hidden sm:block text-left">
          <div className="text-xs font-medium text-dos-text leading-tight">{current.name}</div>
          <div className="text-[10px] text-dos-muted leading-tight capitalize">{current.job_title || current.role || '—'}</div>
          {workspaceRoleLabel && (
            <div className="text-[9px] text-dos-accent/90 leading-tight">{workspaceRoleLabel}</div>
          )}
        </div>
        <ChevronDown size={13} className="text-dos-muted" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-56 bg-dos-surface border border-dos-border rounded-xl shadow-xl z-50 overflow-hidden py-1">
          {allowImpersonation && (
            <>
              <div className="px-3 py-2 border-b border-dos-border">
                <div className="text-[10px] text-dos-muted uppercase tracking-wider">Switch User (demo)</div>
              </div>
              {members.map((m) => {
                const ini = (m.name || '?')
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase();
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => { setCurrentUserId(m.id); setOpen(false); }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-dos-surface2 transition-colors"
                  >
                    <div className="w-6 h-6 rounded-full bg-dos-accent/15 border border-dos-accent/20 flex items-center justify-center text-[10px] font-semibold text-dos-accent shrink-0">
                      {ini}
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <div className="text-xs font-medium text-dos-text truncate">{m.name}</div>
                      <div className="text-[10px] text-dos-muted capitalize truncate">{m.job_title || m.role || '—'} · {m.department || '—'}</div>
                    </div>
                    {m.id === currentUserId && <Check size={12} className="text-dos-success shrink-0" />}
                  </button>
                );
              })}
            </>
          )}
          <button
            type="button"
            onClick={logout}
            className="w-full border-t border-dos-border px-3 py-2 text-left text-xs text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

function NotificationBellButton({ currentUserId, notifications, onOpen }) {
  const mine = notifications.filter((n) => n.user_id === currentUserId);
  const unread = mine.filter((n) => !n.read).length;

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative w-8 h-8 flex items-center justify-center rounded-lg hover:bg-dos-surface2 text-dos-muted transition-all"
      title="Notifications"
      aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
    >
      <Bell size={14} />
      {unread > 0 && (
        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-dos-danger" />
      )}
    </button>
  );
}

export default function Topbar() {
  const { currentUserId, setCurrentUserId, togglePalette, openNotificationsModal } = useApp();
  const { data } = useDummyData();
  const { personaLabel, isImpersonating } = useWorkspacePersona();
  const location = useLocation();
  const members = data?.team_members || [];
  const notifications = data?.notifications || [];
  const loggedInPersona = resolvePersonaFromStoredUser(readStoredAuthUser(), members).persona;
  const allowImpersonation = loggedInPersona === PERSONA.SUPER_ADMIN;

  const breadcrumb = ROUTE_LABELS[location.pathname] || 'Pmsalad';

  return (
    <header className="h-12 w-full min-w-0 flex items-center justify-between px-4 border-b border-dos-border bg-dos-surface/80 backdrop-blur-sm shrink-0 z-30">
      {/* Left: breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-xs text-dos-muted hidden sm:block">Pmsalad</span>
        <span className="text-dos-border hidden sm:block">/</span>
        <span className="text-xs font-medium text-dos-text truncate">{breadcrumb}</span>
      </div>

      {/* Right: search + bells + user */}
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

        {/* User */}
        <UserMenu
          currentUserId={currentUserId}
          setCurrentUserId={setCurrentUserId}
          members={members}
          allowImpersonation={allowImpersonation}
          workspaceRoleLabel={isImpersonating ? `Viewing as: ${personaLabel}` : personaLabel}
        />
      </div>
    </header>
  );
}
