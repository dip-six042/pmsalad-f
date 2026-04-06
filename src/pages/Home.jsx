// ============================================================================
// Home — Role-aware command centre
//
// PMSalad works as one system because every role starts here and sees only
// what is relevant to them — same underlying data, different lens.
//
// Employee    : My Tasks + Others Depend on Me + My OKR progress + Standup
// Team Lead   : My Tasks + Others Depend on Me + Team Pulse (blocked/behind)
// PM          : Project Portfolio + My Tasks + Others Depend on Me + Team Pulse (team selector)
// CEO/Owner   : Org Portfolio + Org Health stats + Critical blockers
// ============================================================================
import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, Clock, CheckCircle, Circle, ArrowRight, Users,
  Sparkles, Copy, Target, BarChart2, Layers, ExternalLink,
  Calendar, ChevronRight, ChevronDown, Briefcase, X,
} from 'lucide-react';
import { useWorkspaceData, useHealthCheck, apiPost } from '../data/useWorkspaceData';
import { useApp } from '../context/AppContext';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import {
  WORKSPACE_ROLE,
  ORG_FULL_ACCESS_ROLES,
  LEADERSHIP_WORKSPACE_ROLES,
} from '../lib/workspaceRole';
import { useWorkspaceViewScope, useLeadershipCapabilities, deptMatches } from '../hooks/useWorkspaceScope';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';
import AssistantFab from '../components/AssistantFab';
import PersonalReviewModal from '../components/PersonalReviewModal';
import ClockWidget from '../components/ClockWidget';
import UserAvatar from '../components/UserAvatar';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { useClockPreferences } from '../context/ClockPreferencesContext';

const MANAGERS = LEADERSHIP_WORKSPACE_ROLES;

// ── Helpers ────────────────────────────────────────────────────────────────
/** Hour 0–23 in the user's clock timezone (or local when timezone is unset). */
function hourInUserTimezone(date, timezone) {
  const opts = {};
  if (timezone && String(timezone).trim()) opts.timeZone = timezone;
  const parts = new Intl.DateTimeFormat('en-GB', {
    ...opts,
    hour: 'numeric',
    hour12: false,
  }).formatToParts(date);
  const h = parts.find((p) => p.type === 'hour');
  return h != null ? Number(h.value) : date.getHours();
}

/** Morning (midnight–11:59), afternoon (noon–3:59), evening (4:00–11:59pm). */
function phraseForHour(h) {
  if (h >= 0 && h < 12) return 'Good morning';
  if (h >= 12 && h < 16) return 'Good afternoon';
  return 'Good evening';
}

function memberInitial(name) {
  const s = String(name || '?').trim();
  return s ? s.charAt(0).toUpperCase() : '?';
}

function daysFromNow(dateStr) {
  if (!dateStr) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(dateStr) - today) / 86400000);
}

function daysPastDue(node) {
  if (!node?.due_date || node.status === 'resolved') return 0;
  const d = daysFromNow(node.due_date);
  return d !== null && d < 0 ? Math.abs(d) : 0;
}

function projectInvolvesUser(project, userId) {
  if (!project || !userId) return false;
  if (project.owner_id === userId) return true;
  return (project.stakeholders || []).some((s) => s.member_id === userId);
}

function nodeInPersonalHomeScope(n, currentUserId, projects) {
  if (n.owner_id === currentUserId) return true;
  const pid = n.project_id;
  if (!pid) return false;
  const p = projects.find((pr) => pr.id === pid);
  return !!(p && projectInvolvesUser(p, currentUserId));
}

function ownerDept(n, members) {
  return members.find((m) => m.id === n.owner_id)?.department || null;
}

// ── Sub-components ─────────────────────────────────────────────────────────


function StatCard({ label, value, color = 'text-dos-text', icon: Icon, sub, linkTo }) {
  const inner = (
    <div className="flex items-center gap-3 rounded-xl border border-dos-border bg-dos-surface px-4 py-3 shadow-sm hover:border-dos-accent/30 transition-colors">
      {Icon && (
        <div className="w-9 h-9 rounded-xl bg-dos-surface2 flex items-center justify-center shrink-0">
          <Icon size={16} className={color} />
        </div>
      )}
      <div>
        <div className={`text-2xl font-bold font-mono ${color}`}>{value}</div>
        <div className="text-[10px] uppercase tracking-wider text-dos-muted font-medium">{label}</div>
        {sub && <div className="text-[10px] text-dos-muted/80 mt-0.5">{sub}</div>}
      </div>
    </div>
  );
  return linkTo ? <Link to={linkTo}>{inner}</Link> : inner;
}

function SectionCard({ title, action, actionPath, children }) {
  return (
    <div className="rounded-xl border border-dos-border bg-dos-surface p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-dos-text">{title}</h2>
        {action && (
          <Link to={actionPath} className="inline-flex items-center gap-1 text-xs font-medium text-dos-text hover:text-dos-accent hover:underline transition-colors">
            {action} <ArrowRight size={12} />
          </Link>
        )}
      </div>
      {children}
    </div>
  );
}

function EmptySlate({ message }) {
  return (
    <div className="rounded-lg border border-dashed border-dos-border bg-dos-surface2 py-8 text-center text-sm text-dos-muted">
      {message}
    </div>
  );
}

// ── My Tasks ───────────────────────────────────────────────────────────────
function MyQueue({ nodes, members, okrPlans, openDrawer, currentUserId }) {
  const myNodes = nodes.filter((n) => n.owner_id === currentUserId && n.status !== 'resolved');

  // Find which KR a node is linked to
  function findKR(nodeId) {
    for (const plan of okrPlans) {
      for (const obj of (plan.objectives || [])) {
        for (const kr of (obj.key_results || [])) {
          if ((kr.linked_node_ids || []).includes(nodeId)) return { kr, obj };
        }
      }
    }
    return null;
  }

  const prioritised = useMemo(() => {
    const now = new Date();
    return [...myNodes].sort((a, b) => {
      const pa = a.status === 'blocked' ? 0 : daysPastDue(a) > 0 ? 1 : 2;
      const pb = b.status === 'blocked' ? 0 : daysPastDue(b) > 0 ? 1 : 2;
      if (pa !== pb) return pa - pb;
      const da = a.due_date ? new Date(a.due_date) : Infinity;
      const db = b.due_date ? new Date(b.due_date) : Infinity;
      return da - db;
    });
  }, [myNodes]);

  if (!prioritised.length) return <EmptySlate message="Nothing in your queue. You're all caught up." />;

  return (
    <div className="space-y-2">
      {prioritised.slice(0, 6).map((n) => {
        const overdue = daysPastDue(n);
        const days = daysFromNow(n.due_date);
        const link = findKR(n.id);
        return (
          <button key={n.id} type="button" onClick={() => openDrawer(n.id)}
            className="w-full flex items-start gap-3 p-3 rounded-xl border border-dos-border hover:border-dos-accent/40 hover:bg-dos-surface2 transition-all text-left group">
            <div className="mt-0.5 shrink-0">
              {n.status === 'blocked'
                ? <AlertTriangle size={14} className="text-dos-danger" />
                : overdue > 0
                  ? <Clock size={14} className="text-dos-warning" />
                  : <Circle size={14} className="text-dos-muted" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-dos-text truncate">{n.title}</p>
              {n.due_date && (
                <p className={`text-[10px] mt-0.5 ${overdue > 0 ? 'text-dos-danger' : days !== null && days <= 3 ? 'text-dos-warning' : 'text-dos-muted'}`}>
                  {overdue > 0 ? `${overdue}d overdue` : days === 0 ? 'Due today' : days !== null ? `Due in ${days}d` : ''}
                </p>
              )}
            </div>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${n.status === 'blocked' ? 'bg-dos-danger/10 text-dos-danger' : n.status === 'in_progress' ? 'bg-dos-accent/10 text-dos-accent' : 'bg-dos-surface2 text-dos-muted'}`}>
              {n.workflow_status || n.status}
            </span>
          </button>
        );
      })}
      {prioritised.length > 6 && (
        <Link to="/execution/tasks" className="block text-center text-xs text-dos-accent hover:underline py-1">
          +{prioritised.length - 6} more in My Tasks
        </Link>
      )}
    </div>
  );
}

// ── OKR Progress Mini-widget ───────────────────────────────────────────────
function OKRProgressWidget({ okrPlans, nodes, projects, currentUserId }) {
  // Only plans where this user actually has KRs assigned
  const myPlans = okrPlans.filter((p) =>
    (p.objectives || []).some((o) =>
      (o.key_results || []).some((kr) => kr.dri_id === currentUserId)
    )
  );
  const plan = myPlans[0];
  if (!plan) return null;

  const project = projects.find((p) => p.id === plan.project_id);
  const projectName = project?.name || plan.title;

  // Only KRs assigned to current user — no fallback to all KRs
  const myKRs = (plan.objectives || []).flatMap((o) =>
    (o.key_results || [])
      .filter((kr) => kr.dri_id === currentUserId)
      .map((kr) => ({ kr, obj: o }))
  );

  // Count only objectives that have at least one KR assigned to this user
  const objCount = (plan.objectives || []).filter((o) =>
    (o.key_results || []).some((kr) => kr.dri_id === currentUserId)
  ).length;
  if (!myKRs.length) return null;

  const withProgress = myKRs.slice(0, 4).map(({ kr, obj }) => {
    const linkedNodes = (kr.linked_node_ids || []).map((id) => nodes.find((n) => n.id === id)).filter(Boolean);
    let pct = 0;
    if (linkedNodes.length > 0) {
      const resolved = linkedNodes.filter((n) => n.status === 'resolved' || n.workflow_status === 'done').length;
      pct = Math.round((resolved / linkedNodes.length) * 100);
    } else if (kr.monthly_snapshots?.length) {
      const latest = kr.monthly_snapshots[kr.monthly_snapshots.length - 1];
      pct = kr.target_value > 0 ? Math.round((latest.value / kr.target_value) * 100) : 0;
    }
    return { kr, obj, pct };
  });

  const overallPct = withProgress.length
    ? Math.round(withProgress.reduce((sum, { pct }) => sum + pct, 0) / withProgress.length)
    : 0;

  return (
    <div className="rounded-xl border border-dos-border bg-dos-surface p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Target size={14} className="text-dos-accent" />
          <h2 className="text-sm font-semibold text-dos-text truncate">{projectName}</h2>
        </div>
        <Link to="/execution/projects" className="text-xs text-dos-accent hover:underline flex items-center gap-1 shrink-0">
          View projects <ArrowRight size={11} />
        </Link>
      </div>
      {/* Overall score ring */}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative w-12 h-12 shrink-0">
          <svg viewBox="0 0 36 36" className="w-12 h-12 -rotate-90">
            <circle cx="18" cy="18" r="15.9" fill="none" stroke="rgb(var(--dos-surface2))" strokeWidth="3" />
            <circle cx="18" cy="18" r="15.9" fill="none"
              stroke={overallPct >= 70 ? '#22C55E' : overallPct >= 40 ? '#F59E0B' : '#EF4444'}
              strokeWidth="3"
              strokeDasharray={`${overallPct} ${100 - overallPct}`}
              strokeLinecap="round" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-dos-text">{overallPct}%</span>
        </div>
        <div>
          <p className="text-xs font-medium text-dos-text">{objCount} objective{objCount !== 1 ? 's' : ''}</p>
          <p className="text-[10px] text-dos-muted mt-0.5">{withProgress.length} key result{withProgress.length !== 1 ? 's' : ''} tracked</p>
        </div>
      </div>
      {/* KR bars */}
      <div className="space-y-2">
        {withProgress.map(({ kr, obj, pct }) => (
          <div key={kr.id}>
            <div className="flex items-center justify-between mb-1">
              <p className="text-[11px] text-dos-text truncate flex-1 mr-2">{kr.title}</p>
              <span className="text-[10px] text-dos-muted font-mono">{pct}%</span>
            </div>
            <div className="h-1.5 w-full bg-dos-surface2 rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all duration-700"
                style={{ width: `${pct}%`, backgroundColor: pct >= 70 ? '#22C55E' : pct >= 40 ? '#F59E0B' : '#EF4444' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Team Pulse (team leads + PM only) ─────────────────────────────────────
function TeamPulse({ nodes, members, projects, currentUserId, openDrawer, workspaceRole }) {
  const isPM = workspaceRole === WORKSPACE_ROLE.PROJECT_MANAGER;
  const directReports = members.filter((m) => m.manager_id === currentUserId);

  // PM: can select which project's team to view
  const pmProjects = isPM
    ? projects.filter((p) => (p.stakeholders || []).some((s) => s.member_id === currentUserId))
    : [];
  const [selectedProjectId, setSelectedProjectId] = useState(pmProjects[0]?.id || null);

  let teamToShow;
  if (directReports.length > 0) {
    // Team lead: show direct reports
    teamToShow = directReports;
  } else if (isPM) {
    // PM: show members of the selected project
    const proj = pmProjects.find((p) => p.id === selectedProjectId) || pmProjects[0];
    const memberIds = proj
      ? (proj.stakeholders || []).map((s) => s.member_id).filter((id) => id !== currentUserId)
      : [];
    teamToShow = members.filter((m) => memberIds.includes(m.id) && m.role_type !== 'ceo').slice(0, 8);
  } else {
    teamToShow = [];
  }

  if (!teamToShow.length && !isPM) return null;

  return (
    <div className="rounded-xl border border-dos-border bg-dos-surface p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Users size={14} className="text-dos-muted" />
          <h2 className="text-sm font-semibold text-dos-text">Team Pulse</h2>
        </div>
        <div className="flex items-center gap-3">
          {isPM && pmProjects.length > 1 && (
            <select
              value={selectedProjectId || ''}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2 py-1 text-dos-text focus:outline-none"
            >
              {pmProjects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          )}
          <Link to="/execution/map" className="text-xs text-dos-text hover:text-dos-accent hover:underline transition-colors flex items-center gap-1">
            See map <ArrowRight size={11} />
          </Link>
        </div>
      </div>
      <div className="space-y-2">
        {teamToShow.map((member) => {
          const memberNodes = nodes.filter((n) => n.owner_id === member.id && n.status !== 'resolved');
          const blocked = memberNodes.filter((n) => n.status === 'blocked').length;
          const overdue = memberNodes.filter((n) => daysPastDue(n) > 0).length;
          const inProgress = memberNodes.filter((n) => n.status === 'in_progress').length;
          const done = nodes.filter((n) => n.owner_id === member.id && n.status === 'resolved').length;

          return (
            <div key={member.id} className="flex items-center gap-3 py-2 border-b border-dos-border last:border-0">
              <UserAvatar userId={member.id} name={member.name} size={26} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-dos-text truncate">{member.name}</p>
                <p className="text-[10px] text-dos-muted">{member.job_title}</p>
              </div>
              <div className="flex items-center gap-2 text-[10px]">
                {blocked > 0 && (
                  <span className="flex items-center gap-0.5 text-dos-danger font-medium">
                    <AlertTriangle size={9} />{blocked} blocked
                  </span>
                )}
                {overdue > 0 && (
                  <span className="flex items-center gap-0.5 text-dos-warning">
                    <Clock size={9} />{overdue} late
                  </span>
                )}
                {blocked === 0 && overdue === 0 && inProgress > 0 && (
                  <span className="text-dos-success">{inProgress} active</span>
                )}
                {blocked === 0 && overdue === 0 && inProgress === 0 && (
                  <span className="text-dos-muted">{done} done</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Project Portfolio (dept heads + CEO) ──────────────────────────────────
function ProjectPortfolio({ projects, nodes, members }) {
  if (!projects.length) return null;

  return (
    <div className="rounded-xl border border-dos-border bg-dos-surface p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Layers size={14} className="text-dos-muted" />
          <h2 className="text-sm font-semibold text-dos-text">Project Portfolio</h2>
        </div>
        <Link to="/execution/projects" className="text-xs text-dos-text hover:text-dos-accent hover:underline transition-colors flex items-center gap-1">
          All projects <ArrowRight size={11} />
        </Link>
      </div>
      <div className="space-y-3">
        {projects.slice(0, 5).map((project) => {
          const projectNodes = nodes.filter((n) => (project.node_ids || []).includes(n.id));
          const total = projectNodes.length;
          const resolved = projectNodes.filter((n) => n.status === 'resolved').length;
          const blocked = projectNodes.filter((n) => n.status === 'blocked').length;
          const pct = total > 0 ? Math.round((resolved / total) * 100) : 0;
          const owner = members.find((m) => m.id === project.owner_id);

          return (
            <Link key={project.id} to={`/execution/projects/${project.id}`}
              className="block p-3 rounded-lg border border-dos-border hover:border-dos-accent/40 hover:bg-dos-surface2 transition-all">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-dos-text truncate">{project.name}</p>
                  {owner && <p className="text-[10px] text-dos-muted">{owner.name}</p>}
                </div>
                {blocked > 0 && (
                  <span className="text-[10px] text-dos-danger flex items-center gap-0.5 ml-2 shrink-0">
                    <AlertTriangle size={9} />{blocked} blocked
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-dos-surface2 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${pct}%`, backgroundColor: pct >= 70 ? '#22C55E' : pct >= 40 ? '#F59E0B' : '#EF4444' }} />
                </div>
                <span className="text-[10px] text-dos-muted font-mono shrink-0">{pct}%</span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

// ── Others Waiting on Me ───────────────────────────────────────────────────
function WaitingOnMe({ nodes, members, currentUserId, openDrawer, depSourceNodes }) {
  const resolveDeps = depSourceNodes || nodes;
  const dependOnMe = useMemo(() => nodes.filter((n) =>
    (n.depends_on || []).some((depId) => {
      const dep = resolveDeps.find((x) => x.id === depId);
      return dep?.owner_id === currentUserId;
    })
  ), [nodes, resolveDeps, currentUserId]);

  if (!dependOnMe.length) return <EmptySlate message="No upstream work waiting on you right now" />;

  return (
    <div className="space-y-2">
      {dependOnMe.slice(0, 4).map((n) => {
        const owner = members.find((m) => m.id === n.owner_id);
        return (
          <div key={n.id} className="flex items-center gap-3 p-3 rounded-xl border border-dos-border">
            <div className="shrink-0 w-7 h-7 rounded-full bg-dos-surface2 border border-dos-border flex items-center justify-center">
              <Users size={14} className="text-dos-muted" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-dos-text truncate">{n.title}</p>
              <p className="text-[10px] text-dos-muted">{owner?.name || 'Team'} is waiting</p>
            </div>
            <button type="button" onClick={() => openDrawer(n.id)}
              className="text-xs text-dos-accent hover:underline shrink-0">View</button>
          </div>
        );
      })}
    </div>
  );
}

// ── Standup card ───────────────────────────────────────────────────────────
function buildStandupCopyText(result) {
  if (!result?.standup) return '';
  const s = result.standup;
  const parts = [];
  if (s.summary_line) parts.push(s.summary_line);
  (s.completed || []).forEach((x) => parts.push(`✓ ${x.text}`));
  (s.in_progress || []).forEach((x) => parts.push(`… ${x.text}${x.due_info ? ` (${x.due_info})` : ''}`));
  (s.blocked_by || []).forEach((x) => parts.push(`! ${x.text}`));
  (s.next_steps || []).forEach((x) => parts.push(`→ ${x.text}`));
  return parts.join('\n');
}

function StandupCard({ userId, nodes, members }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const copyableText = result ? buildStandupCopyText(result) : '';

  async function generate() {
    if (!userId) return;
    setLoading(true);
    try { const res = await apiPost('/standup/generate', { user_id: userId }); setResult(res); }
    catch { /* ignore */ } finally { setLoading(false); }
  }

  const userNodes = nodes.filter((n) => n.owner_id === userId);

  return (
    <div className="rounded-xl border border-dos-border bg-dos-surface p-5 shadow-sm flex flex-col min-h-[420px]">
      <div className="flex items-center gap-2 mb-4">
        <Sparkles size={16} className="text-dos-accent shrink-0" />
        <h3 className="text-sm font-semibold text-dos-text">AI Standup</h3>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {result ? (
          <div className="space-y-4">
            {result.standup?.summary_line && (
              <p className="text-xs text-dos-muted italic leading-relaxed">{result.standup.summary_line}</p>
            )}
            {[
              { key: 'completed', label: 'Completed', color: 'text-dos-success', Icon: CheckCircle },
              { key: 'in_progress', label: 'In Progress', color: 'text-dos-accent', Icon: Clock },
              { key: 'blocked_by', label: 'Blockers', color: 'text-dos-danger', Icon: AlertTriangle },
              { key: 'next_steps', label: 'Next Steps', color: 'text-dos-muted', Icon: ArrowRight },
            ].map(({ key, label, color, Icon }) =>
              result.standup?.[key]?.length > 0 && (
                <div key={key}>
                  <div className={`text-[10px] uppercase tracking-wider mb-1.5 font-semibold ${color}`}>{label}</div>
                  {result.standup[key].map((item, i) => (
                    <div key={i} className={`flex items-start gap-1.5 text-xs mb-1 ${color}`}>
                      <Icon size={10} className="mt-0.5 shrink-0" />
                      <span className="text-dos-text">{item.text}{item.due_info ? <span className="text-dos-muted ml-1">· {item.due_info}</span> : null}</span>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        ) : (
          <p className="text-xs text-dos-muted italic leading-relaxed">
            {userNodes.length} items in your queue. Generate your standup below.
          </p>
        )}
      </div>
      <div className="space-y-2 mt-3 shrink-0">
        <button type="button" onClick={generate} disabled={loading}
          className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-dos-accent text-white rounded-lg hover:opacity-90 disabled:opacity-50">
          <Sparkles size={12} />
          {loading ? 'Generating…' : result ? 'Regenerate' : 'Generate Standup'}
        </button>
        {result && copyableText && (
          <button type="button" onClick={() => navigator.clipboard?.writeText(copyableText)}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs text-dos-muted border border-dos-border rounded-lg hover:bg-dos-surface2 transition-colors">
            <Copy size={12} /> Copy to clipboard
          </button>
        )}
      </div>
    </div>
  );
}

// ── Project Switcher (employees with 2+ projects) ──────────────────────────
function ProjectSwitcher({ projects, selectedId, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const selected = projects.find((p) => p.id === selectedId);

  useEffect(() => {
    function handleClick(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-1.5 bg-dos-surface border border-dos-border rounded-xl text-xs font-medium text-dos-text hover:border-dos-accent/40 transition-colors shadow-sm"
      >
        <Briefcase size={11} className="text-dos-accent shrink-0" />
        <span className="max-w-[160px] truncate">{selected ? selected.name : 'All Projects'}</span>
        <ChevronDown size={11} className={`text-dos-muted transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute top-full mt-1.5 left-0 z-50 bg-dos-surface border border-dos-border rounded-xl shadow-xl overflow-hidden min-w-[200px]">
          <button
            type="button"
            onClick={() => { onChange(null); setOpen(false); }}
            className={`w-full text-left flex items-center gap-2 px-3 py-2.5 text-xs transition-colors border-b border-dos-border/50 ${!selectedId ? 'text-dos-accent font-semibold bg-dos-accent/5' : 'text-dos-text hover:bg-dos-surface2'}`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-dos-accent shrink-0" />
            All Projects
            {!selectedId && <CheckCircle size={10} className="ml-auto text-dos-accent" />}
          </button>
          {projects.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => { onChange(p.id); setOpen(false); }}
              className={`w-full text-left flex items-center gap-2 px-3 py-2.5 text-xs transition-colors ${i < projects.length - 1 ? 'border-b border-dos-border/30' : ''} ${selectedId === p.id ? 'text-dos-accent font-semibold bg-dos-accent/5' : 'text-dos-text hover:bg-dos-surface2'}`}
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: p.color || '#6C5CE7' }} />
              <span className="flex-1 truncate">{p.name}</span>
              {selectedId === p.id && <CheckCircle size={10} className="ml-auto text-dos-accent shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Per-project summary strip (shown when "All" is selected + 2+ projects) ──
function ProjectSummaryStrip({ projects, nodes, okrPlans, currentUserId, onSelect }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-1">
      {projects.map((proj) => {
        const projNodes   = nodes.filter((n) => n.project_id === proj.id);
        const myProjNodes = projNodes.filter((n) => n.owner_id === currentUserId);
        const total       = myProjNodes.length;
        const done        = myProjNodes.filter((n) => n.status === 'resolved').length;
        const blocked     = myProjNodes.filter((n) => n.status === 'blocked').length;
        const pct         = total ? Math.round((done / total) * 100) : 0;

        // OKR progress for this project
        const plan = okrPlans.find((p) => p.project_id === proj.id);
        const myKRs = plan
          ? (plan.objectives || []).flatMap((o) =>
              (o.key_results || []).filter((kr) => kr.dri_id === currentUserId)
            )
          : [];
        const okrPct = myKRs.length
          ? Math.round(myKRs.reduce((s, kr) => s + (kr.progress_pct || 0), 0) / myKRs.length)
          : null;

        return (
          <button
            key={proj.id}
            type="button"
            onClick={() => onSelect(proj.id)}
            className="text-left p-4 rounded-xl border border-dos-border bg-dos-surface hover:border-dos-accent/40 hover:bg-dos-surface2/40 transition-all group"
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full shrink-0 mt-0.5" style={{ backgroundColor: proj.color || '#6C5CE7' }} />
                <span className="text-xs font-semibold text-dos-text truncate group-hover:text-dos-accent transition-colors">{proj.name}</span>
              </div>
              {blocked > 0 && (
                <span className="text-[10px] text-dos-danger flex items-center gap-0.5 shrink-0">
                  <AlertTriangle size={9} />{blocked}
                </span>
              )}
            </div>

            {/* Task progress bar */}
            <div className="mb-2.5">
              <div className="flex justify-between text-[10px] text-dos-muted mb-1">
                <span>{total} task{total !== 1 ? 's' : ''}</span>
                <span>{pct}% done</span>
              </div>
              <div className="h-1.5 w-full bg-dos-surface2 rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${pct}%`, backgroundColor: pct >= 70 ? '#22C55E' : pct >= 40 ? '#F59E0B' : '#6C5CE7' }} />
              </div>
            </div>

            {/* OKR pill */}
            {okrPct !== null ? (
              <div className="flex items-center gap-1.5 text-[10px]">
                <Target size={9} className="text-dos-accent shrink-0" />
                <span className="text-dos-muted">{myKRs.length} KR{myKRs.length !== 1 ? 's' : ''}</span>
                <span className="ml-auto font-semibold" style={{ color: okrPct >= 70 ? '#22C55E' : okrPct >= 40 ? '#F59E0B' : '#EF4444' }}>{okrPct}%</span>
              </div>
            ) : (
              <div className="text-[10px] text-dos-muted/60 italic">No OKRs assigned</div>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Meeting Review Cards — shows pending review assignments from team lead/PM ──
function MeetingReviewCards({ currentUserId }) {
  const [reviews, setReviews] = useState([]);
  const [activeReview, setActiveReview] = useState(null);

  const fetchReviews = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const res = await fetch(`/api/meeting/reviews?user_id=${currentUserId}&status=pending`);
      if (!res.ok) {
        console.warn('[MeetingReviewCards] fetch failed:', res.status, res.statusText);
        return;
      }
      const data = await res.json();
      console.debug('[MeetingReviewCards] fetched for', currentUserId, '→', data.reviews?.length ?? 0, 'pending');
      setReviews(data.reviews || []);
    } catch (err) {
      console.warn('[MeetingReviewCards] fetch error:', err);
    }
  }, [currentUserId]);

  useEffect(() => {
    fetchReviews();
    const interval = setInterval(fetchReviews, 15000);
    // Also refetch when the tab regains focus (user switches back after committing)
    const onFocus = () => fetchReviews();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(interval); window.removeEventListener('focus', onFocus); };
  }, [fetchReviews]);

  const handleCommitted = (reviewId) => {
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    setActiveReview(null);
  };

  const handleDismissed = (reviewId) => {
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    setActiveReview(null);
  };

  if (!reviews.length) return null;

  return (
    <>
      <div className="space-y-3 mb-5">
        {reviews.map((review) => {
          const taskCount = (review.node_assignments || []).filter((a) => a.relationship === 'task').length;
          const depCount  = (review.node_assignments || []).filter((a) => a.relationship === 'dependency_delivering').length;
          const approvalCount = (review.node_assignments || []).filter((a) => ['approval_to_give','approval_requested'].includes(a.relationship)).length;
          const totalCount = review.node_assignments?.length || 0;

          const summaryParts = [];
          if (taskCount) summaryParts.push(`${taskCount} task${taskCount !== 1 ? 's' : ''}`);
          if (depCount)  summaryParts.push(`${depCount} dep${depCount !== 1 ? 's' : ''}`);
          if (approvalCount) summaryParts.push(`${approvalCount} approval${approvalCount !== 1 ? 's' : ''}`);

          return (
            <div key={review.id} className="rounded-xl border border-dos-accent/30 bg-dos-accent/5 p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-dos-accent/15 flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles size={15} className="text-dos-accent" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-dos-text">
                      Meeting outcomes from {review.assigned_by_name}
                    </p>
                    <p className="text-xs text-dos-muted mt-0.5">
                      {summaryParts.join(' · ')} · ready for your review
                    </p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {taskCount > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-400 font-medium">
                          {taskCount} task{taskCount !== 1 ? 's' : ''}
                        </span>
                      )}
                      {depCount > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/25 text-teal-400 font-medium">
                          {depCount} dep{depCount !== 1 ? 's' : ''}
                        </span>
                      )}
                      {approvalCount > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 font-medium">
                          {approvalCount} approval{approvalCount !== 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveReview(review)}
                  className="btn-primary text-xs px-4 py-2 shrink-0 ml-3"
                >
                  Review
                  <ArrowRight size={11} className="inline ml-1" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {activeReview && (
        <PersonalReviewModal
          review={activeReview}
          currentUserId={currentUserId}
          onClose={() => setActiveReview(null)}
          onCommitted={handleCommitted}
          onDismissed={handleDismissed}
        />
      )}
    </>
  );
}

// ── Main Home ──────────────────────────────────────────────────────────────
export default function Home() {
  const { data } = useWorkspaceData();
  const { data: health } = useHealthCheck();
  const { currentUserId, openDrawer } = useApp();
  const { workspaceRole } = useWorkspacePersona();
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const [impactScopes, setImpactScopes] = useState(null);
  const { prefs: clockPrefs } = useClockPreferences();
  const [greetingNow, setGreetingNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setGreetingNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const timeGreeting = useMemo(() => {
    const h = hourInUserTimezone(greetingNow, clockPrefs.timezone);
    return phraseForHour(h);
  }, [greetingNow, clockPrefs.timezone]);

  const nodes      = data?.tasks || [];
  const members    = data?.team_members || [];
  const projects   = data?.projects || [];
  const okrPlans   = data?.okr_plans || [];

  const currentUser = members.find((m) => m.id === currentUserId) || members[0];

  const isEmployee = workspaceRole === WORKSPACE_ROLE.CONTRIBUTOR;
  const isLeader = ORG_FULL_ACCESS_ROLES.includes(workspaceRole);
  const isManager = LEADERSHIP_WORKSPACE_ROLES.includes(workspaceRole);
  const isTeamLead = [
    WORKSPACE_ROLE.HEAD_OF_DEPARTMENT,
    WORKSPACE_ROLE.PROJECT_MANAGER,
    WORKSPACE_ROLE.LEAD,
  ].includes(workspaceRole);

  // Employee project scope
  const myProjects = useMemo(() =>
    isEmployee
      ? projects.filter((p) => (p.stakeholders || []).some((s) => s.member_id === currentUserId))
      : [],
    [isEmployee, projects, currentUserId]
  );
  const hasProjectSwitcher = myProjects.length >= 2;
  const [selectedHomeProjectId, setSelectedHomeProjectId] = useState(null);

  // Scope nodes to the selected project (employee only); otherwise all nodes
  const scopedNodes = useMemo(() =>
    isEmployee && selectedHomeProjectId
      ? nodes.filter((n) => n.project_id === selectedHomeProjectId)
      : nodes,
    [isEmployee, selectedHomeProjectId, nodes]
  );
  const myNodes = scopedNodes.filter((n) => n.owner_id === currentUserId);

  const getProjectDept = (p) => members.find((m) => m.id === p.owner_id)?.department || null;

  const projectsForPortfolio = useMemo(() => {
    if (!canBroadenScope) return projects;
    if (viewScope === 'organization') return projects;
    if (viewScope === 'department') {
      const d = currentUser?.department;
      if (!d) return projects.filter((p) => projectInvolvesUser(p, currentUserId));
      return projects.filter((p) => deptMatches(d, getProjectDept(p)));
    }
    return projects.filter((p) => projectInvolvesUser(p, currentUserId));
  }, [projects, canBroadenScope, viewScope, currentUserId, currentUser?.department, members]);

  const nodesForScope = useMemo(() => {
    if (isEmployee) return scopedNodes;
    if (!canBroadenScope) return nodes;
    if (viewScope === 'organization') return nodes;
    if (viewScope === 'department') {
      const d = currentUser?.department;
      if (!d) return nodes.filter((n) => nodeInPersonalHomeScope(n, currentUserId, projects));
      return nodes.filter((n) => deptMatches(d, ownerDept(n, members)));
    }
    return nodes.filter((n) => nodeInPersonalHomeScope(n, currentUserId, projects));
  }, [isEmployee, scopedNodes, nodes, canBroadenScope, viewScope, currentUser?.department, currentUserId, projects, members]);

  const statNodes = !isEmployee && canBroadenScope ? nodesForScope : nodes;

  // Top stat cards differ by role
  const myBlocked    = myNodes.filter((n) => n.status === 'blocked').length;
  const myInProgress = myNodes.filter((n) => n.status === 'in_progress').length;
  const myResolved   = myNodes.filter((n) => n.status === 'resolved').length;
  const myOverdue    = myNodes.filter((n) => daysPastDue(n) > 0).length;

  const orgBlocked    = statNodes.filter((n) => n.status === 'blocked').length;
  const orgInProgress = statNodes.filter((n) => n.status === 'in_progress').length;
  const orgResolved   = statNodes.filter((n) => n.status === 'resolved').length;
  const orgOverdue    = statNodes.filter((n) => daysPastDue(n) > 0).length;

  useEffect(() => {
    if (!currentUserId) return;
    let cancelled = false;
    fetchAuthJSON(`${API}/okr/impact-scores?user_id=${currentUserId}`)
      .then((res) => {
        if (!cancelled) setImpactScopes(res?.scope_scores || null);
      })
      .catch(() => {
        if (!cancelled) setImpactScopes(null);
      });
    return () => { cancelled = true; };
  }, [currentUserId]);

  const topStats = isEmployee
    ? [
        { label: 'My Blocked',     value: myBlocked,    color: 'text-dos-danger',  icon: AlertTriangle, linkTo: '/execution/tasks' },
        { label: 'In Progress',    value: myInProgress, color: 'text-dos-accent',  icon: Clock,         linkTo: '/execution/tasks' },
        { label: 'Done',           value: myResolved,   color: 'text-dos-success', icon: CheckCircle,   linkTo: '/execution/tasks' },
        { label: 'Overdue',        value: myOverdue,    color: 'text-dos-warning', icon: AlertTriangle, linkTo: '/execution/tasks' },
      ]
    : [
        {
          label: viewScope === 'personal' ? 'Blocked (mine)' : viewScope === 'department' ? 'Blocked (dept)' : 'Blocked (org)',
          value: orgBlocked,
          color: 'text-dos-danger',
          icon: AlertTriangle,
          linkTo: '/execution/map',
        },
        { label: 'In Progress',    value: orgInProgress, color: 'text-dos-accent',  icon: Clock,         linkTo: '/execution/map' },
        { label: 'Done (total)',   value: orgResolved,   color: 'text-dos-success', icon: CheckCircle,   linkTo: '/execution/projects' },
        { label: 'Overdue',        value: orgOverdue,    color: 'text-dos-warning', icon: AlertTriangle, linkTo: '/execution/tasks' },
      ];

  return (
    <div className="p-6 bg-dos-bg min-h-full w-full min-w-0">
      <div className="w-full max-w-none min-w-0">

        {/* Hero */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-dos-text tracking-tight">
              {currentUser?.name?.trim()
                ? `${timeGreeting}, ${currentUser.name.trim().split(/\s+/)[0]}`
                : 'Welcome back'}
            </h1>
            <p className="text-sm text-dos-muted mt-0.5">
              {currentUser?.job_title} · {currentUser?.department || 'Company'} ·{' '}
              <span className="capitalize">{currentUser?.workflow_type || 'general'} workflow</span>
            </p>
            {hasProjectSwitcher && (
              <div className="mt-3">
                <ProjectSwitcher
                  projects={myProjects}
                  selectedId={selectedHomeProjectId}
                  onChange={setSelectedHomeProjectId}
                />
              </div>
            )}
          </div>
          <div className="flex flex-col items-stretch sm:items-end gap-3 shrink-0">
            {canBroadenScope && !isEmployee && (
              <WorkspaceScopeToggle
                value={viewScope}
                onChange={setViewScope}
                canShow
                broadScopeTarget={broadScopeTarget}
              />
            )}
            <ClockWidget health={health} />
          </div>
        </div>

        {/* Top stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {topStats.map((s) => (
            <StatCard key={s.label} label={s.label} value={s.value} color={s.color} icon={s.icon} linkTo={s.linkTo} />
          ))}
        </div>

        {impactScopes && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <StatCard label="Personal Impact" value={impactScopes.personal?.score ?? 0} color="text-dos-accent" icon={Target} sub={`${impactScopes.personal?.task_count ?? impactScopes.personal?.node_count ?? 0} tasks`} />
            <StatCard label="Department Impact" value={impactScopes.department?.score ?? 0} color="text-dos-warning" icon={Users} sub={`${impactScopes.department?.task_count ?? impactScopes.department?.node_count ?? 0} tasks`} />
            <StatCard label="Company Impact" value={impactScopes.company?.score ?? 0} color="text-dos-success" icon={BarChart2} sub={`${impactScopes.company?.task_count ?? impactScopes.company?.node_count ?? 0} tasks`} />
          </div>
        )}

        {/* Meeting assignment banner — shows when meeting commits have tasks for this user */}
        <MeetingReviewCards currentUserId={currentUserId} />

        {/* Main layout — adapts by role */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left 2/3 — primary work surface */}
          <div className="lg:col-span-2 space-y-5">

            {/* Project Portfolio — CEO sees all; team leads see their own projects only */}
            {isLeader && (
              <ProjectPortfolio
                projects={
                  workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT
                    ? projectsForPortfolio.filter((p) =>
                        p.owner_id === currentUserId ||
                        (p.stakeholders || []).some((s) => s.member_id === currentUserId)
                      )
                    : projectsForPortfolio
                }
                nodes={nodesForScope}
                members={members}
              />
            )}

            {/* Project Summary Strip — employees with 2+ projects, "All" selected */}
            {hasProjectSwitcher && !selectedHomeProjectId && (
              <div>
                <p className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-2 px-0.5">Your Projects</p>
                <ProjectSummaryStrip
                  projects={myProjects}
                  nodes={nodes}
                  okrPlans={okrPlans}
                  currentUserId={currentUserId}
                  onSelect={setSelectedHomeProjectId}
                />
              </div>
            )}

            {/* My Tasks — all roles */}
            <SectionCard title="My Tasks" action="See all" actionPath="/execution/tasks">
              <MyQueue nodes={scopedNodes} members={members} okrPlans={okrPlans}
                openDrawer={openDrawer} currentUserId={currentUserId} />
            </SectionCard>

            {/* Others Waiting on Me — all roles */}
            <SectionCard title="Others Depend on Me" action="See map" actionPath="/execution/map">
              <WaitingOnMe
                nodes={isEmployee ? scopedNodes : (canBroadenScope ? nodesForScope : nodes)}
                depSourceNodes={nodes}
                members={members}
                currentUserId={currentUserId}
                openDrawer={openDrawer}
              />
            </SectionCard>

            {/* Team Pulse — team leads and PMs only */}
            {isTeamLead && (
              <TeamPulse
                nodes={!isEmployee && canBroadenScope ? nodesForScope : nodes}
                members={members}
                projects={!isEmployee && canBroadenScope ? projectsForPortfolio : projects}
                currentUserId={currentUserId}
                openDrawer={openDrawer}
                workspaceRole={workspaceRole}
              />
            )}

          </div>

          {/* Right 1/3 — context and tools */}
          <div className="space-y-5">

            {/* OKR Progress — all roles (hidden if no plans exist) */}
            <OKRProgressWidget
              okrPlans={selectedHomeProjectId ? okrPlans.filter((p) => p.project_id === selectedHomeProjectId) : okrPlans}
              nodes={isEmployee ? scopedNodes : (canBroadenScope ? nodesForScope : nodes)}
              projects={projects}
              currentUserId={currentUserId}
            />

            {/* Standup */}
            <StandupCard userId={currentUserId} nodes={nodes} members={members} />


          </div>
        </div>
      </div>

      <AssistantFab />
    </div>
  );
}
