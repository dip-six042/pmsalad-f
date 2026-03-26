import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Map, CheckSquare, Layout, Users, BarChart2, TrendingUp, Target, BookOpen, Shield,
  Settings, ChevronDown, ChevronRight, PanelLeftClose, PanelLeftOpen
} from 'lucide-react';
import { MeetingsAIIcon, ApprovalsIcon, EscalationsIcon } from './CustomIcons';
import { useApp } from '../context/AppContext';
import { PERSONA, navItemAllowed } from '../lib/workspaceRole';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';

const ALL = [PERSONA.SUPER_ADMIN, PERSONA.DEPT_HEAD, PERSONA.EMPLOYEE];
const LEADERS = [PERSONA.SUPER_ADMIN, PERSONA.DEPT_HEAD];

const NAV = [
  {
    id: 'home',
    items: [{ label: 'Home', path: '/', icon: LayoutDashboard, requiredPersonas: ALL }],
  },
  {
    id: 'execution',
    label: 'Execution',
    items: [
      { label: 'Projects', path: '/execution/projects', icon: Layout, requiredPersonas: ALL },
      { label: 'Map', path: '/execution/map', icon: Map, requiredPersonas: ALL },
      { label: 'My Tasks', path: '/execution/tasks', icon: CheckSquare, requiredPersonas: ALL },
    ],
  },
  {
    id: 'workflow',
    label: 'Workflow',
    items: [
      { label: 'Meetings AI', path: '/workflow/meetings', icon: MeetingsAIIcon, requiredPersonas: ALL },
      { label: 'Approvals', path: '/workflow/approvals', icon: ApprovalsIcon, requiredPersonas: ALL },
      { label: 'Escalations', path: '/workflow/escalations', icon: EscalationsIcon, requiredPersonas: ALL },
    ],
  },
  {
    id: 'people',
    label: 'People',
    items: [
      { label: 'Org Chart', path: '/people/org-chart', icon: Users, requiredPersonas: ALL },
    ],
  },
  {
    id: 'intelligence',
    label: 'Intelligence',
    items: [
      { label: 'Insights', path: '/intelligence/insights', icon: TrendingUp, requiredPersonas: LEADERS },
      { label: 'OKR Impact', path: '/intelligence/okr', icon: Target, requiredPersonas: LEADERS },
      { label: 'Wiki Draft', path: '/intelligence/wiki', icon: BookOpen, requiredPersonas: ALL },
    ],
  },
  {
    id: 'governance',
    label: 'Governance',
    items: [
      { label: 'Audit Log', path: '/governance/audit', icon: Shield, requiredPersonas: [PERSONA.SUPER_ADMIN] },
      { label: 'Settings', path: '/system/settings', icon: Settings, requiredPersonas: [PERSONA.SUPER_ADMIN] },
    ],
  },
];

function SectionGroup({ group, location, collapsed, persona }) {
  const visibleItems = group.items.filter((i) => navItemAllowed(persona, i));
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
          className="w-full flex items-center justify-between px-3 py-1.5 text-[10px] text-dos-muted uppercase tracking-wider hover:text-dos-text transition-colors"
        >
          {group.label}
          {open ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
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
      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-all ${
        active
          ? 'bg-dos-accent/15 text-dos-accent font-medium'
          : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
      }`}
    >
      <Icon size={15} className={active ? 'text-dos-accent' : 'text-dos-muted'} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
}

export default function Sidebar() {
  const location = useLocation();
  const { sidebarCollapsed, setSidebarCollapsed } = useApp();
  const { persona } = useWorkspacePersona();

  return (
    <nav className={`${sidebarCollapsed ? 'w-14' : 'w-52'} min-h-screen bg-dos-surface border-r border-dos-border flex flex-col py-3 shrink-0 transition-all duration-200`}>
      {/* Logo */}
      <div className={`flex items-center ${sidebarCollapsed ? 'justify-center px-2' : 'gap-2.5 px-4'} mb-4`}>
        <div className="w-7 h-7 rounded-lg bg-dos-accent flex items-center justify-center text-white text-xs font-bold shrink-0">P</div>
        {!sidebarCollapsed && (
          <div>
            <div className="text-xs font-semibold text-dos-text leading-tight">Pmsalad</div>
            <div className="text-[9px] text-dos-muted leading-tight">Company workspace</div>
          </div>
        )}
      </div>

      {/* Nav */}
      <div className={`flex-1 overflow-y-auto ${sidebarCollapsed ? 'px-1.5' : 'px-2'} space-y-0.5`}>
        {NAV.map((group) => (
          <SectionGroup key={group.id} group={group} location={location} collapsed={sidebarCollapsed} persona={persona} />
        ))}
      </div>

      {/* Collapse toggle */}
      <div className={`${sidebarCollapsed ? 'px-2 flex justify-center' : 'px-3'} pt-3 border-t border-dos-border`}>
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
