// ============================================================================
// GanttView — weekly timeline of a workspace, grouped by assignee or by task.
// Bars colored by workflow_status, overdue dot, progress fill, AI week themes,
// workload heatmap. Click a bar to open the existing TicketDetailPanel drawer.
// ============================================================================
import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users, ListTree, Sparkles } from 'lucide-react';
import { fetchAuthJSON, API } from '../lib/apiClient';
import GanttBar from '../components/GanttBar';

const ROW_HEIGHT = 26;
const NAME_COL_WIDTH = 180;
const MIN_TIMELINE_WIDTH = 780;

function fmtShort(iso) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function weeksBetween(fromIso, toIso) {
  const ms = new Date(toIso).getTime() - new Date(fromIso).getTime();
  return Math.max(0, Math.round(ms / (7 * 24 * 60 * 60 * 1000)));
}

/** Find the W-index the current moment falls in (1-based), or null if out of range. */
function currentWeekIndex(weeks) {
  const now = Date.now();
  for (const w of weeks) {
    const s = new Date(w.start).getTime();
    const e = new Date(w.end).getTime();
    if (now >= s && now < e) return w.index;
  }
  return null;
}

/** Count active (non-done) tasks intersecting each week. */
function computeWorkload(tasks, weeks) {
  return weeks.map((w) => {
    const wStart = new Date(w.start).getTime();
    const wEnd = new Date(w.end).getTime();
    const count = tasks.filter((t) => {
      if (t.is_done) return false;
      const s = t.inferred_start_date ? new Date(t.inferred_start_date).getTime() : wStart;
      const e = t.due_date ? new Date(t.due_date).getTime() : s + 7 * 24 * 60 * 60 * 1000;
      return e >= wStart && s < wEnd;
    }).length;
    return count;
  });
}

function workloadColor(count) {
  if (count === 0) return 'transparent';
  if (count <= 2) return 'rgb(var(--dos-accent) / 0.18)';
  if (count <= 4) return 'rgb(var(--dos-accent) / 0.38)';
  return 'rgb(var(--dos-accent) / 0.62)';
}

/** Pack overlapping bars into horizontal lanes so they don't stack on top of each other. */
function assignLanes(tasks, fallbackStartMs) {
  const MS_WEEK = 7 * 24 * 60 * 60 * 1000;
  const sorted = [...tasks].sort((a, b) => {
    const as = a.inferred_start_date ? new Date(a.inferred_start_date).getTime() : fallbackStartMs;
    const bs = b.inferred_start_date ? new Date(b.inferred_start_date).getTime() : fallbackStartMs;
    return as - bs;
  });
  const laneEnds = [];
  const laneByTask = {};
  for (const t of sorted) {
    const s = t.inferred_start_date ? new Date(t.inferred_start_date).getTime() : fallbackStartMs;
    const e = t.due_date ? new Date(t.due_date).getTime() : s + MS_WEEK;
    let placed = -1;
    for (let i = 0; i < laneEnds.length; i++) {
      if (laneEnds[i] <= s) { laneEnds[i] = e; placed = i; break; }
    }
    if (placed === -1) { laneEnds.push(e); placed = laneEnds.length - 1; }
    laneByTask[t.id] = placed;
  }
  return { laneCount: Math.max(1, laneEnds.length), laneByTask };
}

export default function GanttView({ projectId, workspaceMeta, onOpenTask }) {
  const [rowMode, setRowMode] = useState('assignee'); // 'assignee' | 'task'

  const { data, isLoading } = useQuery({
    queryKey: ['gantt', projectId],
    queryFn: () => fetchAuthJSON(`${API}/kanban/gantt?project_id=${projectId}`),
    enabled: !!projectId,
    staleTime: 20_000,
  });

  const weeks = data?.weeks || [];
  const tasks = data?.tasks || [];
  const members = data?.members || [];
  const statusColors = data?.status_colors || {};

  // Fire week-themes once per payload identity.
  const [themes, setThemes] = useState({});
  const [themesLoading, setThemesLoading] = useState(false);
  useEffect(() => {
    if (!projectId || !weeks.length || !tasks.length) { setThemes({}); return; }
    const payload = weeks.map((w) => {
      const wStart = new Date(w.start).getTime();
      const wEnd = new Date(w.end).getTime();
      const titles = tasks
        .filter((t) => {
          const s = t.inferred_start_date ? new Date(t.inferred_start_date).getTime() : wStart;
          const e = t.due_date ? new Date(t.due_date).getTime() : s + 7 * 24 * 60 * 60 * 1000;
          return e >= wStart && s < wEnd;
        })
        .map((t) => t.title);
      return { week_index: w.index, task_titles: titles };
    });
    setThemesLoading(true);
    fetchAuthJSON(`${API}/kanban/gantt/week-themes`, {
      method: 'POST',
      body: JSON.stringify({ project_id: projectId, weeks: payload }),
    })
      .then((r) => setThemes(r?.themes || {}))
      .catch(() => setThemes({}))
      .finally(() => setThemesLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, data?.workspace_start, data?.workspace_end, tasks.length]);

  const workload = useMemo(() => computeWorkload(tasks, weeks), [tasks, weeks]);
  const weeksRemaining = useMemo(() => {
    if (!data?.workspace_end) return 0;
    return weeksBetween(new Date().toISOString(), data.workspace_end);
  }, [data?.workspace_end]);

  const nowIdx = useMemo(() => currentWeekIndex(weeks), [weeks]);

  const memberById = useMemo(() => Object.fromEntries(members.map((m) => [m.id, m])), [members]);

  const rows = useMemo(() => {
    if (!data) return [];
    if (rowMode === 'task') {
      const MS_WEEK = 7 * 24 * 60 * 60 * 1000;
      const sorted = [...tasks].sort((a, b) => {
        const aStart = a.inferred_start_date
          ? new Date(a.inferred_start_date).getTime()
          : (a.due_date ? new Date(a.due_date).getTime() - MS_WEEK * 2 : Infinity);
        const bStart = b.inferred_start_date
          ? new Date(b.inferred_start_date).getTime()
          : (b.due_date ? new Date(b.due_date).getTime() - MS_WEEK * 2 : Infinity);
        if (aStart !== bStart) return aStart - bStart;
        const aDue = a.due_date ? new Date(a.due_date).getTime() : Infinity;
        const bDue = b.due_date ? new Date(b.due_date).getTime() : Infinity;
        return aDue - bDue;
      });
      return sorted.map((t) => ({
        key: `task_${t.id}`,
        label: t.title,
        owners: t.owner_ids.map((id) => memberById[id]).filter(Boolean),
        tasks: [t],
      }));
    }
    // assignee mode
    const byOwner = new Map();
    for (const t of tasks) {
      const owners = t.owner_ids.length ? t.owner_ids : ['__unassigned'];
      for (const oid of owners) {
        if (!byOwner.has(oid)) byOwner.set(oid, []);
        byOwner.get(oid).push(t);
      }
    }
    const out = [];
    for (const m of members) {
      const list = byOwner.get(m.id);
      if (list?.length) out.push({ key: `owner_${m.id}`, label: m.name, owners: [m], tasks: list });
    }
    const unassigned = byOwner.get('__unassigned');
    if (unassigned?.length) {
      out.push({ key: 'owner__unassigned', label: 'Unassigned', owners: [], tasks: unassigned });
    }
    return out;
  }, [data, tasks, members, rowMode, memberById]);

  if (!projectId) {
    return <div className="p-8 text-sm text-dos-muted">Select a workspace to view its Gantt.</div>;
  }
  if (isLoading) {
    return <div className="p-8 text-sm text-dos-muted">Loading Gantt…</div>;
  }
  if (!data) {
    return <div className="p-8 text-sm text-dos-muted">No data.</div>;
  }

  const workspaceStart = new Date(data.workspace_start);
  const workspaceEnd = new Date(data.workspace_end);
  const colCount = weeks.length || 1;
  const colWidthPct = 100 / colCount;

  return (
    <div className="p-4 overflow-x-auto">
      {/* Header */}
      <div className="flex items-end justify-between mb-4 gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold">
            {fmtShort(data.workspace_start)} → {fmtShort(data.workspace_end)}
          </div>
          <div className="text-lg font-semibold text-dos-text">
            {data.workspace_name}
          </div>
          <div className="text-xs text-dos-muted mt-0.5">
            {weeksRemaining > 0 ? `${weeksRemaining} weeks remaining` : 'Quarter complete'} · {weeks.length} weeks total · {tasks.length} tasks
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Legend */}
          <div className="hidden md:flex items-center gap-2.5 text-[11px] text-dos-muted">
            {members.slice(0, 6).map((m) => (
              <span key={m.id} className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ background: m.color }} />
                {m.name}
              </span>
            ))}
            {members.length > 6 && <span>+{members.length - 6}</span>}
          </div>
          {/* Row-mode toggle */}
          <div className="flex items-center bg-dos-surface2 border border-dos-border rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setRowMode('assignee')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${rowMode === 'assignee' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
              title="Group rows by assignee"
            >
              <Users size={11} /> By person
            </button>
            <button
              type="button"
              onClick={() => setRowMode('task')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${rowMode === 'task' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
              title="Group rows by task"
            >
              <ListTree size={11} /> By task
            </button>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="border border-dos-border rounded-xl bg-dos-surface overflow-hidden" style={{ minWidth: MIN_TIMELINE_WIDTH }}>
        {/* Week number row */}
        <div className="flex border-b border-dos-border bg-dos-surface2/60">
          <div style={{ width: NAME_COL_WIDTH }} className="shrink-0 px-3 py-2 text-[10px] uppercase tracking-wider text-dos-muted font-semibold">
            {rowMode === 'assignee' ? 'Team' : 'Task'}
          </div>
          <div className="flex-1 relative">
            <div className="flex">
              {weeks.map((w) => (
                <div
                  key={w.index}
                  className={`text-center py-2 text-[10px] font-semibold ${w.index === nowIdx ? 'text-dos-accent' : 'text-dos-muted'}`}
                  style={{ width: `${colWidthPct}%` }}
                >
                  {w.label}
                  {w.index === nowIdx && <div className="text-[8px] tracking-wide font-bold">NOW</div>}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* AI theme strip */}
        <div className="flex border-b border-dos-border bg-dos-accent/5">
          <div style={{ width: NAME_COL_WIDTH }} className="shrink-0 px-3 py-1.5 text-[10px] text-dos-muted font-medium flex items-center gap-1">
            <Sparkles size={10} /> {themesLoading ? 'Summarizing…' : 'Weekly theme'}
          </div>
          <div className="flex-1 flex">
            {weeks.map((w) => (
              <div
                key={w.index}
                className="text-[9px] text-dos-text px-1.5 py-1.5 border-l border-dos-border/60 truncate"
                style={{ width: `${colWidthPct}%` }}
                title={themes[String(w.index)] || ''}
              >
                {themes[String(w.index)] || <span className="text-dos-muted">—</span>}
              </div>
            ))}
          </div>
        </div>

        {/* Workload heatmap stripe */}
        <div className="flex border-b border-dos-border">
          <div style={{ width: NAME_COL_WIDTH }} className="shrink-0 px-3 py-1 text-[10px] text-dos-muted font-medium">
            Workload
          </div>
          <div className="flex-1 flex">
            {weeks.map((w, i) => (
              <div
                key={w.index}
                className="h-3 border-l border-dos-border/40"
                style={{ width: `${colWidthPct}%`, background: workloadColor(workload[i]) }}
                title={`${workload[i]} active task${workload[i] === 1 ? '' : 's'} in ${w.label}`}
              />
            ))}
          </div>
        </div>

        {/* Rows */}
        <div className="relative">
          {/* NOW vertical line */}
          {nowIdx != null && (
            <div
              className="absolute top-0 bottom-0 pointer-events-none"
              style={{
                left: `calc(${NAME_COL_WIDTH}px + ${(nowIdx - 1) * colWidthPct}% + ${colWidthPct / 2}%)`,
                width: 1,
                background: 'rgb(var(--dos-accent) / 0.55)',
                zIndex: 5,
              }}
            />
          )}

          {rows.length === 0 && (
            <div className="px-6 py-10 text-sm text-dos-muted italic text-center">
              No tasks in this workspace yet.
            </div>
          )}

          {rows.map((row) => {
            const { laneCount, laneByTask } = assignLanes(row.tasks, workspaceStart.getTime());
            const rowPx = laneCount * ROW_HEIGHT + 4;
            return (
              <div key={row.key} className="flex border-b border-dos-border/50 last:border-b-0">
                <div
                  style={{ width: NAME_COL_WIDTH, minHeight: rowPx }}
                  className="shrink-0 px-3 py-1.5 flex items-center gap-1.5 text-[11px] text-dos-text"
                >
                  {row.owners.length > 0 && (
                    <span className="flex items-center gap-0.5">
                      {row.owners.slice(0, 3).map((o) => (
                        <span key={o.id} className="w-2 h-2 rounded-full" style={{ background: o.color }} />
                      ))}
                    </span>
                  )}
                  <span className="truncate font-medium">{row.label}</span>
                </div>
                <div className="flex-1 relative" style={{ minHeight: rowPx }}>
                  {/* week grid lines */}
                  <div className="absolute inset-0 flex pointer-events-none">
                    {weeks.map((w) => (
                      <div key={w.index} className="border-l border-dos-border/25" style={{ width: `${colWidthPct}%` }} />
                    ))}
                  </div>
                  {row.tasks.map((t) => (
                    <GanttBar
                      key={`${row.key}_${t.id}`}
                      task={t}
                      weekStart={workspaceStart}
                      weekEnd={workspaceEnd}
                      statusColor={statusColors[t.workflow_status]}
                      rowHeight={ROW_HEIGHT}
                      laneIndex={laneByTask[t.id] || 0}
                      showLabel={rowMode === 'assignee'}
                      onClick={onOpenTask}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
