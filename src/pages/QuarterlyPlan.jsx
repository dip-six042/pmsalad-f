// ============================================================================
// QuarterlyPlan — PAYINS-style NCTs table + Gantt timeline
//
// PM or team lead sets quarterly commitments at the start of the quarter.
// Types: launch_it | think_it | learn_it (from PAYINS squad structure)
// Auto-derives Gantt timeline from actual sprint + ticket data.
// Replaces the Q4 NCTs spreadsheet and Q4 Dev Plan Gantt.
// ============================================================================
import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Rocket, Lightbulb, BookOpen, Target, ChevronDown, ChevronRight,
  Calendar, User, Trash2, Edit2, X, Check, BarChart2, AlertTriangle,
  CheckCircle, Clock, Link2, ExternalLink, RefreshCw,
} from 'lucide-react';
import { useWorkspaceData, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import UserAvatar from '../components/UserAvatar';

// ── Constants ──────────────────────────────────────────────────────────────
const COMMIT_TYPES = {
  launch_it: { label: 'Launch It', icon: Rocket, color: 'text-dos-accent', bg: 'bg-dos-accent/10', border: 'border-dos-accent/30' },
  think_it:  { label: 'Think It',  icon: Lightbulb, color: 'text-dos-warning', bg: 'bg-dos-warning/10', border: 'border-dos-warning/30' },
  learn_it:  { label: 'Learn It',  icon: BookOpen, color: 'text-dos-success', bg: 'bg-dos-success/10', border: 'border-dos-success/30' },
};

const STATUS_CONFIG = {
  on_track:    { label: 'On Track',    color: 'text-dos-success', bg: 'bg-dos-success/10' },
  at_risk:     { label: 'At Risk',     color: 'text-dos-warning', bg: 'bg-dos-warning/10' },
  behind:      { label: 'Behind',      color: 'text-dos-danger',  bg: 'bg-dos-danger/10' },
  not_started: { label: 'Not Started', color: 'text-dos-muted',   bg: 'bg-dos-surface2' },
  done:        { label: 'Done',        color: 'text-dos-success', bg: 'bg-dos-success/10' },
};

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];

// ── Helpers ────────────────────────────────────────────────────────────────
function TypeBadge({ type }) {
  const cfg = COMMIT_TYPES[type] || COMMIT_TYPES.launch_it;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${cfg.color} ${cfg.bg} ${cfg.border}`}>
      <Icon size={10} />
      {cfg.label}
    </span>
  );
}

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.not_started;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${cfg.color} ${cfg.bg}`}>
      {cfg.label}
    </span>
  );
}

// ── Create Plan Modal ──────────────────────────────────────────────────────
function CreatePlanModal({ members, projects, currentUserId, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [quarter, setQuarter] = useState('Q2');
  const [year, setYear] = useState(new Date().getFullYear());
  const [teamOwnerId, setTeamOwnerId] = useState(currentUserId || '');
  const [projectId, setProjectId] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetchAuthJSON(`${API}/quarterly-plans`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(), quarter, year: Number(year),
          team_owner_id: teamOwnerId || null,
          project_id: projectId || null,
          created_by: currentUserId,
          commitments: [],
        }),
      });
      onCreated(res.plan);
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-dos-surface border border-dos-border rounded-xl shadow-2xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-dos-text">New Quarterly Plan</h2>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-dos-surface2 text-dos-muted"><X size={14} /></button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs text-dos-muted mb-1">Plan Name</label>
            <input
              className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text placeholder-dos-muted focus:outline-none focus:border-dos-accent"
              placeholder="e.g. Q2 2026 Engineering Commitments"
              value={name} onChange={(e) => setName(e.target.value)} required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-dos-muted mb-1">Quarter</label>
              <select className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text focus:outline-none focus:border-dos-accent" value={quarter} onChange={(e) => setQuarter(e.target.value)}>
                {QUARTERS.map((q) => <option key={q} value={q}>{q}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-dos-muted mb-1">Year</label>
              <input type="number" className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text focus:outline-none focus:border-dos-accent" value={year} onChange={(e) => setYear(e.target.value)} min="2024" max="2030" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-dos-muted mb-1">Team Owner</label>
            <select className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text focus:outline-none focus:border-dos-accent" value={teamOwnerId} onChange={(e) => setTeamOwnerId(e.target.value)}>
              <option value="">— Select Owner —</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.job_title})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-dos-muted mb-1">Linked Project (optional)</label>
            <select className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text focus:outline-none focus:border-dos-accent" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">— Org-wide —</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs text-dos-muted hover:text-dos-text bg-dos-surface2 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-1.5 text-xs font-medium bg-dos-accent text-white rounded-lg hover:opacity-90 disabled:opacity-50">
              {saving ? 'Creating…' : 'Create Plan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Add Commitment Modal ───────────────────────────────────────────────────
function AddCommitmentModal({ members, nodes, onClose, onAdd }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('launch_it');
  const [kpi, setKpi] = useState('');
  const [baseline, setBaseline] = useState('');
  const [driId, setDriId] = useState('');
  const [linkedNodeIds, setLinkedNodeIds] = useState([]);
  const [status, setStatus] = useState('not_started');

  function toggleNode(id) {
    setLinkedNodeIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  }

  function submit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    onAdd({
      id: `commit_${Date.now()}`,
      name: name.trim(), type, kpi, baseline,
      dri_id: driId || null,
      linked_node_ids: linkedNodeIds,
      status,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-dos-surface border border-dos-border rounded-xl shadow-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-dos-text">Add Commitment</h2>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-dos-surface2 text-dos-muted"><X size={14} /></button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs text-dos-muted mb-1">Commitment Name</label>
            <input className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text placeholder-dos-muted focus:outline-none focus:border-dos-accent" placeholder="e.g. API Gateway Refactor" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div>
            <label className="block text-xs text-dos-muted mb-1">Type</label>
            <div className="flex gap-2">
              {Object.entries(COMMIT_TYPES).map(([k, v]) => {
                const Icon = v.icon;
                return (
                  <button type="button" key={k} onClick={() => setType(k)}
                    className={`flex-1 flex flex-col items-center gap-1 py-2 rounded-lg border text-xs font-medium transition-all ${type === k ? `${v.bg} ${v.border} ${v.color}` : 'border-dos-border text-dos-muted hover:bg-dos-surface2'}`}>
                    <Icon size={14} />
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <label className="block text-xs text-dos-muted mb-1">KPI / Success Metric</label>
            <textarea className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text placeholder-dos-muted focus:outline-none focus:border-dos-accent resize-none" rows={2} placeholder="e.g. API latency reduced by 40%, zero downtime migration" value={kpi} onChange={(e) => setKpi(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-dos-muted mb-1">Baseline</label>
            <input className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text placeholder-dos-muted focus:outline-none focus:border-dos-accent" placeholder="e.g. Avg 340ms p99, legacy gateway" value={baseline} onChange={(e) => setBaseline(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-dos-muted mb-1">DRI</label>
              <select className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text focus:outline-none focus:border-dos-accent" value={driId} onChange={(e) => setDriId(e.target.value)}>
                <option value="">— None —</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-dos-muted mb-1">Status</label>
              <select className="w-full px-3 py-2 text-sm bg-dos-surface2 border border-dos-border rounded-lg text-dos-text focus:outline-none focus:border-dos-accent" value={status} onChange={(e) => setStatus(e.target.value)}>
                {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>
          {nodes.length > 0 && (
            <div>
              <label className="block text-xs text-dos-muted mb-1">Link Tickets</label>
              <div className="max-h-32 overflow-y-auto border border-dos-border rounded-lg divide-y divide-dos-border">
                {nodes.slice(0, 30).map((n) => (
                  <label key={n.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-dos-surface2 cursor-pointer">
                    <input type="checkbox" checked={linkedNodeIds.includes(n.id)} onChange={() => toggleNode(n.id)} className="rounded accent-dos-accent" />
                    <span className="text-xs text-dos-muted font-mono">{n.ticket_id || n.id.slice(0, 8)}</span>
                    <span className="text-xs text-dos-text truncate">{n.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs text-dos-muted hover:text-dos-text bg-dos-surface2 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-1.5 text-xs font-medium bg-dos-accent text-white rounded-lg hover:opacity-90">Add Commitment</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Commitment Row ─────────────────────────────────────────────────────────
function CommitmentRow({ commitment, members, nodes, plan, onUpdate, onDelete }) {
  const [expanded, setExpanded] = useState(false);
  const dri = members.find((m) => m.id === commitment.dri_id);
  const linkedNodes = (commitment.linked_node_ids || []).map((id) => nodes.find((n) => n.id === id)).filter(Boolean);

  const resolvedCount = linkedNodes.filter((n) => n.status === 'resolved' || n.workflow_status === 'done').length;
  const pct = linkedNodes.length > 0 ? Math.round((resolvedCount / linkedNodes.length) * 100) : 0;

  return (
    <>
      <tr className="border-b border-dos-border hover:bg-dos-surface2/50 transition-colors group">
        <td className="px-4 py-3">
          <button type="button" onClick={() => setExpanded((v) => !v)} className="flex items-center gap-2 text-left w-full">
            {expanded ? <ChevronDown size={12} className="text-dos-muted shrink-0" /> : <ChevronRight size={12} className="text-dos-muted shrink-0" />}
            <span className="text-sm text-dos-text font-medium">{commitment.name}</span>
          </button>
        </td>
        <td className="px-4 py-3"><TypeBadge type={commitment.type} /></td>
        <td className="px-4 py-3 max-w-xs">
          <p className="text-xs text-dos-text leading-relaxed">{commitment.kpi || <span className="text-dos-muted italic">No KPI set</span>}</p>
          {commitment.baseline && <p className="text-xs text-dos-muted mt-0.5">Baseline: {commitment.baseline}</p>}
        </td>
        <td className="px-4 py-3">
          {dri ? (
            <div className="flex items-center gap-1.5">
              <UserAvatar userId={dri.id} name={dri.name} size={18} />
              <span className="text-xs text-dos-text">{dri.name}</span>
            </div>
          ) : <span className="text-xs text-dos-muted">—</span>}
        </td>
        <td className="px-4 py-3">
          {linkedNodes.length > 0 ? (
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-dos-surface2 rounded-full overflow-hidden h-1.5 min-w-[60px]">
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: pct >= 80 ? '#22C55E' : pct >= 50 ? '#F59E0B' : '#EF4444' }} />
              </div>
              <span className="text-xs text-dos-muted whitespace-nowrap">{resolvedCount}/{linkedNodes.length}</span>
            </div>
          ) : <span className="text-xs text-dos-muted">No tickets linked</span>}
        </td>
        <td className="px-4 py-3">
          <select
            value={commitment.status || 'not_started'}
            onChange={(e) => onUpdate({ ...commitment, status: e.target.value })}
            className="text-xs bg-transparent border-none outline-none text-dos-muted cursor-pointer"
          >
            {Object.entries(STATUS_CONFIG).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </td>
        <td className="px-4 py-3">
          <button type="button" onClick={() => onDelete(commitment.id)} className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-dos-danger/10 text-dos-muted hover:text-dos-danger transition-all">
            <Trash2 size={12} />
          </button>
        </td>
      </tr>
      {expanded && (
        <tr className="border-b border-dos-border bg-dos-surface2/30">
          <td colSpan={7} className="px-8 py-3">
            {linkedNodes.length > 0 ? (
              <div className="space-y-1">
                <p className="text-xs text-dos-muted font-medium mb-2">Linked Tickets ({linkedNodes.length})</p>
                {linkedNodes.map((n) => (
                  <div key={n.id} className="flex items-center gap-3 py-1">
                    <span className="text-xs font-mono text-dos-muted w-16 shrink-0">{n.ticket_id || '—'}</span>
                    <span className="text-xs text-dos-text">{n.title}</span>
                    <span className={`ml-auto text-xs px-1.5 py-0.5 rounded-full ${n.status === 'resolved' || n.workflow_status === 'done' ? 'bg-dos-success/10 text-dos-success' : n.status === 'blocked' ? 'bg-dos-danger/10 text-dos-danger' : 'bg-dos-surface2 text-dos-muted'}`}>
                      {n.workflow_status || n.status}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-dos-muted italic">No tickets linked to this commitment yet.</p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

// ── Gantt Timeline ─────────────────────────────────────────────────────────
function GanttTimeline({ planId }) {
  const { data, isLoading } = useQuery({
    queryKey: ['quarterly-timeline', planId],
    queryFn: async () => {
      const res = await fetchAuthJSON(`${API}/quarterly-plans/${planId}/timeline`);
      return res;
    },
    enabled: !!planId,
  });

  if (isLoading) return <div className="py-8 text-center text-dos-muted text-sm">Loading timeline…</div>;
  if (!data?.timeline?.length) return <div className="py-8 text-center text-dos-muted text-sm">No DRI assignments with due dates found.</div>;

  const qStart = new Date(data.quarter_start);
  const qEnd = new Date(data.quarter_end);
  const totalMs = qEnd - qStart;

  function positionPct(dateStr) {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    return Math.min(100, Math.max(0, ((d - qStart) / totalMs) * 100));
  }

  // Month labels for x-axis
  const monthLabels = [];
  const cur = new Date(qStart);
  while (cur <= qEnd) {
    monthLabels.push({ label: cur.toLocaleString('default', { month: 'short' }), pct: positionPct(cur.toISOString()) });
    cur.setMonth(cur.getMonth() + 1);
  }

  const today = new Date();
  const todayPct = positionPct(today.toISOString());

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[700px]">
        {/* Header */}
        <div className="flex items-center mb-3 pl-36">
          <div className="relative flex-1 h-5">
            {monthLabels.map((m) => (
              <span key={m.label} className="absolute text-xs text-dos-muted" style={{ left: `${m.pct}%`, transform: 'translateX(-50%)' }}>{m.label}</span>
            ))}
          </div>
        </div>
        {/* Today line */}
        <div className="relative">
          {data.timeline.map((dri) => (
            <div key={dri.dri_id} className="flex items-center gap-3 mb-3">
              {/* DRI label */}
              <div className="w-36 shrink-0 flex items-center gap-2">
                <UserAvatar userId={dri.dri_id} name={dri.dri_name} size={20} />
                <div>
                  <p className="text-xs font-medium text-dos-text truncate">{dri.dri_name}</p>
                  <p className="text-[10px] text-dos-muted truncate">{dri.dri_title}</p>
                </div>
              </div>
              {/* Timeline track */}
              <div className="relative flex-1 h-8 bg-dos-surface2 rounded-lg overflow-hidden">
                {/* Today marker */}
                {todayPct >= 0 && todayPct <= 100 && (
                  <div className="absolute top-0 bottom-0 w-px bg-dos-accent/60 z-10" style={{ left: `${todayPct}%` }} />
                )}
                {/* Assignment bars */}
                {dri.assignments.map((a) => {
                  const endPct = positionPct(a.due_date);
                  const startPct = a.created_at ? positionPct(a.created_at) : Math.max(0, endPct - 8);
                  if (endPct === null) return null;
                  const isDone = a.status === 'resolved' || a.workflow_status === 'done';
                  const isBlocked = a.status === 'blocked';
                  const barColor = isDone ? '#22C55E' : isBlocked ? '#EF4444' : '#6C5CE7';
                  return (
                    <div key={a.id}
                      title={`${a.ticket_id || ''} ${a.title} — due ${a.due_date}`}
                      className="absolute top-1 bottom-1 rounded cursor-pointer hover:opacity-80 transition-opacity"
                      style={{ left: `${startPct}%`, width: `${Math.max(2, endPct - startPct)}%`, backgroundColor: barColor, opacity: 0.75 }}
                    />
                  );
                })}
              </div>
              <span className="text-xs text-dos-muted w-12 text-right shrink-0">{dri.assignments.length} tasks</span>
            </div>
          ))}
        </div>
        {/* Legend */}
        <div className="flex items-center gap-4 mt-4 pl-36 text-xs text-dos-muted">
          <span className="flex items-center gap-1"><span className="w-3 h-2 rounded inline-block bg-dos-accent/70" /> In Progress</span>
          <span className="flex items-center gap-1"><span className="w-3 h-2 rounded inline-block bg-dos-success/70" /> Done</span>
          <span className="flex items-center gap-1"><span className="w-3 h-2 rounded inline-block bg-dos-danger/70" /> Blocked</span>
          <span className="flex items-center gap-1"><span className="w-0.5 h-3 rounded inline-block bg-dos-accent/70" /> Today</span>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
export default function QuarterlyPlan() {
  const { currentUser } = useApp();
  const qc = useQueryClient();
  const { data: bootstrap } = useWorkspaceData();

  const members = bootstrap?.team_members || [];
  const projects = bootstrap?.projects || [];
  const allNodes = bootstrap?.tasks || [];
  const allPlans = bootstrap?.quarterly_plans || [];

  const [activePlanId, setActivePlanId] = useState(null);
  const [view, setView] = useState('table'); // 'table' | 'gantt'
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAddCommit, setShowAddCommit] = useState(false);
  const [saving, setSaving] = useState(false);

  // Default to first plan
  useEffect(() => {
    if (!activePlanId && allPlans.length > 0) setActivePlanId(allPlans[0].id);
  }, [allPlans, activePlanId]);

  const activePlan = allPlans.find((p) => p.id === activePlanId) || null;
  const commitments = activePlan?.commitments || [];

  const owner = members.find((m) => m.id === activePlan?.team_owner_id);
  const project = projects.find((p) => p.id === activePlan?.project_id);

  // Summary stats
  const stats = useMemo(() => {
    if (!commitments.length) return { total: 0, onTrack: 0, atRisk: 0, behind: 0, done: 0 };
    return {
      total: commitments.length,
      onTrack: commitments.filter((c) => c.status === 'on_track').length,
      atRisk: commitments.filter((c) => c.status === 'at_risk').length,
      behind: commitments.filter((c) => c.status === 'behind').length,
      done: commitments.filter((c) => c.status === 'done').length,
    };
  }, [commitments]);

  async function saveCommitments(updated) {
    if (!activePlan) return;
    setSaving(true);
    try {
      await fetchAuthJSON(`${API}/quarterly-plans/${activePlan.id}`, {
        method: 'PUT',
        body: JSON.stringify({ commitments: updated }),
      });
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    } finally { setSaving(false); }
  }

  async function handleAddCommitment(commit) {
    const updated = [...commitments, commit];
    await saveCommitments(updated);
    setShowAddCommit(false);
  }

  async function handleUpdateCommitment(updated) {
    const list = commitments.map((c) => c.id === updated.id ? updated : c);
    await saveCommitments(list);
  }

  async function handleDeleteCommitment(id) {
    const list = commitments.filter((c) => c.id !== id);
    await saveCommitments(list);
  }

  async function handleDeletePlan() {
    if (!activePlan) return;
    if (!window.confirm(`Delete "${activePlan.name}"? This cannot be undone.`)) return;
    await fetchAuthJSON(`${API}/quarterly-plans/${activePlan.id}`, { method: 'DELETE' });
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    setActivePlanId(null);
  }

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="shrink-0 border-b border-dos-border bg-dos-surface px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Target size={16} className="text-dos-accent" />
          <h1 className="text-sm font-semibold text-dos-text">Quarterly Plan</h1>
          {saving && <span className="text-xs text-dos-muted animate-pulse">Saving…</span>}
        </div>
        <div className="flex items-center gap-2">
          {/* View toggle */}
          <div className="flex items-center bg-dos-surface2 rounded-lg p-0.5 text-xs">
            <button type="button" onClick={() => setView('table')} className={`px-3 py-1 rounded-md transition-colors ${view === 'table' ? 'bg-dos-surface text-dos-text shadow-sm' : 'text-dos-muted hover:text-dos-text'}`}>Table</button>
            <button type="button" onClick={() => setView('gantt')} className={`px-3 py-1 rounded-md transition-colors ${view === 'gantt' ? 'bg-dos-surface text-dos-text shadow-sm' : 'text-dos-muted hover:text-dos-text'}`}>Gantt</button>
          </div>
          <button type="button" onClick={() => setShowCreateModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-dos-accent text-white rounded-lg hover:opacity-90">
            <Plus size={12} /> New Plan
          </button>
        </div>
      </div>

      {/* Plan selector tabs */}
      {allPlans.length > 0 && (
        <div className="shrink-0 border-b border-dos-border bg-dos-surface px-6 flex items-center gap-1 overflow-x-auto">
          {allPlans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => setActivePlanId(plan.id)}
              className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${activePlan?.id === plan.id ? 'border-dos-accent text-dos-accent' : 'border-transparent text-dos-muted hover:text-dos-text'}`}
            >
              {plan.quarter} {plan.year} — {plan.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {!activePlan ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center px-6">
            <div className="w-12 h-12 rounded-full bg-dos-surface2 flex items-center justify-center">
              <Target size={20} className="text-dos-muted" />
            </div>
            <div>
              <p className="text-sm font-medium text-dos-text">No quarterly plans yet</p>
              <p className="text-xs text-dos-muted mt-1">Create your first plan to track team commitments for the quarter.</p>
            </div>
            <button type="button" onClick={() => setShowCreateModal(true)} className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-dos-accent text-white rounded-lg hover:opacity-90">
              <Plus size={12} /> Create Plan
            </button>
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {/* Plan header */}
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-dos-text">{activePlan.name}</h2>
                <div className="flex items-center gap-3 mt-1 text-xs text-dos-muted">
                  <span className="flex items-center gap-1"><Calendar size={11} /> {activePlan.quarter} {activePlan.year}</span>
                  {owner && <span className="flex items-center gap-1"><User size={11} /> {owner.name}</span>}
                  {project && <span className="flex items-center gap-1"><Link2 size={11} /> {project.name}</span>}
                </div>
              </div>
              <button type="button" onClick={handleDeletePlan} className="p-1.5 rounded-lg hover:bg-dos-danger/10 text-dos-muted hover:text-dos-danger transition-all" title="Delete plan">
                <Trash2 size={13} />
              </button>
            </div>

            {/* Summary bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Total', value: stats.total, color: 'text-dos-text' },
                { label: 'On Track', value: stats.onTrack, color: 'text-dos-success' },
                { label: 'At Risk', value: stats.atRisk, color: 'text-dos-warning' },
                { label: 'Behind', value: stats.behind, color: 'text-dos-danger' },
              ].map(({ label, value, color }) => (
                <div key={label} className="bg-dos-surface2 rounded-xl p-3 text-center">
                  <p className={`text-xl font-bold ${color}`}>{value}</p>
                  <p className="text-xs text-dos-muted mt-0.5">{label}</p>
                </div>
              ))}
            </div>

            {/* Type breakdown */}
            <div className="flex items-center gap-3 flex-wrap">
              {Object.entries(COMMIT_TYPES).map(([k, v]) => {
                const count = commitments.filter((c) => c.type === k).length;
                const Icon = v.icon;
                return (
                  <span key={k} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${v.bg} ${v.color} border ${v.border}`}>
                    <Icon size={11} /> {v.label}: {count}
                  </span>
                );
              })}
            </div>

            {view === 'table' ? (
              /* NCTs Table */
              <div className="bg-dos-surface border border-dos-border rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-dos-border">
                  <h3 className="text-xs font-semibold text-dos-text uppercase tracking-wider">Commitments ({commitments.length})</h3>
                  <button type="button" onClick={() => setShowAddCommit(true)} className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-dos-accent hover:bg-dos-accent/10 rounded-lg transition-colors">
                    <Plus size={11} /> Add Commitment
                  </button>
                </div>
                {commitments.length === 0 ? (
                  <div className="py-12 text-center">
                    <p className="text-sm text-dos-muted">No commitments yet.</p>
                    <button type="button" onClick={() => setShowAddCommit(true)} className="mt-3 inline-flex items-center gap-1 text-xs text-dos-accent hover:underline"><Plus size={11} /> Add the first commitment</button>
                  </div>
                ) : (
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-dos-border bg-dos-surface2/50">
                        <th className="px-4 py-2 text-left text-xs font-medium text-dos-muted">Commitment</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-dos-muted">Type</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-dos-muted">KPI / Metric</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-dos-muted">DRI</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-dos-muted">Progress</th>
                        <th className="px-4 py-2 text-left text-xs font-medium text-dos-muted">Status</th>
                        <th className="px-4 py-2 w-8" />
                      </tr>
                    </thead>
                    <tbody>
                      {commitments.map((c) => (
                        <CommitmentRow
                          key={c.id} commitment={c} members={members} nodes={allNodes} plan={activePlan}
                          onUpdate={handleUpdateCommitment} onDelete={handleDeleteCommitment}
                        />
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              /* Gantt View */
              <div className="bg-dos-surface border border-dos-border rounded-xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-semibold text-dos-text uppercase tracking-wider">
                    {activePlan.quarter} {activePlan.year} Timeline
                  </h3>
                  <button type="button" onClick={() => qc.invalidateQueries({ queryKey: ['quarterly-timeline', activePlanId] })} className="p-1 rounded hover:bg-dos-surface2 text-dos-muted">
                    <RefreshCw size={12} />
                  </button>
                </div>
                <GanttTimeline planId={activePlanId} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      {showCreateModal && (
        <CreatePlanModal
          members={members} projects={projects} currentUserId={currentUser?.id}
          onClose={() => setShowCreateModal(false)}
          onCreated={(plan) => {
            qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
            setActivePlanId(plan.id);
            setShowCreateModal(false);
          }}
        />
      )}
      {showAddCommit && activePlan && (
        <AddCommitmentModal
          members={members} nodes={allNodes}
          onClose={() => setShowAddCommit(false)}
          onAdd={handleAddCommitment}
        />
      )}
    </div>
  );
}
