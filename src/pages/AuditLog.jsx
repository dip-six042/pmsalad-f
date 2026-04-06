import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Shield, Search } from 'lucide-react';
import { useWorkspaceData, API } from '../data/useWorkspaceData';
import { PageHeader } from '../components/SharedComponents';
import { useApp } from '../context/AppContext';
import { authFetch, getAccessToken } from '../lib/apiClient';

async function fetchApprovalAuditEvents(currentUserId) {
  const res = await authFetch(
    `${API}/approvals/audit-events?requesting_user=${encodeURIComponent(currentUserId)}`,
  );
  if (res.status === 403) {
    return { audit_events: [], ceoOnly: true };
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Failed to load approval audit');
  }
  const json = await res.json().catch(() => ({}));
  return { audit_events: json.audit_events || [], ceoOnly: false };
}

async function fetchOrgAuditEvents() {
  const res = await authFetch(`${API}/org/audit-events`);
  if (res.status === 403) {
    return { audit_events: [], orgForbidden: true };
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || err.error || 'Failed to load org audit');
  }
  const json = await res.json().catch(() => ({}));
  return { audit_events: json.audit_events || [], orgForbidden: false };
}

function mapApprovalAuditToRow(e, nodes) {
  const node = nodes.find((n) => n.id === e.node_id);
  const nodeTitle = node?.title || e.node_id;
  const detail = e.details != null && e.details !== '' ? String(e.details) : '';
  const target = detail ? `${nodeTitle} · ${detail}` : nodeTitle;
  return {
    id: e.id,
    action: `approval.${e.event_type}`,
    actor: e.actor_name || e.actor_id || 'Unknown',
    target: target.length > 220 ? `${target.slice(0, 217)}…` : target,
    targetId: e.node_id,
    ts: e.timestamp,
    category: 'approval',
  };
}

function mapOrgAuditToRow(e) {
  let category = 'org';
  const a = String(e.action || '');
  if (a.startsWith('task.')) category = 'task';
  else if (a.startsWith('project.')) category = 'project';
  else if (a.startsWith('org.member') || a.startsWith('auth.')) category = 'member';
  const target = [e.resource_type, e.resource_id, e.details].filter(Boolean).join(' · ') || e.details || '—';
  return {
    id: e.id,
    action: e.action,
    actor: e.actor_name || e.actor_id || 'System',
    target: target.length > 220 ? `${target.slice(0, 217)}…` : target,
    targetId: e.resource_id,
    ts: e.timestamp,
    category,
  };
}

const CATEGORY_CONFIG = {
  task:       { color: 'text-dos-blue',    bg: 'bg-dos-blue/10',    label: 'Task' },
  project:    { color: 'text-dos-success', bg: 'bg-dos-success/10', label: 'Project' },
  member:     { color: 'text-indigo-400',  bg: 'bg-indigo-500/10',  label: 'Member' },
  org:        { color: 'text-dos-muted',   bg: 'bg-dos-surface2',   label: 'Org' },
  execution:  { color: 'text-dos-blue',    bg: 'bg-dos-blue/10',    label: 'Execution' },
  alert:      { color: 'text-dos-danger',  bg: 'bg-dos-danger/10',  label: 'Alert' },
  ai:         { color: 'text-dos-accent',  bg: 'bg-dos-accent/10',  label: 'AI' },
  approval:   { color: 'text-dos-warning', bg: 'bg-dos-warning/10', label: 'Approval' },
};

function AuditRow({ entry }) {
  const cfg = CATEGORY_CONFIG[entry.category] || { color: 'text-dos-muted', bg: 'bg-dos-muted/10', label: 'Event' };
  const ts = new Date(entry.ts);
  const timeStr = ts.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="flex items-center gap-4 px-5 py-3 border-b border-dos-border hover:bg-dos-surface2/30 transition-colors">
      <div className="text-[10px] text-dos-muted font-mono w-32 shrink-0">{timeStr}</div>
      <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono shrink-0 max-w-[14rem] truncate ${cfg.color} ${cfg.bg}`} title={entry.action}>
        {entry.action}
      </span>
      <div className="flex-1 min-w-0">
        <span className="text-xs text-dos-text truncate block" title={entry.target}>{entry.target}</span>
      </div>
      <div className="text-xs text-dos-muted shrink-0 hidden md:block max-w-[8rem] truncate" title={entry.actor}>{entry.actor}</div>
      <span className={`text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${cfg.color} ${cfg.bg}`}>{cfg.label}</span>
    </div>
  );
}

export default function AuditLog() {
  const { data } = useWorkspaceData();
  const { currentUserId } = useApp();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const nodes = data?.tasks || [];

  const { data: approvalAuditResult, isLoading: approvalLoading, isError: approvalError } = useQuery({
    queryKey: ['approvals-audit-events', currentUserId],
    queryFn: () => fetchApprovalAuditEvents(currentUserId),
    enabled: !!currentUserId && !!getAccessToken(),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });

  const { data: orgAuditResult, isLoading: orgLoading, isError: orgError } = useQuery({
    queryKey: ['org-audit-events', currentUserId],
    queryFn: fetchOrgAuditEvents,
    enabled: !!currentUserId && !!getAccessToken(),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });

  const log = useMemo(() => {
    const rawApproval = approvalAuditResult?.audit_events || [];
    const approvalRows = rawApproval.map((e) => mapApprovalAuditToRow(e, nodes));
    const rawOrg = orgAuditResult?.audit_events || [];
    const orgRows = rawOrg.map(mapOrgAuditToRow);
    return [...orgRows, ...approvalRows].sort((a, b) => new Date(b.ts) - new Date(a.ts));
  }, [nodes, approvalAuditResult?.audit_events, orgAuditResult?.audit_events]);

  const ceoOnly = approvalAuditResult?.ceoOnly === true;
  const orgForbidden = orgAuditResult?.orgForbidden === true;
  const liveApprovalCount = (approvalAuditResult?.audit_events || []).length;
  const liveOrgCount = (orgAuditResult?.audit_events || []).length;

  let filtered = log;
  if (categoryFilter !== 'all') filtered = filtered.filter((e) => e.category === categoryFilter);
  if (search.trim()) {
    const q = search.toLowerCase();
    filtered = filtered.filter((e) =>
      e.action.toLowerCase().includes(q) ||
      e.target.toLowerCase().includes(q) ||
      e.actor.toLowerCase().includes(q)
    );
  }

  const subtitleParts = [
    `${log.length} events`,
    liveOrgCount > 0 ? `${liveOrgCount} workspace` : null,
    liveApprovalCount > 0 ? `${liveApprovalCount} approval` : null,
    approvalLoading || orgLoading ? 'loading…' : null,
  ].filter(Boolean);

  const categoryTabs = ['all', 'task', 'project', 'member', 'org', 'approval'];

  return (
    <div className="min-h-screen bg-dos-bg w-full max-w-none min-w-0">
      <PageHeader
        title="Audit Log"
        subtitle={subtitleParts.join(' · ')}
      >
        <Shield size={16} className="text-dos-accent" />
      </PageHeader>

      {ceoOnly && (
        <div className="mx-6 lg:mx-8 mt-2 rounded-lg border border-dos-warning/25 bg-dos-warning/10 px-3 py-2 text-[11px] text-dos-text">
          Document-approval audit is restricted to the organization CEO. Other events may still appear below.
        </div>
      )}
      {orgForbidden && (
        <div className="mx-6 lg:mx-8 mt-2 rounded-lg border border-dos-border bg-dos-surface2/50 px-3 py-2 text-[11px] text-dos-muted">
          Workspace activity log is restricted to organization administrators.
        </div>
      )}
      {(approvalError || orgError) && (
        <div className="mx-6 lg:mx-8 mt-2 rounded-lg border border-dos-danger/25 bg-dos-danger/10 px-3 py-2 text-[11px] text-dos-danger">
          Could not load all audit sources. Try again later.
        </div>
      )}

      <div className="flex items-center gap-3 px-6 lg:px-8 py-3 border-b border-dos-border w-full max-w-none min-w-0 flex-wrap">
        <div className="flex-1 flex items-center gap-2 px-3 py-2 bg-dos-surface2 border border-dos-border rounded-lg min-w-[12rem]">
          <Search size={13} className="text-dos-muted shrink-0" />
          <input
            type="text"
            placeholder="Search events, actors, targets…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 min-w-0 bg-transparent text-xs text-dos-text placeholder:text-dos-muted/60 outline-none"
          />
        </div>
        <div className="flex gap-1 flex-wrap">
          {categoryTabs.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-all ${
                categoryFilter === cat ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="px-6 lg:px-8 pb-8 w-full max-w-none min-w-0">
        <div className="bg-dos-surface border border-dos-border rounded-xl overflow-hidden w-full max-w-none min-w-0">
        <div className="flex items-center gap-4 px-5 py-2.5 bg-dos-surface2/30 border-b border-dos-border">
          <div className="w-32 text-[10px] text-dos-muted uppercase tracking-wider">Time</div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider w-40">Action</div>
          <div className="flex-1 text-[10px] text-dos-muted uppercase tracking-wider">Target</div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider w-28 hidden md:block">Actor</div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider w-20">Category</div>
        </div>
        {filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-dos-muted">No matching events</div>
        ) : (
          filtered.map((entry) => <AuditRow key={entry.id} entry={entry} />)
        )}
        </div>
      </div>
    </div>
  );
}
