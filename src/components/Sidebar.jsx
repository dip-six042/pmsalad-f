import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Map, CheckSquare, Layout, Users, BarChart2, TrendingUp, Target, BookOpen, Shield,
  Settings, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen, Zap
} from 'lucide-react';
import { MeetingsAIIcon, ApprovalsIcon, EscalationsIcon } from './CustomIcons';
import { useApp } from '../context/AppContext';
import { navItemAllowed, ALL_WORKSPACE_ROLES, ORG_FULL_ACCESS_ROLES } from '../lib/workspaceRole';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { useDummyData } from '../data/useDummyData';
import { clearSession } from '../lib/apiClient';

const ALL = ALL_WORKSPACE_ROLES;

const NAV = [
  {
    id: 'home',
    items: [{ label: 'Home', path: '/', icon: LayoutDashboard, requiredWorkspaceRoles: ALL }],
  },
  {
    id: 'execution',
    label: 'Execution',
    items: [
      { label: 'Projects', path: '/execution/projects', icon: Layout, requiredWorkspaceRoles: ALL },
      { label: 'Map', path: '/execution/map', icon: Map, requiredWorkspaceRoles: ALL },
      { label: 'My Tasks', path: '/execution/tasks', icon: CheckSquare, requiredWorkspaceRoles: ALL },
    ],
  },
  {
    id: 'workflow',
    label: 'Workflow',
    items: [
      { label: 'Meetings AI', path: '/workflow/meetings', icon: MeetingsAIIcon, requiredWorkspaceRoles: ALL },
      { label: 'Approvals', path: '/workflow/approvals', icon: ApprovalsIcon, requiredWorkspaceRoles: ALL },
      { label: 'Escalations', path: '/workflow/escalations', icon: EscalationsIcon, requiredWorkspaceRoles: ALL },
    ],
  },
  {
    id: 'people',
    label: 'People',
    items: [
      { label: 'Org Chart', path: '/people/org-chart', icon: Users, requiredWorkspaceRoles: ALL },
    ],
  },
  {
    id: 'intelligence',
    label: 'Intelligence',
    items: [
      { label: 'Insights', path: '/intelligence/insights', icon: TrendingUp, requiredWorkspaceRoles: ORG_FULL_ACCESS_ROLES },
      { label: 'OKR Impact', path: '/intelligence/okr', icon: Target, requiredWorkspaceRoles: ALL },
      { label: 'Wiki Draft', path: '/intelligence/wiki', icon: BookOpen, requiredWorkspaceRoles: ALL },
    ],
  },
  {
    id: 'governance',
    label: 'Governance',
    items: [
      { label: 'Audit Log', path: '/governance/audit', icon: Shield, requiredWorkspaceRoles: ORG_FULL_ACCESS_ROLES },
    ],
  },
];

function SectionGroup({ group, location, collapsed, workspaceRole }) {
  const visibleItems = group.items.filter((i) => navItemAllowed(workspaceRole, i));
  if (visibleItems.length === 0) return null;

  const [open, setOpen] = useState(true);

  if (!group.label) {
    return (
      <div className="mb-1">
        {visibleItems.map((item) => (
          <NavItem key={item.path} item={item} location={location} collapsed={collapsed} />
        ))}
      </div>
    );
  }

  return (
    <div className="mb-1">
      {!collapsed && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full flex items-center justify-between px-3.5 py-1.5 text-[12px] text-dos-muted uppercase tracking-[0.12em] hover:text-dos-text transition-colors"
        >
          {group.label}
          {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        </button>
      )}
      {(collapsed || open) && (
        <div>
          {visibleItems.map((item) => (
            <NavItem key={item.path} item={item} location={location} collapsed={collapsed} />
          ))}
        </div>
      )}
    </div>
  );
}

function NavItem({ item, location, collapsed }) {
  const active = location.pathname === item.path || (item.path !== '/' && location.pathname.startsWith(item.path));
  const Icon = item.icon;

  return (
    <Link
      to={item.path}
      title={collapsed ? item.label : undefined}
      className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-[15px] transition-all ${
        active
          ? 'bg-gradient-to-r from-dos-accent/20 via-dos-accent2/16 to-dos-accent/10 text-dos-text font-semibold border border-dos-accent/25 shadow-[0_10px_24px_rgb(77_100_131/0.14)]'
          : 'text-dos-muted hover:text-dos-text hover:bg-gradient-to-r hover:from-dos-surface2 hover:to-dos-accent2/10'
      }`}
    >
      <Icon size={18} className={active ? 'text-dos-accent' : 'text-dos-muted'} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

function SidebarProfile({ currentUserId, members, workspaceRoleLabel, collapsed }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  const current = members.find((m) => m.id === currentUserId) || members[0];

  useEffect(() => {
    function onClick(e) {
      if (!ref.current?.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  function logout() {
    clearSession();
    setOpen(false);
    navigate('/login');
  }

  function goToSettings() {
    setOpen(false);
    navigate('/system/settings');
  }

  if (!current) return null;

  const initials = (current.name || '?')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

  return (
    <div className={`relative ${collapsed ? 'px-2 flex justify-center' : 'px-3'} pt-3 border-t border-dos-border`} ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-full rounded-lg border border-dos-border bg-dos-surface2/70 transition hover:border-dos-accent/35 ${
          collapsed ? 'h-8 w-8 p-0 flex items-center justify-center' : 'px-2 py-2'
        }`}
        title={collapsed ? current.name : undefined}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-full bg-dos-accent/20 border border-dos-accent/30 flex items-center justify-center text-[10px] font-semibold text-dos-accent">
            {initials}
          </div>
          {!collapsed && (
            <>
              <div className="min-w-0 text-left">
                <div className="text-[11px] font-medium text-dos-text truncate leading-tight">{current.name}</div>
                <div className="text-[9px] text-dos-muted truncate leading-tight">
                  {workspaceRoleLabel || current.job_title || current.role || 'Member'}
                </div>
              </div>
              <ChevronDown size={12} className="ml-auto text-dos-muted shrink-0" />
            </>
          )}
        </div>
      </button>

      {open && (
        <div
          className={`absolute z-50 mt-1.5 w-44 rounded-xl border border-dos-border bg-dos-surface shadow-xl py-1 ${
            collapsed ? 'left-12 bottom-2' : 'left-3 bottom-11'
          }`}
        >
          <button
            type="button"
            onClick={goToSettings}
            className="w-full px-3 py-2 text-left text-xs text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={logout}
            className="w-full px-3 py-2 text-left text-xs text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
          >
            Log out
          </button>
        </div>
      )}
    </div>
  );
}

export default function Sidebar() {
  const location = useLocation();
  const { sidebarCollapsed, setSidebarCollapsed, currentUserId } = useApp();
  const { workspaceRole, workspaceRoleLabel } = useWorkspacePersona();
  const { data } = useDummyData();
  const companyName = data?.org?.name || 'Workspace';
  const companyLogoSrc = data?.org?.logo_url || null;
  const companyInitial = (companyName || 'W').trim().charAt(0).toUpperCase();
  const members = data?.team_members || [];

  return (
    <nav className={`${sidebarCollapsed ? 'w-[3.75rem]' : 'w-64'} min-h-screen bg-dos-surface/95 border-r border-dos-border flex flex-col py-3.5 shrink-0 transition-all duration-200 backdrop-blur-sm`}>
      {/* Logo — mint tile to match login */}
      <div className={`flex items-center ${sidebarCollapsed ? 'justify-center px-2' : 'gap-2 px-4'} mb-6`}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg">
          {companyLogoSrc ? (
            <img src={companyLogoSrc} alt="" className="h-full w-full object-contain" />
          ) : (
            <span className="text-lg font-bold text-dos-accent">{companyInitial}</span>
          )}
        </div>
        {!sidebarCollapsed && (
          <div>
            <div className="text-lg font-semibold text-dos-text leading-tight truncate max-w-[170px]">{companyName}</div>
          </div>
        )}
      </div>

      {/* Nav */}
      <div className={`flex-1 overflow-y-auto ${sidebarCollapsed ? 'px-1.5' : 'px-2.5'} space-y-0.5`}>
        {NAV.map((group) => (
          <SectionGroup key={group.id} group={group} location={location} collapsed={sidebarCollapsed} workspaceRole={workspaceRole} />
        ))}
      </div>

      <SidebarProfile
        currentUserId={currentUserId}
        members={members}
        workspaceRoleLabel={workspaceRoleLabel}
        collapsed={sidebarCollapsed}
      />

      {/* Collapse toggle */}
      <div className={`${sidebarCollapsed ? 'px-2 flex justify-center' : 'px-3'} pt-3`}>
        <button
          type="button"
          onClick={() => setSidebarCollapsed((v) => !v)}
          className="flex items-center justify-center w-7 h-7 rounded-md hover:bg-dos-surface2 text-dos-muted hover:text-dos-text transition-all"
          title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />}
        </button>
      </div>
    </nav>
  );
}
