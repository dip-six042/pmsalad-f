import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, Clock, CheckCircle, ArrowRight, Zap, Map, Users, TrendingUp,
  Sparkles, Copy,
} from 'lucide-react';
import { useDummyData, useHealthCheck, apiPost } from '../data/useDummyData';
import { useApp } from '../context/AppContext';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { useWorkspaceViewScope, useLeadershipCapabilities, deptMatches } from '../hooks/useWorkspaceScope';
import {
  navItemAllowed,
  ALL_WORKSPACE_ROLES,
  LEADERSHIP_WORKSPACE_ROLES,
  WORKSPACE_ROLE,
} from '../lib/workspaceRole';
import AssistantFab from '../components/AssistantFab';
import ClockWidget from '../components/ClockWidget';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';

const CARD_SHELL = 'rounded-xl border border-dos-border bg-dos-surface p-5 shadow-sm';

const STATUS_CONFIG = {
  blocked:            { icon: AlertTriangle, color: 'text-dos-danger',  bg: 'bg-dos-danger/10',  label: 'Blocked' },
  in_progress:        { icon: Clock,         color: 'text-dos-blue',    bg: 'bg-dos-blue/10',    label: 'In Progress' },
  pending_approval:   { icon: Clock,         color: 'text-dos-warning', bg: 'bg-dos-warning/10', label: 'Pending Approval' },
  resolved:           { icon: CheckCircle,   color: 'text-dos-success', bg: 'bg-dos-success/10', label: 'Done' },
};

function homeNodeStatusKey(status) {
  return status === 'pending' ? 'in_progress' : status;
}

function memberInitial(name) {
  const s = String(name || '?').trim();
  return s ? s.charAt(0).toUpperCase() : '?';
}

function WaitingAvatar({ name }) {
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dos-border bg-dos-surface2 text-xs font-semibold text-dos-text"
      aria-hidden
    >
      {memberInitial(name)}
    </span>
  );
}

function pickPrimaryFocusTask(blocked, inProgress) {
  if (blocked.length) return blocked[0];
  const list = [...inProgress];
  if (!list.length) return null;
  const now = Date.now();
  list.sort((a, b) => {
    const da = a.due_date ? new Date(a.due_date).getTime() : Infinity;
    const db = b.due_date ? new Date(b.due_date).getTime() : Infinity;
    const aOver = da < now;
    const bOver = db < now;
    if (aOver !== bOver) return aOver ? -1 : 1;
    return da - db;
  });
  return list[0];
}

function daysPastDue(node) {
  if (!node?.due_date || node.status === 'resolved') return 0;
  const due = new Date(node.due_date);
  const now = new Date();
  if (due >= now) return 0;
  return Math.max(1, Math.ceil((now - due) / 86400000));
}

function FocusStatusPill({ node }) {
  if (!node) return null;
  const overdueDays = daysPastDue(node);
  if (overdueDays > 0) {
    return (
      <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-900">
        {overdueDays}D OVERDUE
      </span>
    );
  }
  if (node.status === 'blocked') {
    return (
      <span className="shrink-0 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-red-700">
        BLOCKED
      </span>
    );
  }
  const label = (STATUS_CONFIG[homeNodeStatusKey(node.status)] || STATUS_CONFIG.in_progress).label;
  return (
    <span className="shrink-0 rounded-full border border-dos-border bg-dos-surface2 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-dos-muted">
      {label}
    </span>
  );
}

function formatNodeStatusLabel(status) {
  const s = String(status || 'in_progress').replace(/_/g, ' ');
  return s.toLowerCase();
}

function StatCard({ label, value, sub, color = 'text-dos-text', icon: Icon }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dos-border bg-dos-surface px-4 py-3 shadow-sm">
      {Icon && (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-dos-accent2/15">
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
}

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
  const user = members.find((m) => m.id === userId);
  const userNodes = nodes.filter((n) => n.owner_id === userId);

  const copyableText = result ? buildStandupCopyText(result) : '';

  async function generate() {
    if (!userId) return;
    setLoading(true);
    try {
      const res = await apiPost('/standup/generate', { user_id: userId });
      setResult(res);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  }

  function copySummary() {
    if (copyableText) navigator.clipboard?.writeText(copyableText);
  }

  if (!user) return null;

  const placeholderQuote =
    '"This week, the team has successfully cleared major blockers. However, a few dependencies are still pending and could impact staging timelines."';

  return (
    <div className={`${CARD_SHELL} flex flex-col min-h-[520px]`}>
      <div className="flex items-center gap-2 mb-4">
        <Sparkles size={18} className="text-dos-accent shrink-0" />
        <h3 className="text-lg font-semibold text-dos-text">AI Standup Summary</h3>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto pr-1">
        {result ? (
          <div className="space-y-4">
            {result.standup?.summary_line && (
              <p className="text-sm text-dos-muted italic leading-relaxed min-h-[4.5rem]">
                {result.standup.summary_line}
              </p>
            )}
            {result.standup?.completed?.length > 0 && (
              <div>
                <div className="text-[10px] text-dos-success uppercase tracking-wider mb-1.5 font-semibold">Completed</div>
                <div className="space-y-1">
                  {result.standup.completed.map((item, i) => (
                    <div key={i} className="text-xs text-dos-text flex items-start gap-1.5">
                      <CheckCircle size={10} className="text-dos-success mt-0.5 shrink-0" />
                      {item.text}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {result.standup?.in_progress?.length > 0 && (
              <div>
                <div className="text-[10px] text-dos-blue uppercase tracking-wider mb-1.5 font-semibold">In Progress</div>
                <div className="space-y-1">
                  {result.standup.in_progress.map((item, i) => (
                    <div key={i} className="text-xs text-dos-text flex items-start gap-1.5">
                      <Clock size={10} className="text-dos-blue mt-0.5 shrink-0" />
                      <span>{item.text}{item.due_info ? <span className="text-dos-muted ml-1">· {item.due_info}</span> : null}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {result.standup?.blocked_by?.length > 0 && (
              <div>
                <div className="text-[10px] text-dos-danger uppercase tracking-wider mb-1.5 font-semibold">Blockers</div>
                <div className="space-y-1">
                  {result.standup.blocked_by.map((item, i) => (
                    <div key={i} className="text-xs text-dos-danger flex items-start gap-1.5">
                      <AlertTriangle size={10} className="mt-0.5 shrink-0" />
                      <span>{item.text}{item.blocked_by_person ? <span className="text-dos-danger/70 ml-1">· blocked by {item.blocked_by_person}</span> : null}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {result.standup?.next_steps?.length > 0 && (
              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1.5 font-semibold">Next Steps</div>
                <div className="space-y-1">
                  {result.standup.next_steps.map((item, i) => (
                    <div key={i} className="text-xs text-dos-text flex items-start gap-1.5">
                      <ArrowRight size={10} className="text-dos-muted mt-0.5 shrink-0" />
                      {item.text}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-dos-muted italic leading-relaxed min-h-[5.5rem] mb-4">
            {placeholderQuote}
          </p>
        )}

        {!result && (
          <p className="text-xs text-dos-muted mb-4">
            {userNodes.length} node{userNodes.length !== 1 ? 's' : ''} assigned to you. Generate your AI standup below.
          </p>
        )}
      </div>

      <div className="space-y-2 mt-2 shrink-0">
        <button
          type="button"
          onClick={generate}
          disabled={loading}
          className="btn-primary w-full justify-center"
        >
          {loading ? 'Generating…' : result ? 'Regenerate standup' : 'Generate Standup'}
        </button>
        {result && copyableText && (
          <button
            type="button"
            onClick={copySummary}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-dos-border py-2.5 text-xs text-dos-muted transition-colors hover:bg-dos-accent/5 hover:text-dos-text"
          >
            <Copy size={14} />
            Copy to clipboard
          </button>
        )}
      </div>
    </div>
  );
}

const ALL = ALL_WORKSPACE_ROLES;
const LEADERSHIP_QUICK_ACCESS = LEADERSHIP_WORKSPACE_ROLES;

export default function Home() {
  const { data } = useDummyData();
  const { data: health } = useHealthCheck();
  const { currentUserId, openDrawer } = useApp();
  const { workspaceRole } = useWorkspacePersona();
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const usePersonalHomeStats = !canBroadenScope || viewScope === 'personal';

  const nodes = data?.nodes || [];
  const members = data?.team_members || [];
  const currentUser = members.find((m) => m.id === currentUserId) || members[0];

  const deptScopedNodes = useMemo(() => {
    const d = currentUser?.department;
    if (!d) return [];
    return nodes.filter((n) => {
      const owner = members.find((m) => m.id === n.owner_id);
      return deptMatches(d, owner?.department);
    });
  }, [nodes, members, currentUser?.department]);

  const statsPool = useMemo(() => {
    if (viewScope === 'department') return deptScopedNodes;
    return nodes;
  }, [viewScope, deptScopedNodes, nodes]);
  const myNodes = nodes.filter((n) => n.owner_id === currentUserId);
  const myBlocked = myNodes.filter((n) => n.status === 'blocked');
  const myInProgress = myNodes.filter((n) => n.status === 'in_progress' || n.status === 'pending');

  const dependOnMe = useMemo(() => nodes.filter((n) =>
    (n.depends_on || []).some((depId) => {
      const dep = nodes.find((x) => x.id === depId);
      return dep?.owner_id === currentUserId;
    })
  ), [nodes, currentUserId]);

  const focusPrimaryTask = useMemo(
    () => pickPrimaryFocusTask(myBlocked, myInProgress),
    [myBlocked, myInProgress],
  );

  const totalBlocked = statsPool.filter((n) => n.status === 'blocked').length;
  const totalInProgress = statsPool.filter((n) => n.status === 'in_progress' || n.status === 'pending').length;
  const totalResolved = statsPool.filter((n) => n.status === 'resolved').length;
  const overdue = statsPool.filter((n) => n.status !== 'resolved' && new Date(n.due_date) < new Date()).length;

  const myResolved = myNodes.filter((n) => n.status === 'resolved').length;
  const myOverdue = myNodes.filter((n) => n.status !== 'resolved' && new Date(n.due_date) < new Date()).length;

  const healthStats = useMemo(() => {
    if (usePersonalHomeStats) {
      const denom = myNodes.length || 1;
      return [
        { label: 'Overall', value: Math.round((myResolved / denom) * 100), color: 'bg-dos-success' },
        { label: 'On time', value: Math.round(((myNodes.length - myOverdue) / denom) * 100), color: 'bg-dos-blue' },
        { label: 'Unblocked', value: Math.round(((myNodes.length - myBlocked.length) / denom) * 100), color: 'bg-dos-accent' },
      ];
    }
    return [
      { label: 'Overall', value: Math.round((totalResolved / (statsPool.length || 1)) * 100), color: 'bg-dos-success' },
      { label: 'On time', value: Math.round(((statsPool.length - overdue) / (statsPool.length || 1)) * 100), color: 'bg-dos-blue' },
      { label: 'Unblocked', value: Math.round(((statsPool.length - totalBlocked) / (statsPool.length || 1)) * 100), color: 'bg-dos-accent' },
    ];
  }, [usePersonalHomeStats, myNodes.length, myResolved, myOverdue, myBlocked.length, totalResolved, statsPool.length, overdue, totalBlocked]);

  const topStatCards = useMemo(() => {
    if (usePersonalHomeStats) {
      return [
        { label: 'My blocked', value: myBlocked.length, color: 'text-dos-danger', icon: AlertTriangle, sub: 'your nodes' },
        { label: 'My in progress', value: myInProgress.length, color: 'text-dos-blue', icon: Clock, sub: 'your nodes' },
        { label: 'My done', value: myResolved, color: 'text-dos-success', icon: CheckCircle, sub: 'your nodes' },
        { label: 'My overdue', value: myOverdue, color: 'text-dos-warning', icon: AlertTriangle, sub: 'past due' },
      ];
    }
    const broadSub = viewScope === 'department' ? 'your department' : 'org-wide';
    return [
      { label: 'Blocked', value: totalBlocked, color: 'text-dos-danger', icon: AlertTriangle, sub: broadSub },
      { label: 'In Progress', value: totalInProgress, color: 'text-dos-blue', icon: Clock, sub: broadSub },
      { label: 'Done', value: totalResolved, color: 'text-dos-success', icon: CheckCircle, sub: 'total' },
      { label: 'Overdue', value: overdue, color: 'text-dos-warning', icon: AlertTriangle, sub: 'past due date' },
    ];
  }, [usePersonalHomeStats, myBlocked.length, myInProgress.length, myResolved, myOverdue, totalBlocked, totalInProgress, totalResolved, overdue, viewScope]);

  const quickAccessItems = useMemo(() => {
    const items = [
      { label: 'Execution Map', path: '/execution/map', icon: Map, desc: 'View DAG', requiredWorkspaceRoles: ALL },
      { label: 'AI Assistant', path: '/intelligence/assistant', icon: Zap, desc: 'Ask anything', requiredWorkspaceRoles: ALL },
      { label: 'Insights', path: '/intelligence/insights', icon: TrendingUp, desc: 'Charts & analysis', requiredWorkspaceRoles: LEADERSHIP_QUICK_ACCESS },
      { label: 'Org Chart', path: '/people/org-chart', icon: Users, desc: 'Team structure', requiredWorkspaceRoles: ALL },
    ];
    return items.filter((i) => navItemAllowed(workspaceRole, i));
  }, [workspaceRole]);

  return (
    <div className="p-6 bg-dos-bg min-h-full w-full min-w-0">
      <div className="w-full max-w-none min-w-0">
        {/* Hero */}
        <div className="mb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h1 className="text-3xl font-semibold text-dos-text tracking-tight">
                {currentUser?.name
                  ? `Good morning, ${String(currentUser.name).trim().split(/\s+/)[0] || 'there'}`
                  : 'Welcome back'}
              </h1>
              <p className="text-sm text-dos-muted mt-1 max-w-2xl">
                {currentUser?.job_title || currentUser?.role || '—'} · {currentUser?.department || '—'} ·{' '}
                {data?.project?.name || 'Your workspace'}
              </p>
            </div>
            <ClockWidget health={health} />
          </div>
        </div>

        {/* Stats — personal by default; leaders can switch to organization */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <WorkspaceScopeToggle
            value={viewScope}
            onChange={setViewScope}
            canShow={canBroadenScope}
            broadScopeTarget={broadScopeTarget}
          />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          {topStatCards.map((s) => (
            <StatCard key={s.label} label={s.label} value={s.value} color={s.color} icon={s.icon} sub={s.sub} />
          ))}
        </div>

        {/* Main grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            {/* Your Focus + Others Depend on Me — stacked sections (reference layout, light theme) */}
            <div className="space-y-6">
              <div className={CARD_SHELL}>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-dos-text">Your Focus</h2>
                  <Link
                    to="/execution/tasks"
                    className="inline-flex items-center gap-1 text-xs font-medium text-dos-accent hover:underline"
                  >
                    See all in My Tasks <ArrowRight size={12} />
                  </Link>
                </div>
                {myNodes.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-dos-border bg-dos-surface2 py-8 text-center text-sm text-dos-muted">
                    No nodes assigned to you
                  </div>
                ) : !focusPrimaryTask ? (
                  <div className="rounded-lg border border-dashed border-dos-border bg-dos-surface2 py-8 text-center text-sm text-dos-muted">
                    No blocked or in-progress tasks in focus
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openDrawer(focusPrimaryTask.id)}
                    className="flex w-full items-center justify-between gap-4 rounded-xl border border-dos-border bg-dos-surface2 px-4 py-3.5 text-left transition-colors hover:border-dos-accent/25 hover:bg-dos-accent/5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {focusPrimaryTask.status === 'blocked' || daysPastDue(focusPrimaryTask) > 0 ? (
                        <AlertTriangle className="h-5 w-5 shrink-0 text-dos-warning" aria-hidden />
                      ) : (
                        <Clock className="h-5 w-5 shrink-0 text-dos-blue" aria-hidden />
                      )}
                      <span className="truncate text-sm font-medium text-dos-text">{focusPrimaryTask.title}</span>
                    </div>
                    <FocusStatusPill node={focusPrimaryTask} />
                  </button>
                )}
              </div>

              <div className={CARD_SHELL}>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-5 w-5 shrink-0 text-dos-muted" aria-hidden />
                    <h2 className="text-sm font-semibold text-dos-text">
                      Others Depend on Me
                      <span className="ml-1.5 font-normal text-dos-muted">
                        ({dependOnMe.length} blocking)
                      </span>
                    </h2>
                  </div>
                </div>
                {dependOnMe.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-dos-border bg-dos-surface2 py-8 text-center text-sm text-dos-muted">
                    No upstream work waiting on you right now
                  </div>
                ) : (
                  <div className="space-y-3">
                    {dependOnMe.slice(0, 8).map((n) => {
                      const requester = members.find((m) => m.id === n.owner_id);
                      const name = requester?.name || 'Team';
                      return (
                        <div
                          key={n.id}
                          className="rounded-xl border border-dos-border bg-dos-surface p-4 shadow-sm"
                        >
                          <div className="mb-3 flex items-start justify-between gap-3">
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <WaitingAvatar name={name} />
                              <p className="min-w-0 text-xs text-dos-muted">
                                <span className="font-medium text-dos-text">{name}</span>
                                {' '}
                                is waiting on this
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openDrawer(n.id)}
                              className="shrink-0 text-xs font-semibold text-dos-accent hover:underline"
                            >
                              View
                            </button>
                          </div>
                          <p className="mb-2 text-[15px] font-semibold leading-snug text-dos-text">{n.title}</p>
                          <p className="text-xs text-dos-muted">
                            Due {n.due_date?.slice(0, 10) || '—'}
                            {' · '}
                            {formatNodeStatusLabel(n.status)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className={CARD_SHELL}>
                <div className="text-lg font-semibold text-dos-text mb-4">Quick Access</div>
                <div className="space-y-1">
                  {quickAccessItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        className="group flex items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 transition-all hover:border-dos-accent/15 hover:bg-dos-accent/5"
                      >
                        <Icon size={15} className="text-dos-muted group-hover:text-dos-accent transition-colors shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-dos-text group-hover:text-dos-accent transition-colors">{item.label}</div>
                          <div className="text-[10px] text-dos-muted">{item.desc}</div>
                        </div>
                        <ArrowRight size={12} className="text-dos-muted opacity-60 group-hover:opacity-100 group-hover:text-dos-accent transition-all shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* Project Health — Team Health–style shell, same metrics + bars + footer */}
              <div className={CARD_SHELL}>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-dos-text">Project Health</h3>
                </div>
                <div className="space-y-5">
                  {healthStats.map((stat) => (
                    <div key={stat.label} className="flex items-center gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-sm font-medium text-dos-text">{stat.label}</span>
                          <span className="text-sm font-mono font-semibold text-dos-text tabular-nums">{stat.value}%</span>
                        </div>
                        <div className="h-2 w-full bg-[#efeef1] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${stat.color} transition-all duration-700`}
                            style={{ width: `${stat.value}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 border-t border-dos-border pt-4 text-xs text-dos-muted">
                  {workspaceRole === WORKSPACE_ROLE.CONTRIBUTOR
                    ? `${myNodes.length} node${myNodes.length !== 1 ? 's' : ''} assigned to you · ${members.length} team members`
                    : `${nodes.length} total nodes · ${members.length} team members`}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            <StandupCard userId={currentUserId} nodes={nodes} members={members} />
          </div>
        </div>
      </div>

      <AssistantFab />
    </div>
  );
}
