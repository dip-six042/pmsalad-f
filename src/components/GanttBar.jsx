// ============================================================================
// GanttBar — single horizontal bar with status color, progress fill,
// overdue dot, completed opacity, and click handler.
// ============================================================================
import React, { useRef, useState } from 'react';
import { Check } from 'lucide-react';

function toPct(v) { return `${v * 100}%`; }

export default function GanttBar({
  task,
  weekStart,      // JS Date of W1 start
  weekEnd,        // JS Date of Wn end
  statusColor,    // hex from payload
  onClick,
  rowHeight = 26,
  laneIndex = 0,
  showLabel = true,
}) {
  const ref = useRef(null);
  const [tip, setTip] = useState(null); // { x, y } viewport coords

  const total = weekEnd.getTime() - weekStart.getTime();
  if (total <= 0) return null;

  const MS_WEEK = 7 * 24 * 60 * 60 * 1000;

  const startMs = task.inferred_start_date ? new Date(task.inferred_start_date).getTime() : weekStart.getTime();
  const dueMs = task.due_date ? new Date(task.due_date).getTime() : startMs + MS_WEEK;
  const hasDue = !!task.due_date;

  // Clamp to visible window
  const barStart = Math.max(startMs, weekStart.getTime());
  const barEnd = Math.min(dueMs, weekEnd.getTime());
  if (barEnd <= barStart) return null;

  const left = (barStart - weekStart.getTime()) / total;
  const width = (barEnd - barStart) / total;

  const color = statusColor || '#64718C';
  const progress = task.subtask_progress?.total > 0
    ? task.subtask_progress.done / task.subtask_progress.total
    : 0;

  const dueStr = task.due_date ? new Date(task.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—';
  const startStr = task.inferred_start_date ? new Date(task.inferred_start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '—';
  const barHeight = rowHeight - 4;
  const topPx = laneIndex * rowHeight + 2;

  function handleEnter() {
    const r = ref.current?.getBoundingClientRect();
    if (r) setTip({ x: r.left, y: r.bottom + 6 });
  }

  return (
    <>
      <div
        ref={ref}
        onClick={(e) => { e.stopPropagation(); onClick?.(task.id); }}
        onMouseEnter={handleEnter}
        onMouseLeave={() => setTip(null)}
        className="absolute cursor-pointer transition-transform hover:-translate-y-px"
        style={{
          left: toPct(left),
          width: toPct(width),
          top: topPx,
          height: barHeight,
          opacity: task.is_done ? 0.45 : 1,
        }}
      >
        <div
          className="w-full h-full rounded-[3px] relative overflow-hidden"
          style={{
            background: `${color}28`,
            border: `1px solid ${color}`,
            borderStyle: hasDue ? 'solid' : 'dashed',
            boxShadow: tip ? `0 2px 6px ${color}40` : 'none',
          }}
        >
          {progress > 0 && (
            <div
              className="absolute top-0 left-0 h-full"
              style={{ width: toPct(progress), background: `${color}60` }}
            />
          )}
          {showLabel && (
            <div className="absolute inset-0 flex items-center px-1.5">
              <span className="text-[9px] font-medium text-dos-text truncate leading-none">
                {task.title}
              </span>
            </div>
          )}
        </div>
        {task.overdue && !task.finished_early && (
          <div
            className="absolute rounded-full bg-dos-danger"
            style={{ width: 7, height: 7, right: -3, top: barHeight / 2 - 3.5, border: '1.5px solid white' }}
          />
        )}
        {task.finished_early && (
          <div
            className="absolute rounded-full flex items-center justify-center"
            style={{
              width: 14,
              height: 14,
              right: -5,
              top: barHeight / 2 - 7,
              background: '#22C55E',
              border: '1.5px solid white',
            }}
          >
            <Check size={9} strokeWidth={3} className="text-white" />
          </div>
        )}
      </div>
      {tip && (
        <div
          className="fixed z-50 pointer-events-none bg-dos-surface border border-dos-border rounded-lg shadow-lg px-3 py-2 text-[11px] min-w-[180px] max-w-[260px]"
          style={{ left: Math.min(tip.x, window.innerWidth - 280), top: tip.y }}
        >
          <div className="font-semibold text-dos-text mb-1 truncate">{task.title}</div>
          <div className="text-dos-muted">Status: <span style={{ color }}>{task.workflow_status}</span></div>
          <div className="text-dos-muted">Start: {startStr}</div>
          <div className="text-dos-muted">Due: {dueStr}{!hasDue && <span className="text-dos-warning"> (none)</span>}</div>
          {task.subtask_progress?.total > 0 && (
            <div className="text-dos-muted">Subtasks: {task.subtask_progress.done}/{task.subtask_progress.total}</div>
          )}
          {task.completed_at && (
            <div className="text-dos-muted">Completed: {new Date(task.completed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div>
          )}
          {task.finished_early && <div className="font-medium" style={{ color: '#22C55E' }}>✓ Finished early</div>}
          {task.overdue && !task.finished_early && <div className="text-dos-danger font-medium">Overdue</div>}
        </div>
      )}
    </>
  );
}
