import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, LayoutDashboard, Map, CheckSquare, Users, BarChart2, BookOpen, TrendingUp, FileText, Settings, Shield, Target } from 'lucide-react';
import { MeetingsAIIcon, ApprovalsIcon, EscalationsIcon } from './CustomIcons';
import { useApp } from '../context/AppContext';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import {
  navItemAllowed,
  ALL_WORKSPACE_ROLES,
  LEADERSHIP_WORKSPACE_ROLES,
  MEETINGS_AI_MANAGERS_ROLES,
  ORG_FULL_ACCESS_ROLES,
} from '../lib/workspaceRole';

const ALL = ALL_WORKSPACE_ROLES;

const NAV_ITEMS = [
  { label: 'Home', path: '/', icon: LayoutDashboard, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Execution Map', path: '/execution/map', icon: Map, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'My Tasks', path: '/execution/tasks', icon: CheckSquare, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Projects', path: '/execution/projects', icon: FileText, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Meetings AI', path: '/workflow/meetings', icon: MeetingsAIIcon, section: 'Navigation', requiredWorkspaceRoles: MEETINGS_AI_MANAGERS_ROLES },
  { label: 'Quarterly Plan', path: '/intelligence/quarterly', icon: Target, section: 'Navigation', requiredWorkspaceRoles: MEETINGS_AI_MANAGERS_ROLES },
  { label: 'Approvals', path: '/workflow/approvals', icon: ApprovalsIcon, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Escalations', path: '/workflow/escalations', icon: EscalationsIcon, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Org Chart', path: '/people/org-chart', icon: Users, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Teams', path: '/people/teams', icon: Users, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'AI Assistant', path: '/intelligence/assistant', icon: BarChart2, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Insights', path: '/intelligence/insights', icon: TrendingUp, section: 'Navigation', requiredWorkspaceRoles: LEADERSHIP_WORKSPACE_ROLES },
  { label: 'OKR Impact', path: '/intelligence/okr', icon: Target, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Wiki Draft', path: '/intelligence/wiki', icon: BookOpen, section: 'Navigation', requiredWorkspaceRoles: ALL },
  { label: 'Audit Log', path: '/governance/audit', icon: Shield, section: 'Navigation', requiredWorkspaceRoles: ORG_FULL_ACCESS_ROLES },
  { label: 'Settings', path: '/system/settings', icon: Settings, section: 'Navigation', requiredWorkspaceRoles: ALL },
];

export default function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen } = useApp();
  const { data } = useWorkspaceData();
  const { workspaceRole } = useWorkspacePersona();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef(null);

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((i) => navItemAllowed(workspaceRole, i)),
    [workspaceRole]
  );

  // Build results
  const nodes = (data?.tasks || []).map((n) => ({
    label: n.title,
    sublabel: `${n.status} · ${n.phase}`,
    path: `/execution/map`,
    section: 'Nodes',
    icon: Map,
    nodeId: n.id,
  }));

  const allItems = [...visibleNav, ...nodes];
  const filtered = query.trim()
    ? allItems.filter((i) => i.label.toLowerCase().includes(query.toLowerCase()) || i.sublabel?.toLowerCase().includes(query.toLowerCase()))
    : visibleNav.slice(0, 8);

  // Group by section
  const grouped = filtered.reduce((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {});

  const flatList = Object.values(grouped).flat();

  useEffect(() => { setSelectedIdx(0); }, [query]);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [commandPaletteOpen]);

  const close = useCallback(() => setCommandPaletteOpen(false), [setCommandPaletteOpen]);

  const selectItem = useCallback((item) => {
    navigate(item.path);
    close();
  }, [navigate, close]);

  useEffect(() => {
    function onKey(e) {
      if (!commandPaletteOpen) return;
      if (e.key === 'Escape') { close(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx((i) => Math.min(i + 1, flatList.length - 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIdx((i) => Math.max(i - 1, 0)); }
      if (e.key === 'Enter' && flatList[selectedIdx]) { selectItem(flatList[selectedIdx]); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandPaletteOpen, close, flatList, selectedIdx, selectItem]);

  if (!commandPaletteOpen) return null;

  let flatIdx = 0;

  return (
    <>
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" onClick={close} />
      <div className="fixed left-1/2 top-[20%] z-50 w-[560px] -translate-x-1/2 bg-dos-surface border border-dos-border rounded-2xl shadow-2xl overflow-hidden">
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-dos-border">
          <Search size={16} className="text-dos-muted shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, nodes, people…"
            className="flex-1 bg-transparent text-dos-text text-sm placeholder:text-dos-muted/60 outline-none"
          />
          <kbd className="text-[10px] text-dos-muted bg-dos-surface2 border border-dos-border px-1.5 py-0.5 rounded font-mono">ESC</kbd>
        </div>

        {/* Results */}
        <div className="max-h-80 overflow-y-auto py-2">
          {flatList.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-dos-muted">No results for "{query}"</div>
          )}
          {Object.entries(grouped).map(([section, items]) => (
            <div key={section}>
              <div className="px-4 py-1.5 text-[10px] text-dos-muted uppercase tracking-wider">{section}</div>
              {items.map((item) => {
                const Icon = item.icon;
                const isSelected = flatIdx === selectedIdx;
                const currentIdx = flatIdx++;
                return (
                  <button
                    key={`${item.path}-${item.label}`}
                    onClick={() => selectItem(item)}
                    onMouseEnter={() => setSelectedIdx(currentIdx)}
                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                      isSelected ? 'bg-dos-accent/15 text-dos-accent' : 'text-dos-text hover:bg-dos-surface2'
                    }`}
                  >
                    <Icon size={14} className={isSelected ? 'text-dos-accent' : 'text-dos-muted'} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{item.label}</div>
                      {item.sublabel && <div className="text-xs text-dos-muted truncate">{item.sublabel}</div>}
                    </div>
                    {isSelected && <span className="text-[10px] text-dos-muted shrink-0">↵ open</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="px-4 py-2.5 border-t border-dos-border flex items-center gap-4 text-[10px] text-dos-muted">
          <span>↑↓ navigate</span>
          <span>↵ open</span>
          <span>ESC close</span>
        </div>
      </div>
    </>
  );
}
