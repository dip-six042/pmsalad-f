import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard, Map, CheckSquare, Layout, Users, TrendingUp, Target, Shield,
  ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { MeetingsAIIcon, ApprovalsIcon, EscalationsIcon } from './CustomIcons';
import { useApp } from '../context/AppContext';
import {
  navItemAllowed,
  ALL_WORKSPACE_ROLES,
  ORG_FULL_ACCESS_ROLES,
  LEADERSHIP_WORKSPACE_ROLES,
  isPerWorkspaceOwner,
} from '../lib/workspaceRole';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { clearSession, fetchAuthJSON, API, notifyAuthUserUpdated } from '../lib/apiClient';
import UserAvatar from './UserAvatar';
import { persistBrandingLocal } from '../lib/branding';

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
      { label: 'My Tasks', path: '/execution/tasks', icon: CheckSquare, requiredWorkspaceRoles: ALL },
      { label: 'Map', path: '/execution/map', icon: Map, requiredWorkspaceRoles: ALL },
    ],
  },
  {
    id: 'workflow',
    label: 'Workflow',
    items: [
      { label: 'Meetings AI', path: '/workflow/meetings', icon: MeetingsAIIcon, requiredWorkspaceRoles: ALL, requireMeetingsAIAccess: true },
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
      { label: 'OKR Impact', path: '/intelligence/okr', icon: Target, requiredWorkspaceRoles: LEADERSHIP_WORKSPACE_ROLES },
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

function SectionGroup({ group, location, collapsed, workspaceRole, badgeMap = {}, isOwner = false, meetingsAiEnabled = false }) {
  const visibleItems = group.items.filter((i) => {
    if (!navItemAllowed(workspaceRole, i)) return false;
    if (i.requireWorkspaceOwnership && !isOwner) return false;
    if (i.requireMeetingsAIAccess && !meetingsAiEnabled) return false;
    return true;
  });
  if (visibleItems.length === 0) return null;

  const [open, setOpen] = useState(true);

  if (!group.label) {
    return (
      <div className="mb-1">
        {visibleItems.map((item) => (
          <NavItem key={item.path} item={item} location={location} collapsed={collapsed} badge={badgeMap[item.path]} />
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
            <NavItem key={item.path} item={item} location={location} collapsed={collapsed} badge={badgeMap[item.path]} />
          ))}
        </div>
      )}
    </div>
  );
}

function NavItem({ item, location, collapsed, badge }) {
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
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {badge > 0 && (
        <span
          className={`shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
            active ? 'bg-dos-accent/20 text-dos-accent' : 'bg-dos-surface2 text-dos-muted'
          }`}
        >
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </Link>
  );
}

function WorkspaceNavItem({ project, location, collapsed, isFirst }) {
  const projectId = String(project.id);
  const path = `/execution/kanban?project_id=${projectId}`;
  const [searchParams] = useSearchParams();
  const activeProjectId = searchParams.get('project_id');
  const isKanban = location.pathname === '/execution/kanban';
  const active = isKanban && (activeProjectId === projectId || (!activeProjectId && isFirst));

  const label = project.workspace_name || project.name;
  const emoji = project.workspace_emoji;
  const avatarUrl = project.workspace_avatar_url;
  const color = project.workspace_color || '#6C5CE7';

  return (
    <Link
      to={path}
      title={collapsed ? label : undefined}
      className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-[13px] transition-all ${
        active
          ? 'bg-dos-accent/15 text-dos-accent font-medium border border-dos-accent/20'
          : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
      }`}
    >
      <div
        className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center overflow-hidden text-base leading-none"
        style={{ background: `${color}22`, border: `1px solid ${color}55` }}
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          emoji || '⚙️'
        )}
      </div>
      {!collapsed && (
        <span className="truncate leading-tight flex items-center gap-1.5 min-w-0">
          <span className="truncate">{label}</span>
          {project.workspace_status === 'archived' && (
            <span className="text-[8px] uppercase tracking-wider px-1 py-0.5 rounded bg-dos-muted/20 text-dos-muted shrink-0">
              Archived
            </span>
          )}
        </span>
      )}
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

  const jobTitle = current.job_title && String(current.job_title).trim();
  const profileSubtitle = jobTitle
    || (current.role_type === 'ceo' ? 'Workspace owner' : null)
    || workspaceRoleLabel
    || current.role
    || 'Member';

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
          <UserAvatar userId={currentUserId} name={current.name} size={24} />
          {!collapsed && (
            <>
              <div className="min-w-0 text-left">
                <div className="text-[11px] font-medium text-dos-text truncate leading-tight">{current.name}</div>
                <div className="text-[9px] text-dos-muted truncate leading-tight">
                  {profileSubtitle}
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
  const { data } = useWorkspaceData();
  const queryClient = useQueryClient();
  const logoInputRef = useRef(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoFeedback, setLogoFeedback] = useState(null);
  const companyName = data?.org?.name || 'Workspace';
  const companyLogoSrc = data?.org?.logo_url || null;
  const canEditLogo = workspaceRole === 'Owner' || workspaceRole === 'ceo';
  const companyInitial = (companyName || 'W').trim().charAt(0).toUpperCase();
  const members = data?.team_members || [];

  const myWorkspaces = (data?.projects || []).filter((p) => {
    if (!p.has_workspace) return false;
    // Archived workspaces: only the owner can still see them in sidebar (with an Archived label)
    if (p.workspace_status === 'archived' && p.owner_id !== currentUserId) return false;
    if (p.owner_id === currentUserId) return true;
    const ids = p.workspace_contributor_ids || [];
    return ids.length === 0 || ids.includes(currentUserId);
  });

  const isOwner = isPerWorkspaceOwner(currentUserId, data?.projects || []);
  const meetingsAiEnabled = data?.meetings_ai?.enabled === true;

  const myTasksCount = (data?.tasks || []).filter(
    (n) => n.owner_id === currentUserId && n.status !== 'resolved' && !n.parent_node_id,
  ).length;
  // Match the Approvals page's "Organization queue" — pending approvals or
  // approval gates that are NOT personally assigned to the current user
  // (those live in My Tasks).
  const approvalsCount = (data?.tasks || []).filter((n) => {
    const isApproval =
      n.status === 'pending_approval' ||
      n.type === 'approval_gate' ||
      n.type === 'approval_need';
    if (!isApproval) return false;
    if (n.status === 'resolved') return false;
    return n.owner_id !== currentUserId;
  }).length;
  const escalationsCount = (data?.escalations || []).filter((e) =>
    e?.status !== 'resolved' && e?.status !== 'closed' && e?.status !== 'done'
  ).length;
  const badgeMap = {
    '/execution/tasks': myTasksCount,
    '/workflow/approvals': approvalsCount,
    '/workflow/escalations': escalationsCount,
  };

  async function handleLogoFileChange(e) {
    const file = e.target.files?.[0];
    if (!file || !canEditLogo || uploadingLogo) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const logoDataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!logoDataUrl) return;
      setUploadingLogo(true);
      try {
        await fetchAuthJSON(`${API}/org/branding`, {
          method: 'POST',
          body: JSON.stringify({ logo_data_url: logoDataUrl }),
        });
        persistBrandingLocal({ logoDataUrl, displayName: companyName });
        try {
          const raw = localStorage.getItem('dos_user');
          const parsed = raw ? JSON.parse(raw) : null;
          if (parsed && typeof parsed === 'object') {
            parsed.workspaceBrand = {
              ...(parsed.workspaceBrand || {}),
              name: companyName,
              logo_url: logoDataUrl,
            };
            localStorage.setItem('dos_user', JSON.stringify(parsed));
            notifyAuthUserUpdated();
          }
        } catch {
          // non-blocking: local auth user cache might be unavailable
        }
        void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
        setLogoFeedback({ type: 'success', message: 'Logo updated.' });
      } catch {
        setLogoFeedback({ type: 'error', message: 'Could not update logo. Try again.' });
      } finally {
        setUploadingLogo(false);
        if (logoInputRef.current) logoInputRef.current.value = '';
      }
    };
    reader.readAsDataURL(file);
  }

  function handleLogoTriggerClick(e) {
    if (canEditLogo && !uploadingLogo) return;
    e.preventDefault();
    if (!canEditLogo) {
      setLogoFeedback({ type: 'error', message: 'Only workspace owner or CEO can change logo.' });
      return;
    }
    if (uploadingLogo) {
      setLogoFeedback({ type: 'error', message: 'Logo upload already in progress.' });
    }
  }

  useEffect(() => {
    if (!logoFeedback) return undefined;
    const id = window.setTimeout(() => setLogoFeedback(null), 2800);
    return () => window.clearTimeout(id);
  }, [logoFeedback]);

  return (
    <nav className={`${sidebarCollapsed ? 'w-[3.75rem]' : 'w-64'} min-h-screen bg-dos-surface/95 border-r border-dos-border flex flex-col py-3.5 shrink-0 transition-all duration-200 backdrop-blur-sm`}>
      <input
        ref={logoInputRef}
        id="workspace-logo-upload"
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={handleLogoFileChange}
      />
      {/* Logo — mint tile to match login */}
      <div className={`flex items-center ${sidebarCollapsed ? 'justify-center px-2' : 'gap-2 px-4'} mb-6`}>
        <label
          htmlFor="workspace-logo-upload"
          onClick={handleLogoTriggerClick}
          title={canEditLogo ? 'Change workspace logo' : undefined}
          className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl ${
            canEditLogo ? 'hover:ring-2 hover:ring-dos-accent/45 transition-all' : ''
          } ${uploadingLogo ? 'opacity-70' : ''} ${canEditLogo ? 'cursor-pointer' : 'cursor-not-allowed'}`}
        >
          {companyLogoSrc ? (
            <img src={companyLogoSrc} alt="" className="h-full w-full object-contain" />
          ) : (
            <span className="text-lg font-bold text-dos-accent">{companyInitial}</span>
          )}
        </label>
        {!sidebarCollapsed && (
          <div>
            <div className="text-lg font-semibold text-dos-text leading-tight truncate max-w-[170px]">{companyName}</div>
            {canEditLogo && (
              <div className={`text-[9px] ${
                logoFeedback?.type === 'error'
                  ? 'text-dos-danger'
                  : logoFeedback?.type === 'success'
                    ? 'text-dos-success'
                    : 'text-dos-muted'
              }`}>
                {uploadingLogo ? 'Updating logo…' : (logoFeedback?.message || 'Click logo to change')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Nav */}
      <div className={`flex-1 overflow-y-auto ${sidebarCollapsed ? 'px-1.5' : 'px-2.5'} space-y-0.5`}>
        {NAV.map((group) => (
          <React.Fragment key={group.id}>
            <SectionGroup
              group={group}
              location={location}
              collapsed={sidebarCollapsed}
              workspaceRole={workspaceRole}
              badgeMap={badgeMap}
              isOwner={isOwner}
              meetingsAiEnabled={meetingsAiEnabled}
            />
            {group.id === 'execution' && myWorkspaces.length > 0 && (
              <div className="mb-1">
                {!sidebarCollapsed && (
                  <div className="px-3.5 py-1 text-[11px] text-dos-muted uppercase tracking-[0.12em]">
                    Workspaces
                  </div>
                )}
                {myWorkspaces.map((p, idx) => (
                  <WorkspaceNavItem
                    key={p.id}
                    project={p}
                    location={location}
                    collapsed={sidebarCollapsed}
                    isFirst={idx === 0}
                  />
                ))}
              </div>
            )}
          </React.Fragment>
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
