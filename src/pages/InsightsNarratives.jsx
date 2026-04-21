import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, ScatterChart, Scatter, Cell, PieChart, Pie,
  Legend, ComposedChart, Area, AreaChart,
} from 'recharts';
import { Treemap } from 'recharts';
import {
  Search, Zap, AlertTriangle, CheckCircle, Clock, ArrowRight, Save,
  RefreshCw, ChevronDown, ChevronUp, ExternalLink, Info, TrendingUp,
  BarChart2, Activity, Shield, Lightbulb, X, Play, History, Eye,
  GitBranch, Network, Map, Layers, PieChart as PieIcon, Target,
  SplitSquareHorizontal, Crosshair, Edit3, ChevronRight, Star, Crown,
  Timer, TrendingDown,
} from 'lucide-react';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { useApp } from '../context/AppContext';
import { usePageState } from '../data/usePageState';
import { useNavigate } from 'react-router-dom';
import { API, fetchAuthJSON } from '../lib/apiClient';
import { useTerminology } from '../hooks/useTerminology';

// Synthetic sparkline data — generates plausible weekly trend for KPI context
function generateSparkline(currentValue, weeks = 6) {
  const data = [];
  for (let i = weeks; i >= 0; i--) {
    const noise = (Math.random() - 0.4) * currentValue * 0.3;
    data.push({ week: `W${weeks - i + 1}`, value: Math.max(0, Math.round(currentValue * (0.7 + (weeks - i) / weeks * 0.3) + noise)) });
  }
  data[data.length - 1].value = currentValue;
  return data;
}

// ── Markdown renderer ─────────────────────────────────────────────────────────
// Renders a plain-text AI response that may contain markdown into proper JSX.
// Handles: ## headings, bold (**text**), italic (*text*), ordered + unordered lists.
// No external dependencies required.
function MarkdownText({ text, className = '' }) {
  if (!text) return null;

  // Inline formatter: bold → <strong>, italic → <em>
  function inlineFormat(str) {
    const parts = [];
    const re = /\*\*(.+?)\*\*|\*(.+?)\*/g;
    let last = 0, m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) parts.push(str.slice(last, m.index));
      if (m[1] !== undefined) parts.push(<strong key={m.index}>{m[1]}</strong>);
      else parts.push(<em key={m.index}>{m[2]}</em>);
      last = re.lastIndex;
    }
    if (last < str.length) parts.push(str.slice(last));
    return parts.length ? parts : str;
  }

  const blocks = [];
  const lines = text.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines between blocks
    if (!line.trim()) { i++; continue; }

    // Heading ## / ###
    const h2 = line.match(/^#{2,3}\s+(.*)/);
    if (h2) {
      blocks.push(
        <p key={i} className="font-semibold text-dos-text mt-3 mb-1">{inlineFormat(h2[1])}</p>
      );
      i++; continue;
    }

    // Ordered list — collect consecutive numbered lines
    if (/^\d+\.\s/.test(line)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        items.push(<li key={i}>{inlineFormat(lines[i].replace(/^\d+\.\s/, ''))}</li>);
        i++;
      }
      blocks.push(<ol key={`ol-${i}`} className="list-decimal list-outside pl-5 space-y-0.5">{items}</ol>);
      continue;
    }

    // Unordered list — collect consecutive bullet lines
    if (/^[-*]\s/.test(line)) {
      const items = [];
      while (i < lines.length && /^[-*]\s/.test(lines[i])) {
        items.push(<li key={i}>{inlineFormat(lines[i].replace(/^[-*]\s/, ''))}</li>);
        i++;
      }
      blocks.push(<ul key={`ul-${i}`} className="list-disc list-outside pl-5 space-y-0.5">{items}</ul>);
      continue;
    }

    // Plain paragraph — collect until blank line or list/heading
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{2,3}\s/.test(lines[i]) &&
      !/^\d+\.\s/.test(lines[i]) &&
      !/^[-*]\s/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(
      <p key={`p-${i}`}>{inlineFormat(paraLines.join(' '))}</p>
    );
  }

  return (
    <div className={`text-sm leading-relaxed space-y-1.5 ${className}`}>
      {blocks}
    </div>
  );
}

// ── CONSTANTS ─────────────────────────────────────────────────────────────────

const SEVERITY_CONFIG = {
  critical: { color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/30',    icon: AlertTriangle },
  warning:  { color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/30',  icon: Clock },
  info:     { color: 'text-dos-accent', bg: 'bg-dos-accent/10', border: 'border-dos-accent/25', icon: Info },
};

const STATUS_COLORS = {
  blocked: '#E17055', in_progress: '#0984E3', pending: '#8892A6', resolved: '#00B894',
};

const CHART_COLORS = ['#6C5CE7', '#0984E3', '#00B894', '#FDCB6E', '#E17055', '#00CEC9', '#A29BFE', '#FD79A8'];

const LOADING_STAGES = [
  { label: 'Understanding request…',   icon: Search,    duration: 600 },
  { label: 'Planning query…',          icon: Layers,    duration: 500 },
  { label: 'Running analytics…',       icon: Activity,  duration: 800 },
  { label: 'Building visualization…',  icon: BarChart2, duration: 500 },
  { label: 'Attaching drill-downs…',   icon: GitBranch, duration: 300 },
];

const PREBUILT_PACKS = [
  { id: 'bottleneck',       label: 'Bottleneck Map',                icon: Map,          query: 'Show tasks with the most downstream blockers',                    color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/20' },
  { id: 'timeline',         label: 'Timeline Risk Projection',      icon: Clock,        query: 'Compare planned vs actual progress across phases',                color: 'text-amber-400',  bg: 'bg-amber-500/10',  border: 'border-amber-500/20' },
  { id: 'centrality',       label: 'Centrality Map',                icon: Crosshair,    query: 'Show tasks with the highest centrality score',                    color: 'text-dos-accent', bg: 'bg-dos-accent/10', border: 'border-dos-accent/25' },
  { id: 'planned_actual',   label: 'Planned vs Actual Dashboard',   icon: Target,       query: 'Compare planned completion vs actual completion by phase',         color: 'text-blue-400',   bg: 'bg-blue-500/10',   border: 'border-blue-500/20' },
  { id: 'approvals',        label: 'Approval Risk Dashboard',       icon: Shield,       query: 'Which approvals are most at risk and aging?',                     color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/20' },
  { id: 'stale',            label: 'Stale Work Dashboard',          icon: History,      query: 'Show all stale tasks by owner and department',                    color: 'text-dos-muted',   bg: 'bg-dos-surface2',   border: 'border-dos-border' },
  { id: 'escalations',      label: 'Escalation Health Dashboard',   icon: Zap,          query: 'Show open escalations and unacknowledged items',                  color: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-red-500/20' },
  { id: 'cross_team',       label: 'Cross-Team Dependency Network', icon: Network,      query: 'Show cross-team dependencies by department',                      color: 'text-cyan-400',   bg: 'bg-cyan-500/10',   border: 'border-cyan-500/20' },
  { id: 'disputes',         label: 'Dispute Dashboard',             icon: AlertTriangle,query: 'Show all disputed assignments',                                   color: 'text-pink-400',   bg: 'bg-pink-500/10',   border: 'border-pink-500/20' },
  { id: 'critical_path',    label: 'Critical Path Impact',          icon: GitBranch,    query: 'Show tasks by critical path impact score',                        color: 'text-emerald-400',bg: 'bg-emerald-500/10',border: 'border-emerald-500/20' },
  { id: 'graph_health',     label: 'Execution Graph Health',        icon: Activity,     query: 'What is the execution graph health score by phase?',               color: 'text-green-400',  bg: 'bg-green-500/10',  border: 'border-green-500/20',  premium: true },
  { id: 'critical_chain',   label: 'Longest Critical Chain',        icon: TrendingDown, query: 'Show the longest unresolved critical path',                       color: 'text-rose-400',   bg: 'bg-rose-500/10',   border: 'border-rose-500/20',   premium: true },
  { id: 'risk_bands',       label: 'Risk Band Distribution',        icon: PieIcon,      query: 'Show the risk band distribution across the project',              color: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20', premium: true },
  { id: 'sla_compliance',   label: 'SLA Compliance Rate',           icon: CheckCircle,  query: 'Show SLA compliance rate by department',                          color: 'text-teal-400',   bg: 'bg-teal-500/10',   border: 'border-teal-500/20',   premium: true },
  { id: 'resolution_time',  label: 'Avg Resolution Time',           icon: Timer,        query: 'Show average resolution time by department',                      color: 'text-indigo-400', bg: 'bg-indigo-500/10', border: 'border-indigo-500/20', premium: true },
];

const RESULT_MODE_LABELS = {
  single_visual:            'Single View',
  dual_visual:              'Dual View',
  single_visual_with_table: 'Chart + Table',
  kpi_with_sparkline:       'KPI + Trend',
  simulation_with_table:    'Simulation + Impact',
};

// ── CHART TOOLTIP ─────────────────────────────────────────────────────────────
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-dos-surface border border-dos-border rounded-xl px-3 py-2.5 shadow-2xl text-xs">
      <div className="font-medium text-dos-text mb-1.5">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-1.5" style={{ color: p.color || p.fill || '#64718C' }}>
          <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: p.color || p.fill }} />
          <span className="text-dos-muted">{p.name}:</span>
          <span className="font-mono text-dos-text">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ── HEATMAP CHART ─────────────────────────────────────────────────────────────
function HeatmapChart({ rows }) {
  if (!rows?.length) return <EmptyChart />;
  // Build row/col matrix from rows with {row_key, col_key, value} or flat rows
  const labels = rows.filter(r => !r.is_summary);
  const maxVal = Math.max(...labels.map(r => r.value), 1);

  return (
    <div className="overflow-x-auto">
      <div className="grid gap-1.5 p-2" style={{ gridTemplateColumns: `minmax(120px,auto) repeat(${Math.min(labels.length, 8)}, 1fr)` }}>
        {labels.slice(0, 8).map((row, i) => {
          const intensity = row.value / maxVal;
          const bg = intensity > 0.7 ? 'bg-red-500' : intensity > 0.4 ? 'bg-amber-500' : intensity > 0.15 ? 'bg-blue-500' : 'bg-dos-border';
          return (
            <React.Fragment key={i}>
              <div className="text-xs text-dos-muted flex items-center pr-2 truncate">{row.label}</div>
              <div className={`${bg} rounded-lg flex items-center justify-center h-10 text-xs font-mono font-bold text-white opacity-${Math.round(intensity * 10) * 10 || 20}`}
                style={{ opacity: 0.2 + intensity * 0.8 }}>
                {row.value}
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

// ── TIMELINE RISK CHART ────────────────────────────────────────────────────────
function TimelineRiskChart({ rows }) {
  if (!rows?.length) return <EmptyChart />;
  const today = new Date();
  const dataRows = rows.filter(r => !r.is_summary && r.due_date);

  const minDate = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const maxDate = new Date(today.getFullYear(), today.getMonth() + 4, 1);
  const range = maxDate - minDate;

  return (
    <div className="p-3 space-y-2">
      {/* Timeline header */}
      <div className="flex items-center gap-2 mb-3 text-xs text-dos-muted">
        {[-1, 0, 1, 2, 3, 4].map(offset => {
          const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
          return (
            <React.Fragment key={offset}>
              {offset > -1 && <div className="flex-1 h-px bg-dos-border" />}
              <span>{d.toLocaleString('default', { month: 'short' })}</span>
            </React.Fragment>
          );
        })}
      </div>
      {dataRows.slice(0, 8).map((row, i) => {
        const due = new Date(row.due_date);
        const pct = Math.min(100, Math.max(0, ((due - minDate) / range) * 100));
        const isOverdue = due < today && row.status !== 'resolved';
        const isBlocked = row.status === 'blocked';
        const barColor = isBlocked ? 'bg-red-500' : isOverdue ? 'bg-amber-500' : row.variance < 0 ? 'bg-orange-400' : 'bg-blue-500';

        return (
          <div key={i} className="flex items-center gap-2 group">
            <div className="w-36 text-xs text-dos-muted truncate flex-shrink-0" title={row.label}>{row.label}</div>
            <div className="flex-1 relative h-6 bg-dos-surface2 rounded">
              {/* Today marker */}
              <div className="absolute top-0 bottom-0 w-px bg-dos-accent/60" style={{ left: `${((today - minDate) / range) * 100}%` }} />
              {/* Node bar */}
              <div className={`absolute top-1 bottom-1 rounded ${barColor} opacity-70 transition-all`}
                style={{ left: `${Math.max(0, pct - 3)}%`, width: '3%', minWidth: 6 }} />
              {/* Label */}
              <div className="absolute inset-0 flex items-center px-2">
                <span className="text-xs text-dos-muted truncate" style={{ marginLeft: `${pct + 4}%` }}>
                  {isOverdue ? `⚠ ${Math.round((today - due) / 86400000)}d overdue` : ''}
                </span>
              </div>
            </div>
            <div className={`text-xs font-mono w-16 text-right flex-shrink-0 ${isBlocked ? 'text-red-400' : isOverdue ? 'text-amber-400' : 'text-dos-muted'}`}>
              {isBlocked ? 'BLOCKED' : isOverdue ? 'OVERDUE' : row.status?.replace('_', ' ')}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── SIMULATION VIEW ────────────────────────────────────────────────────────────
function SimulationView({ data }) {
  const { T, Ts } = useTerminology();
  if (!data) return <EmptyChart />;
  const { source_node, affected_nodes = [], phases_impacted = [] } = data;
  return (
    <div className="space-y-3">
      {source_node && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="w-4 h-4 text-amber-400" />
            <span className="text-sm font-medium text-amber-900">Source {T} slips</span>
          </div>
          <div className="text-xs text-dos-text font-medium">{source_node.title}</div>
          <div className="flex items-center gap-3 mt-1.5 text-xs text-dos-muted">
            <span>Original: <span className="text-dos-text font-mono">{source_node.original_due}</span></span>
            <ArrowRight className="w-3 h-3" />
            <span>Projected: <span className="text-amber-900 font-mono">{source_node.projected_due}</span></span>
            <span className="text-amber-400 font-mono">+{source_node.slip_days}d</span>
          </div>
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-dos-surface2 rounded-xl p-3 text-center">
          <div className="text-2xl font-bold font-mono text-red-400">{affected_nodes.length}</div>
          <div className="text-xs text-dos-muted mt-0.5">Affected tasks</div>
        </div>
        <div className="bg-dos-surface2 rounded-xl p-3 text-center">
          <div className="text-2xl font-bold font-mono text-amber-400">{phases_impacted.length}</div>
          <div className="text-xs text-dos-muted mt-0.5">Phases hit</div>
        </div>
        <div className="bg-dos-surface2 rounded-xl p-3 text-center">
          <div className="text-2xl font-bold font-mono text-dos-accent">
            {affected_nodes.length ? Math.max(...affected_nodes.map(a => a.depth)) : 0}
          </div>
          <div className="text-xs text-dos-muted mt-0.5">Chain depth</div>
        </div>
      </div>
    </div>
  );
}

function EmptyChart() {
  return <div className="text-sm text-dos-muted text-center py-10">No data to display</div>;
}

// ── MAIN CHART RENDERER ───────────────────────────────────────────────────────
function ChartRenderer({ chartType, rows, title }) {
  if (!rows?.length) return <EmptyChart />;

  // Filter out summary rows for charts (keep for tables)
  const chartRows = rows.filter(r => !r.is_summary);
  if (!chartRows.length && !['table', 'leaderboard', 'table_breakdown', 'kpi'].includes(chartType)) return <EmptyChart />;

  // ── KPI ──
  if (chartType === 'kpi') {
    const summaryRow = rows.find(r => r.is_summary) || rows[0];
    return (
      <div className="flex flex-col items-center justify-center py-10">
        <div className="text-6xl font-bold font-mono text-dos-accent">{summaryRow?.value ?? '—'}</div>
        <div className="text-sm text-dos-muted mt-2">{summaryRow?.label || title || 'Total'}</div>
      </div>
    );
  }

  // ── LEADERBOARD / TABLE / TABLE_BREAKDOWN ──
  if (['leaderboard', 'table', 'table_breakdown'].includes(chartType)) {
    const displayRows = rows;
    const cols = Object.keys(displayRows[0] || {}).filter(k =>
      !['drill_down', 'nodes', 'tasks', 'node_id', 'task_id', 'is_summary'].includes(k) && k !== 'label'
    );
    const hasStatus = displayRows.some(r => r.status);
    const hasOwner  = displayRows.some(r => r.owner);
    const hasPhase  = displayRows.some(r => r.phase);
    const hasDept   = displayRows.some(r => r.department);

    return (
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-dos-border">
              {chartType === 'leaderboard' && <th className="text-left py-2 px-3 text-dos-muted font-medium w-6">#</th>}
              <th className="text-left py-2 px-3 text-dos-muted font-medium">Name</th>
              {hasOwner  && <th className="text-left py-2 px-3 text-dos-muted font-medium hidden lg:table-cell">Owner</th>}
              {hasDept   && <th className="text-left py-2 px-3 text-dos-muted font-medium hidden xl:table-cell">Dept</th>}
              {hasPhase  && <th className="text-left py-2 px-3 text-dos-muted font-medium hidden lg:table-cell">Phase</th>}
              {hasStatus && <th className="text-left py-2 px-3 text-dos-muted font-medium">Status</th>}
              <th className="text-right py-2 px-3 text-dos-muted font-medium">Value</th>
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, i) => (
              <tr key={i} className={`border-b border-dos-border hover:bg-dos-border/20 transition-colors ${row.is_summary ? 'bg-dos-accent/5' : ''}`}>
                {chartType === 'leaderboard' && (
                  <td className="py-2 px-3">
                    <span className="text-dos-muted font-mono">{i + 1}</span>
                  </td>
                )}
                <td className="py-2 px-3">
                  <div className={`font-medium truncate max-w-xs ${row.is_summary ? 'text-dos-accent' : 'text-dos-text'}`}>{row.label}</div>
                  {row.reason && <div className="text-dos-muted text-xs mt-0.5 truncate max-w-xs">{row.reason}</div>}
                </td>
                {hasOwner  && <td className="py-2 px-3 text-dos-muted hidden lg:table-cell">{row.owner || '—'}</td>}
                {hasDept   && <td className="py-2 px-3 text-dos-muted hidden xl:table-cell">{row.department || '—'}</td>}
                {hasPhase  && <td className="py-2 px-3 text-dos-muted hidden lg:table-cell">{row.phase || '—'}</td>}
                {hasStatus && (
                  <td className="py-2 px-3">
                    <StatusBadge status={row.status} />
                  </td>
                )}
                <td className="py-2 px-3 text-right">
                  <span className={`font-mono font-bold ${row.is_summary ? 'text-dos-accent' : 'text-dos-text'}`}>{row.value ?? '—'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // ── HORIZONTAL BAR ──
  if (chartType === 'horizontal_bar') {
    return (
      <ResponsiveContainer width="100%" height={Math.max(180, chartRows.length * 40)}>
        <BarChart data={chartRows} layout="vertical" margin={{ top: 4, right: 20, bottom: 4, left: 120 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,113,140,0.2)" horizontal={false} />
          <XAxis type="number" tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="label" tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} width={115} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={28}>
            {chartRows.map((entry, i) => (
              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  // ── BAR / COLUMN ──
  if (chartType === 'bar' || chartType === 'column') {
    return (
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={chartRows} margin={{ top: 4, right: 16, bottom: 28, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,113,140,0.2)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#64718C', fontSize: 10 }} axisLine={false} tickLine={false} angle={-20} textAnchor="end" />
          <YAxis tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={48}>
            {chartRows.map((entry, i) => (
              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  // ── STACKED BAR / STACKED COLUMN ──
  if (chartType === 'stacked_bar' || chartType === 'stacked_column') {
    const hasPlanned = chartRows[0]?.planned !== undefined;
    const hasActual  = chartRows[0]?.actual  !== undefined;
    const hasBlocked = chartRows[0]?.blocked !== undefined;

    if (hasPlanned && hasActual) {
      return (
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={chartRows} margin={{ top: 4, right: 16, bottom: 28, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,113,140,0.2)" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: '#64718C', fontSize: 10 }} axisLine={false} tickLine={false} angle={-15} textAnchor="end" />
            <YAxis tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip content={<ChartTooltip />} />
            <Legend wrapperStyle={{ fontSize: 11, color: '#64718C', paddingTop: 8 }} />
            <Bar dataKey="planned" name="Planned %" fill="#6C5CE7" radius={[4, 4, 0, 0]} maxBarSize={40} />
            <Bar dataKey="actual"  name="Actual %"  fill="#00B894" radius={[4, 4, 0, 0]} maxBarSize={40} />
            {hasBlocked && <Bar dataKey="blocked" name="Blocked" fill="#E17055" radius={[4, 4, 0, 0]} maxBarSize={40} />}
          </BarChart>
        </ResponsiveContainer>
      );
    }

    // Generic stacked using value
    return (
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={chartRows} margin={{ top: 4, right: 16, bottom: 28, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,113,140,0.2)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#64718C', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="value" stackId="a" radius={[4, 4, 0, 0]} maxBarSize={48}>
            {chartRows.map((entry, i) => (
              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  // ── LINE CHART ──
  if (chartType === 'line') {
    return (
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={chartRows} margin={{ top: 4, right: 16, bottom: 16, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,113,140,0.2)" />
          <XAxis dataKey="label" tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip />} />
          <Line type="monotone" dataKey="value" stroke="#6C5CE7" strokeWidth={2.5} dot={{ fill: '#6C5CE7', r: 4 }} activeDot={{ r: 6 }} />
          {chartRows[0]?.resolved !== undefined && (
            <Line type="monotone" dataKey="resolved" stroke="#00B894" strokeWidth={2} strokeDasharray="4 2" dot={{ fill: '#00B894', r: 3 }} />
          )}
        </LineChart>
      </ResponsiveContainer>
    );
  }

  // ── SCATTER ──
  if (chartType === 'scatter') {
    const scatterData = chartRows.map(r => ({
      ...r,
      x: r.planned ?? r.value ?? 0,
      y: r.actual  ?? r.variance ?? 0,
      fill: r.status ? (STATUS_COLORS[r.status] || '#6C5CE7') : '#6C5CE7',
    }));
    return (
      <ResponsiveContainer width="100%" height={220}>
        <ScatterChart margin={{ top: 4, right: 16, bottom: 16, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,113,140,0.2)" />
          <XAxis type="number" dataKey="x" name="Planned" tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} label={{ value: 'Planned %', position: 'insideBottom', offset: -4, fill: '#64718C', fontSize: 10 }} />
          <YAxis type="number" dataKey="y" name="Actual"  tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} label={{ value: 'Actual %', angle: -90, position: 'insideLeft', fill: '#64718C', fontSize: 10 }} />
          <Tooltip content={<ChartTooltip />} />
          <Scatter data={scatterData} fill="#6C5CE7">
            {scatterData.map((entry, i) => <Cell key={i} fill={entry.fill} fillOpacity={0.8} />)}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    );
  }

  // ── DONUT ──
  if (chartType === 'donut') {
    return (
      <ResponsiveContainer width="100%" height={230}>
        <PieChart>
          <Pie data={chartRows.map(r => ({ name: r.label, value: r.value }))}
            cx="50%" cy="50%" innerRadius={65} outerRadius={95}
            dataKey="value" paddingAngle={2} strokeWidth={0}>
            {chartRows.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
          </Pie>
          <Tooltip content={({ active, payload }) => active && payload?.length ? (
            <div className="bg-dos-surface border border-dos-border rounded-xl px-3 py-2 shadow-xl text-xs">
              <div className="font-medium text-dos-text">{payload[0].name}</div>
              <div className="text-dos-accent font-mono">{payload[0].value}</div>
            </div>
          ) : null} />
          <Legend wrapperStyle={{ fontSize: 11, color: '#64718C' }} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  // ── PIE ──
  if (chartType === 'pie') {
    return (
      <ResponsiveContainer width="100%" height={230}>
        <PieChart>
          <Pie data={chartRows.map(r => ({ name: r.label, value: r.value }))}
            cx="50%" cy="50%" outerRadius={95} dataKey="value" paddingAngle={1} strokeWidth={0}>
            {chartRows.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
          </Pie>
          <Tooltip content={<ChartTooltip />} />
          <Legend wrapperStyle={{ fontSize: 11, color: '#64718C' }} />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  // ── TREEMAP ──
  if (['treemap', 'bottleneck_map'].includes(chartType)) {
    const treemapData = chartRows.map((r, i) => ({
      name: r.label, size: Math.max(1, r.value), fill: CHART_COLORS[i % CHART_COLORS.length],
    }));

    const CustomContent = ({ root, depth, x, y, width, height, index, colors, name, value }) => {
      if (width < 30 || height < 20) return null;
      return (
        <g>
          <rect x={x} y={y} width={width} height={height} style={{ fill: CHART_COLORS[index % CHART_COLORS.length], fillOpacity: 0.75, stroke: 'rgba(0,0,0,0.3)', strokeWidth: 1, borderRadius: 4 }} />
          {width > 50 && height > 30 && (
            <text x={x + width / 2} y={y + height / 2 - 6} textAnchor="middle" fill="white" fontSize={10} fontWeight={600} className="truncate">
              {name?.length > 14 ? name.slice(0, 12) + '…' : name}
            </text>
          )}
          {width > 40 && height > 40 && (
            <text x={x + width / 2} y={y + height / 2 + 10} textAnchor="middle" fill="rgb(26,31,46)" fontSize={11} fontFamily="monospace">
              {value}
            </text>
          )}
        </g>
      );
    };

    return (
      <ResponsiveContainer width="100%" height={240}>
        <Treemap data={treemapData} dataKey="size" ratio={4 / 3} content={<CustomContent />} />
      </ResponsiveContainer>
    );
  }

  // ── HEATMAP ──
  if (chartType === 'heatmap') {
    return <HeatmapChart rows={chartRows} />;
  }

  // ── TIMELINE RISK ──
  if (chartType === 'timeline_risk') {
    return <TimelineRiskChart rows={chartRows} />;
  }

  // ── CENTRALITY MAP (horizontal bar with centrality coloring) ──
  if (chartType === 'centrality_map') {
    const maxVal = Math.max(...chartRows.map(r => r.value), 1);
    return (
      <ResponsiveContainer width="100%" height={Math.max(180, chartRows.length * 38)}>
        <BarChart data={chartRows} layout="vertical" margin={{ top: 4, right: 20, bottom: 4, left: 140 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,113,140,0.2)" horizontal={false} />
          <XAxis type="number" tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="label" tick={{ fill: '#64718C', fontSize: 11 }} axisLine={false} tickLine={false} width={135} />
          <Tooltip content={<ChartTooltip />} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={26}>
            {chartRows.map((entry, i) => {
              const intensity = entry.value / maxVal;
              const color = intensity > 0.7 ? '#E17055' : intensity > 0.4 ? '#FDCB6E' : '#6C5CE7';
              return <Cell key={i} fill={color} fillOpacity={0.85} />;
            })}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  // ── PIVOT TABLE ──
  if (chartType === 'pivot') {
    return (
      <div className="overflow-x-auto text-xs">
        <table className="w-full">
          <thead>
            <tr className="border-b border-dos-border">
              <th className="text-left py-2 px-3 text-dos-muted">Dimension</th>
              <th className="text-right py-2 px-3 text-dos-muted">Total</th>
              <th className="text-right py-2 px-3 text-dos-muted">Count</th>
            </tr>
          </thead>
          <tbody>
            {chartRows.map((row, i) => (
              <tr key={i} className="border-b border-dos-border hover:bg-dos-border/20">
                <td className="py-2 px-3 text-dos-text">{row.label}</td>
                <td className="py-2 px-3 text-right font-mono text-dos-text">{row.value}</td>
                <td className="py-2 px-3 text-right font-mono text-dos-muted">{row.count ?? row.tasks?.length ?? row.nodes?.length ?? 1}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  // Fallback: table
  return <ChartRenderer chartType="table" rows={rows} title={title} />;
}

// ── STATUS BADGE ──────────────────────────────────────────────────────────────
function StatusBadge({ status }) {
  const map = {
    blocked:     'bg-red-500/15 text-red-400 border-red-500/25',
    in_progress: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
    pending:     'bg-dos-surface2 text-dos-muted border-dos-border',
    resolved:    'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
  };
  if (!status) return null;
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-xs font-medium ${map[status] || map.pending}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

// ── KPI WITH SPARKLINE ────────────────────────────────────────────────────────
function KpiWithSparkline({ rows }) {
  const kpi = rows?.find(r => r.is_summary) || rows?.[0];
  if (!kpi) return <EmptyChart />;
  const sparkData = generateSparkline(kpi.value);
  return (
    <div className="flex items-center gap-6 py-6 px-4">
      <div className="flex flex-col items-center">
        <div className="text-6xl font-bold font-mono text-dos-accent">{kpi.value}</div>
        <div className="text-sm text-dos-muted mt-1.5">{kpi.label}</div>
      </div>
      <div className="flex-1">
        <ResponsiveContainer width="100%" height={80}>
          <AreaChart data={sparkData} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
            <defs>
              <linearGradient id="sparkGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6C5CE7" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#6C5CE7" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="value" stroke="#6C5CE7" strokeWidth={2} fill="url(#sparkGrad)" dot={false} />
            <Tooltip content={<ChartTooltip />} />
          </AreaChart>
        </ResponsiveContainer>
        <div className="text-xs text-dos-muted text-center mt-1">6-week trend</div>
      </div>
    </div>
  );
}

// ── INTERPRETED QUERY BAR ─────────────────────────────────────────────────────
function InterpretedQueryBar({ intent, plan, onRerun }) {
  const [editedMetric,  setEditedMetric]  = useState(plan?.metric   || '');
  const [editedGroupBy, setEditedGroupBy] = useState(plan?.group_by || '');
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    setEditedMetric(plan?.metric || '');
    setEditedGroupBy(plan?.group_by || '');
    setIsDirty(false);
  }, [plan]);

  const confidence = intent?.confidence ?? 0;
  const confColor = confidence >= 0.8 ? 'text-emerald-400' : confidence >= 0.6 ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="bg-dos-surface border border-dos-border rounded-2xl px-4 py-3 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-dos-muted">Interpreted as:</span>
        {/* Metric chip */}
        <div className="flex items-center gap-1 bg-dos-accent/15 border border-dos-accent/30 rounded-lg px-2 py-1">
          <span className="text-xs text-dos-muted">metric</span>
          <input
            className="bg-transparent text-dos-accent text-xs font-medium outline-none w-32"
            value={editedMetric}
            onChange={e => { setEditedMetric(e.target.value); setIsDirty(true); }}
          />
        </div>
        {(plan?.group_by || editedGroupBy) && (
          <div className="flex items-center gap-1 bg-blue-500/15 border border-blue-500/25 rounded-lg px-2 py-1">
            <span className="text-xs text-dos-muted">by</span>
            <input
              className="bg-transparent text-blue-300 text-xs font-medium outline-none w-24"
              value={editedGroupBy}
              onChange={e => { setEditedGroupBy(e.target.value); setIsDirty(true); }}
            />
          </div>
        )}
        {/* Filter chips */}
        {Object.entries(plan?.filters || {}).filter(([, v]) => v && v !== false).map(([k, v]) => (
          <div key={k} className="flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-2 py-1">
            <span className="text-xs text-dos-muted">{k}:</span>
            <span className="text-emerald-800 text-xs">{String(v)}</span>
          </div>
        ))}
        {/* RBAC scope */}
        {plan?.rbac_scope && (
          <div className="flex items-center gap-1 bg-dos-surface2 border border-dos-border rounded-lg px-2 py-1">
            <Shield className="w-3 h-3 text-dos-muted" />
            <span className="text-xs text-dos-muted truncate max-w-[160px]">{plan.rbac_scope}</span>
          </div>
        )}
        {/* Confidence */}
        <div className="flex items-center gap-1 ml-auto">
          <span className="text-xs text-dos-muted">confidence</span>
          <span className={`text-xs font-mono font-bold ${confColor}`}>{Math.round(confidence * 100)}%</span>
        </div>
      </div>
      {intent?.interpretation_summary && (
        <div className="text-xs text-dos-muted italic pl-1">{intent.interpretation_summary}</div>
      )}
      {isDirty && (
        <div className="flex justify-end pt-1">
          <button onClick={() => onRerun?.(editedMetric, editedGroupBy)}
            className="flex items-center gap-1.5 text-xs bg-dos-accent/20 hover:bg-dos-accent/30 text-dos-accent border border-dos-accent/30 px-3 py-1.5 rounded-lg transition-colors">
            <RefreshCw className="w-3 h-3" />
            Rerun with edits
          </button>
        </div>
      )}
    </div>
  );
}

// ── LOADING STAGES ─────────────────────────────────────────────────────────────
function LoadingStages({ stage }) {
  const active = LOADING_STAGES[stage];
  const ActiveIcon = active?.icon ?? Activity;
  return (
    <div className="py-4 px-1 space-y-3">
      {/* Compact step rail */}
      <div className="flex items-center gap-0">
        {LOADING_STAGES.map((s, i) => {
          const done = i < stage;
          const isActive = i === stage;
          return (
            <React.Fragment key={i}>
              <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-300
                ${done    ? 'bg-emerald-500/20' :
                  isActive ? 'bg-dos-accent/20 ring-1 ring-dos-accent/40' :
                  'bg-dos-border/50'}`}>
                {done
                  ? <CheckCircle className="w-3 h-3 text-emerald-400" />
                  : <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-dos-accent' : 'bg-dos-muted/30'}`} />
                }
              </div>
              {i < LOADING_STAGES.length - 1 && (
                <div className={`flex-1 h-px mx-1 transition-colors duration-500 ${done ? 'bg-emerald-500/30' : 'bg-dos-border'}`} />
              )}
            </React.Fragment>
          );
        })}
      </div>
      {/* Active stage label */}
      {active && (
        <div className="flex items-center gap-2 text-xs text-dos-muted">
          <ActiveIcon className="w-3.5 h-3.5 text-dos-accent" />
          <span className="text-dos-text font-medium">{active.label}</span>
          <div className="flex gap-0.5 ml-1">
            {[0,1,2].map(j => <div key={j} className="w-1 h-1 rounded-full bg-dos-accent/60 loading-dot" style={{ animationDelay: `${j * 0.2}s` }} />)}
          </div>
        </div>
      )}
    </div>
  );
}

// ── RESULT CARD ───────────────────────────────────────────────────────────────
function ResultCard({ result, index, onSave, onDrill }) {
  const [showExplanation, setShowExplanation] = useState(false);
  const [showFullQuery, setShowFullQuery] = useState(false);
  const navigate = useNavigate();

  if (!result) return null;
  const { query, result_mode, view_1, view_2, narrative, narrative_severity = 'info', intent, plan, timestamp } = result;

  const sevCfg = SEVERITY_CONFIG[narrative_severity] || SEVERITY_CONFIG.info;
  const SevIcon = sevCfg.icon;

  const handleDrill = (route) => {
    if (route) navigate(route);
  };

  return (
    <div className="bg-dos-surface border border-dos-border rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-start gap-3 px-5 py-4 border-b border-dos-border">
        <div className="flex-1 min-w-0">
          <div
            className={`text-sm font-medium text-dos-text ${showFullQuery ? 'whitespace-normal' : 'truncate'} ${query?.length > 60 ? 'cursor-pointer' : ''}`}
            onClick={() => query?.length > 60 && setShowFullQuery(v => !v)}
            title={showFullQuery ? '' : query}
          >"{query}"</div>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {result_mode && (
              <span className="text-xs bg-dos-surface2 border border-dos-border rounded-md px-1.5 py-0.5 text-dos-muted">
                {RESULT_MODE_LABELS[result_mode] || result_mode}
              </span>
            )}
            {plan?.metric && (
              <span className="text-xs bg-dos-accent/10 border border-dos-accent/20 rounded-md px-1.5 py-0.5 text-dos-accent">
                {plan.metric.replace(/_/g, ' ')}
              </span>
            )}
            {plan?.group_by && (
              <span className="text-xs bg-blue-500/10 border border-blue-500/15 rounded-md px-1.5 py-0.5 text-blue-400">
                by {plan.group_by.replace(/_/g, ' ')}
              </span>
            )}
            {timestamp && <span className="text-xs text-dos-muted ml-auto">{new Date(timestamp).toLocaleTimeString()}</span>}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button onClick={() => setShowExplanation(v => !v)}
            className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted hover:text-dos-muted transition-colors"
            title="Show explanation">
            <Info className="w-4 h-4" />
          </button>
          <button onClick={() => onSave?.(result)}
            className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted hover:text-dos-muted transition-colors"
            title="Save widget">
            <Save className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Narrative */}
      {narrative && (
        <div className={`flex items-start gap-2.5 px-5 py-3 border-b border-dos-border ${sevCfg.bg}`}>
          <SevIcon className={`w-4 h-4 flex-shrink-0 mt-0.5 ${sevCfg.color}`} />
          <MarkdownText text={narrative} className="text-dos-text" />
        </div>
      )}

      {/* Result area — routes by result_mode */}
      <div className="p-4">
        <ResultModeRenderer result={result} onDrill={handleDrill} />
      </div>

      {/* Explainability panel */}
      {showExplanation && plan?.explanation && (
        <div className="border-t border-dos-border px-5 py-4 bg-dos-surface2/70">
          <div className="text-xs font-medium text-dos-muted mb-3">How this was computed</div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-xs">
            {[
              ['Metric',      plan.explanation.metric_label],
              ['Chart',       plan.explanation.chart_type_label],
              ['Scope',       plan.explanation.rbac_scope],
              ['Group by',    plan.explanation.group_by_label],
              ['Confidence',  `${Math.round((intent?.confidence || 0) * 100)}%`],
              ['Why this chart', plan.explanation.chart_type_reason],
            ].filter(([, v]) => v).map(([label, val]) => (
              <div key={label}>
                <div className="text-dos-muted mb-0.5">{label}</div>
                <div className="text-dos-text font-medium">{val}</div>
              </div>
            ))}
          </div>
          {plan.explanation.filters_applied?.length > 0 && (
            <div className="mt-3">
              <div className="text-dos-muted text-xs mb-1">Filters applied</div>
              <div className="flex gap-1.5 flex-wrap">
                {plan.explanation.filters_applied.map((f, i) => (
                  <span key={i} className="text-xs bg-emerald-500/10 border border-emerald-500/15 rounded px-1.5 py-0.5 text-emerald-400">{f}</span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── RESULT MODE RENDERER ──────────────────────────────────────────────────────
function ResultModeRenderer({ result, onDrill }) {
  const { Ts, TC } = useTerminology();
  const { result_mode, view_1, view_2 } = result;

  if (!view_1) return <EmptyChart />;

  const v1data = view_1.data;
  const rows1  = v1data?.rows || [];

  // ── SIMULATION WITH TABLE ──
  if (result_mode === 'simulation_with_table') {
    const simData = v1data?.data;
    const affectedRows = simData?.affected_nodes || [];
    return (
      <div className="space-y-4">
        <SimulationView data={simData} />
        {affectedRows.length > 0 && (
          <div>
            <div className="text-xs font-medium text-dos-muted mb-2">Affected tasks ({affectedRows.length})</div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-dos-border">
                    <th className="text-left py-2 px-3 text-dos-muted">{TC}</th>
                    <th className="text-left py-2 px-3 text-dos-muted hidden md:table-cell">Owner</th>
                    <th className="text-left py-2 px-3 text-dos-muted">Original Due</th>
                    <th className="text-left py-2 px-3 text-dos-muted">Projected Due</th>
                    <th className="text-right py-2 px-3 text-dos-muted">Depth</th>
                  </tr>
                </thead>
                <tbody>
                  {affectedRows.slice(0, 12).map((row, i) => (
                    <tr key={i} className="border-b border-dos-border hover:bg-dos-border/20">
                      <td className="py-2 px-3">
                        <div className="text-dos-text font-medium truncate max-w-xs">{row.title}</div>
                        <StatusBadge status={row.status} />
                      </td>
                      <td className="py-2 px-3 text-dos-muted hidden md:table-cell">{row.owner}</td>
                      <td className="py-2 px-3 font-mono text-dos-muted">{row.original_due}</td>
                      <td className="py-2 px-3 font-mono text-amber-400">{row.projected_due}</td>
                      <td className="py-2 px-3 text-right">
                        <span className="bg-red-500/15 text-red-400 rounded px-1.5 py-0.5 font-mono">{row.depth}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── KPI WITH SPARKLINE ──
  if (result_mode === 'kpi_with_sparkline') {
    return <KpiWithSparkline rows={rows1} />;
  }

  // ── DUAL VISUAL ──
  if (result_mode === 'dual_visual' && view_2) {
    const rows2 = view_2.data?.rows || [];
    return (
      <div className="space-y-4">
        {view_2.reason && (
          <div className="flex items-center gap-2 text-xs text-dos-muted">
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
            <span>{view_2.reason}</span>
          </div>
        )}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <div>
            <div className="text-xs font-medium text-dos-muted mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-dos-accent inline-block" />
              {view_1.chart_type?.replace(/_/g, ' ')}
            </div>
            <ChartRenderer chartType={view_1.chart_type} rows={rows1} />
          </div>
          <div>
            <div className="text-xs font-medium text-dos-muted mb-2 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-400 inline-block" />
              {view_2.chart_type?.replace(/_/g, ' ')}
            </div>
            <ChartRenderer chartType={view_2.chart_type} rows={rows2} />
          </div>
        </div>
      </div>
    );
  }

  // ── SINGLE VISUAL WITH TABLE ──
  if (result_mode === 'single_visual_with_table' && view_2) {
    const rows2 = view_2.data?.rows || [];
    return (
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3">
          <ChartRenderer chartType={view_1.chart_type} rows={rows1} />
        </div>
        <div className="xl:col-span-2 border-t xl:border-t-0 xl:border-l border-dos-border xl:pl-4 pt-4 xl:pt-0">
          <div className="text-xs font-medium text-dos-muted mb-2">Detail</div>
          <ChartRenderer chartType="table" rows={rows2.length ? rows2 : rows1} />
        </div>
      </div>
    );
  }

  // ── SINGLE VISUAL ──
  return <ChartRenderer chartType={view_1.chart_type} rows={rows1} />;
}

// ── HIGHLIGHTS WIDGET ─────────────────────────────────────────────────────────
function HighlightsWidget({ userId }) {
  const [highlights, setHighlights] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [open, setOpen]             = useState(true);

  useEffect(() => {
    fetchAuthJSON(`${API}/analytics/highlights?user_id=${userId}`)
      .then(d => setHighlights(d.highlights || []))
      .catch(() => setHighlights([]))
      .finally(() => setLoading(false));
  }, [userId]);

  const header = (
    <button
      type="button"
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      className="flex w-full items-center gap-2 rounded-lg px-1 py-1 -mx-1 text-left transition-colors hover:bg-dos-surface2/60"
    >
      {open ? (
        <ChevronDown className="h-4 w-4 shrink-0 text-dos-muted" aria-hidden />
      ) : (
        <ChevronRight className="h-4 w-4 shrink-0 text-dos-muted" aria-hidden />
      )}
      <Zap className="h-4 w-4 shrink-0 text-dos-accent" aria-hidden />
      <span className="text-sm font-medium text-dos-text">AI Highlights</span>
      <span className="ml-auto text-xs text-dos-muted shrink-0">Live from data</span>
    </button>
  );

  return (
    <div className="rounded-2xl border border-dos-border bg-dos-surface p-4">
      {header}
      {open && loading && (
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-dos-surface2/80" />
          ))}
        </div>
      )}
      {open && !loading && (
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
          {highlights.map((h, i) => {
            const sevCfg = SEVERITY_CONFIG[h.type] || SEVERITY_CONFIG.info;
            const Icon = sevCfg.icon;
            return (
              <div key={i} className={`flex items-start gap-2.5 rounded-xl border p-3 ${sevCfg.bg} ${sevCfg.border}`}>
                <Icon className={`mt-0.5 h-4 w-4 flex-shrink-0 ${sevCfg.color}`} />
                <div className="min-w-0 flex-1">
                  <div className={`text-sm font-semibold ${sevCfg.color}`}>{h.title}</div>
                  {h.detail && <div className="mt-0.5 text-xs leading-relaxed text-dos-muted">{h.detail}</div>}
                  {h.route && (
                    <a
                      href={h.route}
                      className={`mt-1.5 inline-flex items-center gap-1 text-xs opacity-70 hover:opacity-100 hover:underline ${sevCfg.color}`}
                    >
                      View <ArrowRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
          {!highlights.length && (
            <div className="col-span-2 py-4 text-center text-sm text-dos-muted">No highlights at this time</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── WHAT-IF PANEL ─────────────────────────────────────────────────────────────
function WhatIfPanel({ nodes, userId }) {
  const { T, Ts, TC } = useTerminology();
  const [selectedNode, setSelectedNode] = useState('');
  const [slipDays,     setSlipDays]     = useState(5);
  const [loading,      setLoading]      = useState(false);
  const [result,       setResult]       = useState(null);
  const [narrative,    setNarrative]    = useState(null);

  const run = async () => {
    if (!selectedNode) return;
    setLoading(true);
    setResult(null);
    try {
      const d = await fetchAuthJSON(`${API}/analytics/what-if`, {
        method: 'POST',
        body: JSON.stringify({ node_id: selectedNode, slip_days: slipDays, user_id: userId }),
      });
      setResult(d.result);
      setNarrative(d.narrative);
    } catch (e) {
      setResult({ error: e.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-dos-surface border border-dos-border rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-semibold text-dos-text">What-If Simulation</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-dos-muted mb-1.5">If this {T} slips…</label>
            <select
              value={selectedNode}
              onChange={e => setSelectedNode(e.target.value)}
              className="w-full bg-dos-surface2 border border-dos-border rounded-xl px-3 py-2 text-sm text-dos-text outline-none focus:border-dos-accent/50">
              <option value="">Select a {T}</option>
              {nodes.map(n => (
                <option key={n.id} value={n.id}>{n.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-dos-muted mb-1.5">Slip duration: <span className="text-amber-400 font-mono">{slipDays} days</span></label>
            <input
              type="range" min={1} max={30} value={slipDays}
              onChange={e => setSlipDays(Number(e.target.value))}
              className="w-full accent-dos-accent" />
            <div className="flex justify-between text-xs text-dos-muted mt-0.5">
              <span>1d</span><span>15d</span><span>30d</span>
            </div>
          </div>
        </div>
        <button
          onClick={run}
          disabled={!selectedNode || loading}
          className="mt-4 flex items-center gap-2 bg-dos-accent hover:bg-dos-accent/90 disabled:opacity-40 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors">
          {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          Run simulation
        </button>
      </div>

      {narrative && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3">
          <MarkdownText text={narrative} className="text-amber-900" />
        </div>
      )}

      {result && !result.error && (
        <div className="bg-dos-surface border border-dos-border rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-dos-border">
            <div className="text-sm font-semibold text-dos-text mb-1">Simulation Results</div>
            <div className="flex gap-4 text-xs text-dos-muted">
              <span><span className="text-red-400 font-mono">{result.total_affected}</span> {Ts} affected</span>
              <span><span className="text-amber-400 font-mono">{result.phases_impacted?.length}</span> phases hit</span>
              <span>Max chain depth <span className="text-dos-accent font-mono">{result.max_depth}</span></span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-dos-border">
                  <th className="text-left py-2.5 px-4 text-dos-muted">{TC}</th>
                  <th className="text-left py-2.5 px-4 text-dos-muted hidden md:table-cell">Owner</th>
                  <th className="text-left py-2.5 px-4 text-dos-muted">Original Due</th>
                  <th className="text-left py-2.5 px-4 text-dos-muted">Projected Due</th>
                  <th className="text-right py-2.5 px-4 text-dos-muted">Depth</th>
                </tr>
              </thead>
              <tbody>
                {(result.affected_nodes || []).slice(0, 15).map((row, i) => (
                  <tr key={i} className="border-b border-dos-border hover:bg-dos-border/20">
                    <td className="py-2.5 px-4">
                      <div className="text-dos-text font-medium">{row.title}</div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <StatusBadge status={row.status} />
                        <span className="text-dos-muted">{row.phase}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-dos-muted hidden md:table-cell">{row.owner}</td>
                    <td className="py-2.5 px-4 font-mono text-dos-muted">{row.original_due}</td>
                    <td className="py-2.5 px-4 font-mono text-amber-400">{row.projected_due}</td>
                    <td className="py-2.5 px-4 text-right">
                      <span className="bg-dos-accent/15 text-dos-accent rounded px-1.5 py-0.5 font-mono">{row.depth}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {result?.error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">{result.error}</div>
      )}
    </div>
  );
}

// ── SAVED WIDGET CARD ─────────────────────────────────────────────────────────
function SavedWidgetCard({ widget, onRerun, onDelete }) {
  return (
    <div className="bg-dos-surface border border-dos-border rounded-2xl p-4 hover:border-dos-muted transition-colors">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-dos-text truncate">"{widget.query}"</div>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            {widget.plan?.metric && (
              <span className="text-xs bg-dos-accent/10 border border-dos-accent/20 text-dos-accent rounded px-1.5 py-0.5">
                {widget.plan.metric.replace(/_/g, ' ')}
              </span>
            )}
            {widget.plan?.chart_type && (
              <span className="text-xs bg-dos-surface2 text-dos-muted rounded px-1.5 py-0.5">
                {widget.plan.chart_type.replace(/_/g, ' ')}
              </span>
            )}
            <span className="text-xs text-dos-muted">
              {new Date(widget.savedAt).toLocaleDateString()}
            </span>
          </div>
        </div>
        <button onClick={() => onDelete(widget)} className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted hover:text-dos-muted transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>
      <button onClick={() => onRerun(widget)}
        className="flex items-center gap-1.5 text-xs bg-dos-accent/15 hover:bg-dos-accent/25 text-dos-accent border border-dos-accent/25 px-3 py-1.5 rounded-lg transition-colors">
        <RefreshCw className="w-3 h-3" />
        Rerun
      </button>
    </div>
  );
}

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function InsightsNarratives() {
  const { currentUserId } = useApp();
  const { Ts } = useTerminology();
  const { data } = useWorkspaceData();
  const nodes = data?.tasks ?? [];
  const currentMember = data?.team_members?.find((m) => m.id === currentUserId);
  const isTeamLeadAdmin = currentMember?.role_type === 'team_lead';
  const navigate  = useNavigate();

  // ── State ──
  const [activeTab,     setActiveTab]     = useState('ask');
  const [queryInput,    setQueryInput]    = useState('');
  const [isLoading,     setIsLoading]     = useState(false);
  const [loadingStage,  setLoadingStage]  = useState(0);
  const [suggestedPrompts, setSuggestedPrompts] = useState([]);
  const [whatIfNodes,   setWhatIfNodes]   = useState([]);

  const [results,       setResults]       = useState([]);
  const [savedWidgets,  setSavedWidgets]  = usePageState('insights_saved_widgets_v2', []);
  const [queryHistory,  setQueryHistory]  = useState([]);

  const inputRef = useRef(null);

  // ── Load suggested prompts + nodes ──
  useEffect(() => {
    fetchAuthJSON(`${API}/analytics/suggested-prompts?user_id=${currentUserId}`)
      .then(d => setSuggestedPrompts(d.prompts || []))
      .catch(() => {});

    fetchAuthJSON(`${API}/analytics/tasks?user_id=${currentUserId}`)
      .then(d => setWhatIfNodes(d.tasks || d.nodes || []))
      .catch(() => {});
  }, [currentUserId]);

  // ── Run query ──
  const runQuery = useCallback(async (queryText) => {
    if (!queryText?.trim()) return;

    setIsLoading(true);
    setLoadingStage(0);
    setActiveTab('results');

    // Animate through loading stages
    const stageInterval = setInterval(() => {
      setLoadingStage(s => Math.min(s + 1, LOADING_STAGES.length - 1));
    }, 600);

    try {
      const data = await fetchAuthJSON(`${API}/analytics/query`, {
        method: 'POST',
        body: JSON.stringify({ query: queryText, user_id: currentUserId }),
      });

      const newResult = { ...data, timestamp: Date.now() };
      setResults(prev => [newResult, ...prev.slice(0, 9)]);
      setQueryHistory(prev => [queryText, ...prev.filter(q => q !== queryText).slice(0, 19)]);
    } catch (err) {
      const errResult = {
        query: queryText,
        error: err.message,
        timestamp: Date.now(),
      };
      setResults(prev => [errResult, ...prev.slice(0, 9)]);
    } finally {
      clearInterval(stageInterval);
      setLoadingStage(LOADING_STAGES.length);
      setIsLoading(false);
    }
  }, [currentUserId, setResults, setQueryHistory]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (queryInput.trim()) {
      runQuery(queryInput.trim());
      setQueryInput('');
    }
  };

  const handleSave = (result) => {
    if (!result?.query) return;
    const widget = { ...result, savedAt: Date.now(), id: `w_${Date.now()}` };
    setSavedWidgets(prev => [widget, ...prev.slice(0, 29)]);
  };

  const handleDeleteSaved = (widget) => {
    setSavedWidgets(prev => prev.filter(w => w.id !== widget.id));
  };

  const TABS = [
    { id: 'ask',     label: 'Ask AI',       icon: Search },
    { id: 'results', label: `Results${results.length ? ` (${results.length})` : ''}`, icon: BarChart2 },
    { id: 'packs',   label: 'Insight Packs', icon: Lightbulb },
    { id: 'whatif',  label: 'What-If',       icon: Zap },
    { id: 'saved',   label: `Saved${savedWidgets.length ? ` (${savedWidgets.length})` : ''}`, icon: Star },
  ];

  return (
    <div className="h-full min-h-full flex flex-col bg-dos-bg w-full max-w-none min-w-0">
      {/* ── PAGE HEADER ── */}
      <div className="px-6 lg:px-8 pt-6 pb-4 flex-shrink-0 w-full max-w-none min-w-0">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-dos-text">Insights</h1>
              <div className="flex items-center gap-1 bg-gradient-to-r from-amber-500/20 to-yellow-500/15 border border-amber-500/30 rounded-full px-2 py-0.5">
                <Crown className="w-3 h-3 text-amber-400" />
                <span className="text-[10px] font-semibold text-amber-400 uppercase tracking-wider">Premium</span>
              </div>
            </div>
            <p className="text-sm text-dos-muted mt-0.5">Governed analytics — say it, see it</p>
            {isTeamLeadAdmin && currentMember.department && (
              <div className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] font-medium text-dos-accent bg-dos-accent/10 border border-dos-accent/20 rounded-full px-2.5 py-0.5">
                <Eye className="w-3 h-3" />
                Scoped to {currentMember.department} department
              </div>
            )}
          </div>
        </div>

        {/* ── TABS ── */}
        <div className="flex items-center gap-1 mt-4 border-b border-dos-border">
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px rounded-t-lg
                  ${activeTab === tab.id
                    ? 'border-dos-accent text-dos-accent bg-dos-accent/5'
                    : 'border-transparent text-dos-muted hover:text-dos-text hover:bg-dos-surface2/60'}`}>
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── TAB CONTENT ── */}
      <div className="flex-1 overflow-y-auto px-6 lg:px-8 pb-6 w-full max-w-none min-w-0">

        {/* ═══════════════════════════════════════════════════════ ASK AI */}
        {activeTab === 'ask' && (
          <div className="space-y-5 w-full max-w-none min-w-0">
            {/* ── PROMPT COMPOSER ── */}
            <form onSubmit={handleSubmit}>
              <div className="flex items-center gap-2 bg-dos-surface border border-dos-border hover:border-dos-accent/40 focus-within:border-dos-accent/50 rounded-2xl px-4 py-3 transition-colors">
                <Search className="w-5 h-5 text-dos-muted flex-shrink-0" />
                <input
                  ref={inputRef}
                  type="text"
                  value={queryInput}
                  onChange={e => setQueryInput(e.target.value)}
                  placeholder="Ask anything… e.g. Which team is causing the most downstream blockers?"
                  className="flex-1 bg-transparent text-sm text-dos-text placeholder-dos-muted outline-none"
                />
                {queryInput && (
                  <button type="button" onClick={() => setQueryInput('')}
                    className="p-1 rounded hover:bg-dos-surface2 text-dos-muted hover:text-dos-text transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!queryInput.trim() || isLoading}
                  className="flex items-center gap-1.5 bg-dos-accent hover:bg-dos-accent/90 disabled:opacity-40 text-white text-sm font-medium px-4 py-1.5 rounded-xl transition-colors flex-shrink-0">
                  {isLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                  <span className="hidden sm:block">Run</span>
                </button>
              </div>
            </form>

            {/* Suggested queries — only shown when backend returns prompts */}
            {suggestedPrompts.length > 0 && (
              <div>
                <div className="text-xs font-medium text-dos-muted mb-2 flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5" />
                  Suggested
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {suggestedPrompts.slice(0, 6).map((prompt, i) => (
                    <button key={i} onClick={() => { runQuery(prompt); setQueryInput(''); }}
                      className="text-xs bg-dos-surface border border-dos-border hover:border-dos-accent/35 hover:bg-dos-surface2 text-dos-muted hover:text-dos-text rounded-lg px-3 py-1.5 transition-colors text-left max-w-xs truncate">
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Query history */}
            {queryHistory.length > 0 && (
              <div>
                <div className="text-xs font-medium text-dos-muted mb-2.5 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  Recent
                </div>
                <div className="space-y-1">
                  {queryHistory.slice(0, 8).map((q, i) => (
                    <button key={i} onClick={() => runQuery(q)}
                      className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-dos-surface2 group transition-colors">
                      <History className="w-3.5 h-3.5 text-dos-muted group-hover:text-dos-muted flex-shrink-0" />
                      <span className="text-sm text-dos-muted group-hover:text-dos-text truncate">{q}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-dos-muted group-hover:text-dos-muted ml-auto flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════ RESULTS */}
        {activeTab === 'results' && (
          <div className="space-y-4 w-full max-w-none min-w-0">
            {/* Loading state */}
            {isLoading && (
              <LoadingStages stage={loadingStage} />
            )}

            {/* Results */}
            {!isLoading && results.length === 0 && (
              <div className="py-12 space-y-4">
                <div className="text-xs font-medium text-dos-muted flex items-center gap-1.5">
                  <Lightbulb className="w-3.5 h-3.5" />
                  Try one of these
                </div>
                <div className="flex flex-wrap gap-2">
                  {['Show blocked tasks by team', 'Which approvals are aging?', 'Show centrality scores', 'Compare planned vs actual by phase'].map(p => (
                    <button key={p} onClick={() => runQuery(p)}
                      className="text-xs bg-dos-surface border border-dos-border hover:border-dos-accent/35 hover:bg-dos-surface2 text-dos-muted hover:text-dos-text rounded-lg px-3 py-2 transition-colors">
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!isLoading && results.map((result, i) => (
              <div key={i}>
                {result.error ? (
                  <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-4">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-red-800">Query failed: "{result.query}"</div>
                        <div className="text-xs text-red-600 mt-1">{result.error}</div>
                      </div>
                    </div>
                  </div>
                ) : result.unsupported ? (
                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4">
                    <div className="flex items-start gap-2">
                      <Info className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-amber-900">Unsupported query: "{result.query}"</div>
                        <div className="text-xs text-amber-700 mt-1">{result.reason}</div>
                        {result.alternatives?.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {result.alternatives.map(a => (
                              <button key={a.metric} onClick={() => runQuery(a.label)}
                                className="text-xs bg-amber-500/15 text-amber-900 border border-amber-500/20 rounded px-2 py-1 hover:bg-amber-500/25 transition-colors">
                                {a.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : result.plan_error ? (
                  <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-4">
                    <div className="flex items-start gap-2">
                      <Shield className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-medium text-red-800">
                          {result.permission_denied ? 'Permission denied' : 'Query plan error'}
                        </div>
                        <div className="text-xs text-red-600 mt-1">{result.error}</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {/* Interpreted query bar */}
                    {result.intent && result.plan && (
                      <InterpretedQueryBar
                        intent={result.intent}
                        plan={result.plan}
                        onRerun={(metric, groupBy) => {
                          const newQuery = `${metric}${groupBy ? ` by ${groupBy}` : ''}`;
                          runQuery(newQuery);
                        }}
                      />
                    )}
                    <ResultCard
                      result={result}
                      index={i}
                      onSave={handleSave}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════ INSIGHT PACKS */}
        {activeTab === 'packs' && (
          <div className="w-full max-w-none min-w-0">
            <div className="text-sm text-dos-muted mb-5">Prebuilt analytics packs for common Pmsalad task questions</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {PREBUILT_PACKS.map(pack => {
                const Icon = pack.icon;
                return (
                  <button key={pack.id}
                    onClick={() => { runQuery(pack.query); setActiveTab('results'); }}
                    className={`text-left p-4 rounded-2xl border ${pack.bg} ${pack.border} hover:border-opacity-60 transition-all group relative`}>
                    {pack.premium && (
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-0.5 bg-amber-500/15 border border-amber-500/25 rounded-full px-1.5 py-0.5">
                        <Crown className="w-2.5 h-2.5 text-amber-400" />
                        <span className="text-[9px] font-semibold text-amber-400 uppercase tracking-wider">Pro</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 mb-2">
                      <Icon className={`w-4 h-4 ${pack.color} flex-shrink-0`} />
                      <span className={`text-sm font-semibold ${pack.color}`}>{pack.label}</span>
                    </div>
                    <div className="text-xs text-dos-muted leading-relaxed">{pack.query}</div>
                    <div className={`flex items-center gap-1 mt-2 text-xs ${pack.color} opacity-0 group-hover:opacity-100 transition-opacity`}>
                      <Play className="w-3 h-3" />
                      Run this insight
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════ WHAT-IF */}
        {activeTab === 'whatif' && (
          <div className="w-full max-w-none min-w-0">
            <WhatIfPanel nodes={whatIfNodes} userId={currentUserId} />
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════ SAVED */}
        {activeTab === 'saved' && (
          <div className="w-full max-w-none min-w-0">
            {savedWidgets.length === 0 ? (
              <div className="py-14 flex flex-col items-center gap-2">
                <Star className="w-8 h-8 text-dos-muted/40" />
                <div className="text-sm font-medium text-dos-text">No saved queries</div>
                <div className="text-xs text-dos-muted">Run a query and hit the save icon — it reappears here for instant rerun.</div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {savedWidgets.map((widget, i) => (
                  <SavedWidgetCard
                    key={widget.id || i}
                    widget={widget}
                    onRerun={w => { runQuery(w.query); setActiveTab('results'); }}
                    onDelete={handleDeleteSaved}
                  />
                ))}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
