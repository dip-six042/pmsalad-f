// ============================================================================
// ExecutionMap — DAG visualization with graph interactions
// Layout: topological BFS (Kahn's algorithm) + virtual project root
// Interactions: Add Node toolbar, Insert Between edge +, Drag Connector
// ============================================================================
import React, { useMemo, useState, useCallback, useEffect, useRef } from 'react';
import {
  ReactFlow, ReactFlowProvider, Background, Controls, MiniMap,
  useNodesState, useEdgesState, useReactFlow, Handle, Position, MarkerType,
  EdgeLabelRenderer, BaseEdge, getSmoothStepPath, addEdge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Filter, AlertTriangle, Clock, CheckCircle, Circle, Plus, X, Home, ChevronDown, RotateCcw, ChevronsRight, PenLine, ArrowLeft, Sparkles, MapPin, PanelRight, Bell, Mail, Trash2 } from 'lucide-react';
import { apiPost, API, useWorkspaceData, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import { usePageState } from '../data/usePageState';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { WORKSPACE_ROLE } from '../lib/workspaceRole';
import { OPEN_TASK_STORAGE_KEY } from '../lib/notificationNavigation';
import { useTerminology } from '../hooks/useTerminology';
import UserAvatar from '../components/UserAvatar';
import DestructiveConfirmDialog from '../components/DestructiveConfirmDialog';

// ── Read a CSS variable from :root ────────────────────────────────────────────
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// ── Visual identity per node type ─────────────────────────────────────────────
const NODE_ACCENT = {
  internal:      { label: 'TASK',          accent: '#3B82F6' },
  external:      { label: 'DEPENDENCY',    accent: '#14B8A6' },
  approval_gate: { label: 'APPROVAL GATE', accent: '#F59E0B' },
  root:          { label: 'PROJECT',       accent: '#6C5CE7' },
};

function getNodeVisual(type) {
  const base = NODE_ACCENT[type] || NODE_ACCENT.internal;
  const bgMap = { internal: 'task', external: 'dependency', approval_gate: 'approval', root: 'task' };
  return {
    ...base,
    bg:       cssVar(`--dos-exec-${bgMap[type] || 'task'}-bg`),
    headerBg: `color-mix(in srgb, ${base.accent} 8%, transparent)`,
  };
}

const STATUS_DOT = {
  blocked:          '#EF4444',
  in_progress:      '#3B82F6',
  resolved:         '#22C55E',
  pending:          '#6B7280',
  pending_approval: '#F59E0B', // distinct from in_progress — employee Done awaits HOD
};
const STATUS_LABEL = { blocked: 'Blocked', in_progress: 'In Progress', resolved: 'Done', pending: 'Pending', pending_approval: 'Pending Approval' };
const STATUS_ICON  = { blocked: AlertTriangle, in_progress: Clock, resolved: CheckCircle, pending: Circle, pending_approval: Clock };

function normalizeMapNodeType(nodeType, canonicalType) {
  if (canonicalType === 'dependency') return 'external';
  if (canonicalType === 'approval_gate') return 'approval_gate';
  if (nodeType === 'dependency') return 'external';
  return nodeType || 'internal';
}

function mapDisplayStatus(status) {
  return status === 'pending' ? 'in_progress' : status;
}

function nodeMatchesStatusFilter(node, filter) {
  if (!node) return false;
  return mapDisplayStatus(node.status) === filter;
}

// ── Dependency node card ───────────────────────────────────────────────────────
function DependencyNode({ data, selected }) {
  const { T, Ts } = useTerminology();
  const navigate = useNavigate();
  const { currentUserId } = useApp();
  const [nudging, setNudging] = useState(false);
  const [nudgeSent, setNudgeSent] = useState(false);
  const [escalationRequired, setEscalationRequired] = useState(false);
  const vis = getNodeVisual(data.nodeType);
  const st = mapDisplayStatus(data.status);
  const dotColor = STATUS_DOT[st] || STATUS_DOT.in_progress;
  const statusLabel = STATUS_LABEL[st] || 'In Progress';
  const StatusIcon  = STATUS_ICON[st]  || Clock;
  const isApproval  = data.nodeType === 'approval_gate';
  const isOverdue   = data.dueDate && new Date(data.dueDate) < new Date() && data.status !== 'resolved';
  const ownerId = data.ownerId;
  const showMapNudge =
    !!currentUserId &&
    !!ownerId &&
    ownerId !== currentUserId &&
    (data.nodeType === 'external' || data.nodeType === 'dependency' || data.nodeType === 'approval_gate') &&
    data.status !== 'resolved';

  async function handleMapNudge(e) {
    e.stopPropagation();
    if (!data.id || nudging || nudgeSent) return;
    setNudging(true);
    try {
      const result = await fetchAuthJSON(`${API}/tasks/${data.id}/nudge`, {
        method: 'POST',
        body: JSON.stringify({ from_user_id: currentUserId, context_task_id: null, test_mode: true }),
      });
      if (result.escalation_required) {
        setEscalationRequired(true);
      } else {
        setNudgeSent(true);
        setTimeout(() => setNudgeSent(false), 2500);
      }
    } catch {
      /* ignore */
    } finally {
      setNudging(false);
    }
  }

  function handleMapEscalate(e) {
    e.stopPropagation();
    if (!data.id) return;
    try {
      localStorage.setItem('dos:escalation_task', JSON.stringify(data.id));
    } catch {
      /* ignore */
    }
    navigate('/workflow/escalations', { state: { prefill: { task_id: data.id } } });
  }

  if (data.nodeType === 'root') {
    return (
      <div
        onClick={() => {
          if (data.projectId) {
            navigate(`/execution/projects/${data.projectId}`);
          } else {
            data.onOpen?.(data.id);
          }
        }}
        style={{
          background: cssVar('--dos-exec-task-bg'),
          border: `2px solid ${vis.accent}`,
          borderRadius: 12,
          boxSizing: 'border-box',
          width: 288,
          maxWidth: 288,
          boxShadow: selected
            ? `0 0 0 2px ${vis.accent}60, 0 4px 20px rgba(0,0,0,0.7)`
            : `0 0 0 1px ${vis.accent}30, 0 4px 20px rgba(0,0,0,0.6)`,
          padding: '10px 16px',
        }}
        className="cursor-pointer select-none"
      >
        <div style={{ color: vis.accent, fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', marginBottom: 3 }}>
          PROJECT ROOT
        </div>
        <div
          style={{
            color: 'rgb(var(--dos-text))', fontSize: 13, fontWeight: 700, lineHeight: 1.3,
            display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}
          title={data.label}
        >
          {data.label}
        </div>
        <Handle type="source" position={Position.Right}
          style={{ background: vis.accent, border: 'none', width: 8, height: 8, right: -5, borderRadius: '50%' }} />
      </div>
    );
  }

  return (
    <div
      onClick={() => data.onOpen?.(data.id)}
      style={{
        background: vis.bg,
        borderLeft: `3px solid ${vis.accent}`,
        borderTop:    `1px solid ${vis.accent}22`,
        borderRight:  `1px solid ${vis.accent}22`,
        borderBottom: `1px solid ${vis.accent}22`,
        borderRadius: 10,
        boxShadow: selected
          ? `0 0 0 2px ${vis.accent}60, 0 4px 16px rgba(0,0,0,0.6)`
          : isOverdue && isApproval
          ? `0 0 0 1.5px rgba(245,158,11,0.4), 0 2px 12px rgba(0,0,0,0.5)`
          : '0 2px 12px rgba(0,0,0,0.5)',
        minWidth: 172, maxWidth: 208,
      }}
      className="cursor-pointer transition-all hover:scale-[1.04] hover:brightness-110 select-none"
    >
      <Handle type="target" position={Position.Left}
        style={{ background: vis.accent, border: 'none', width: 8, height: 8, left: -5, borderRadius: '50%' }} />

      <div style={{ background: vis.headerBg, borderRadius: '7px 7px 0 0', borderBottom: `1px solid ${vis.accent}18` }}
        className="flex items-center justify-between px-3 py-1.5">
        <span style={{ color: vis.accent, fontSize: 9, fontWeight: 700, letterSpacing: '0.08em' }}>{vis.label}</span>
        <div className="flex items-center gap-1.5">
          {isApproval && isOverdue && (
            <span style={{ color: '#F59E0B', fontSize: 8, fontWeight: 700, background: 'rgba(245,158,11,0.15)', padding: '1px 5px', borderRadius: 3 }}>OVERDUE</span>
          )}
          {data.onDeleteNode && selected && (
            <button
              onClick={(e) => { e.stopPropagation(); data.onDeleteNode(data.id); }}
              title="Delete task"
              style={{ width: 18, height: 18, borderRadius: 4, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
            >
              <Trash2 size={9} />
            </button>
          )}
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: dotColor, boxShadow: `0 0 0 2px ${dotColor}30` }} />
          {data.hasChildren && (
            <button
              onClick={(e) => { e.stopPropagation(); data.onCollapse?.(data.id); }}
              title={data.isCollapsed ? `Expand ${data.downstreamCount} hidden ${Ts}` : `Collapse downstream ${Ts}`}
              style={{
                display: 'flex', alignItems: 'center', gap: 2,
                background: data.isCollapsed ? `${vis.accent}22` : 'transparent',
                border: `1px solid ${data.isCollapsed ? vis.accent : vis.accent + '40'}`,
                borderRadius: 4, padding: '1px 4px', cursor: 'pointer',
                color: vis.accent, fontSize: 8, fontWeight: 700, lineHeight: 1,
              }}
            >
              <ChevronsRight size={8} style={{ transform: data.isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)', transition: 'transform 0.15s' }} />
              {data.isCollapsed && <span>{data.downstreamCount}</span>}
            </button>
          )}
        </div>
      </div>

      <div className="px-3 pt-2 pb-1.5">
        <div style={{ color: 'rgb(var(--dos-text))', fontSize: 12.5, fontWeight: 650, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {data.label}
        </div>
      </div>

      <div style={{ borderTop: `1px solid ${vis.accent}15` }} className="flex items-center gap-1.5 px-3 py-1.5">
        {data.owner ? (
          <>
            <div style={{ width: 15, height: 15, borderRadius: '50%', background: `${vis.accent}22`, color: vis.accent, fontSize: 8, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              {data.owner[0]?.toUpperCase()}
            </div>
            <span style={{ color: 'rgb(var(--dos-muted))', fontSize: 10 }} className="truncate">{data.owner}</span>
          </>
        ) : (
          <span style={{ color: '#F59E0B', fontSize: 10, fontWeight: 600 }}>⚠ Unassigned</span>
        )}
        <div className="ml-auto flex items-center gap-1 shrink-0">
          <StatusIcon size={8} style={{ color: dotColor }} />
          <span style={{ color: dotColor, fontSize: 9 }}>{statusLabel}</span>
        </div>
      </div>

      {showMapNudge && (
        <div
          style={{ borderTop: `1px solid ${vis.accent}15` }}
          className="flex items-center justify-end gap-1 px-2 py-1"
          onClick={(e) => e.stopPropagation()}
        >
          {escalationRequired ? (
            <button
              type="button"
              onClick={handleMapEscalate}
              title={`Escalate this ${T}`}
              className="flex items-center justify-center w-7 h-7 rounded-md bg-dos-danger/15 border border-dos-danger/35 text-dos-danger hover:bg-dos-danger/25"
            >
              <Mail size={12} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleMapNudge}
              disabled={nudging || nudgeSent}
              title={nudgeSent ? 'Nudge sent' : 'Nudge owner'}
              className={`flex items-center justify-center w-7 h-7 rounded-md border transition-colors ${
                nudgeSent
                  ? 'bg-dos-success/15 border-dos-success/40 text-dos-success'
                  : 'bg-dos-surface2 border-dos-border text-dos-muted hover:text-dos-warning hover:border-dos-warning/40'
              } disabled:opacity-60`}
            >
              <Bell size={12} className={nudgeSent ? 'animate-bounce' : ''} />
            </button>
          )}
        </div>
      )}

      <Handle type="source" position={Position.Right}
        style={{ background: vis.accent, border: 'none', width: 8, height: 8, right: -5, borderRadius: '50%' }} />
    </div>
  );
}

// ── Custom edge with Insert Between "+" button and click-to-delete ────────────
function EdgeWithInsert({ id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, style, markerEnd, selected }) {
  const { T } = useTerminology();
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition,
    borderRadius: 22,
    offset: 22,
  });

  const activeStyle = selected
    ? { ...style, stroke: '#EF4444', strokeWidth: 2 }
    : style;

  if (data?.readOnly) {
    return <BaseEdge path={edgePath} markerEnd={markerEnd} style={style} id={id} />;
  }
  return (
    <>
      <BaseEdge path={edgePath} markerEnd={markerEnd} style={activeStyle} id={id} />
      <EdgeLabelRenderer>
        <div style={{ position: 'absolute', transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`, pointerEvents: 'all', zIndex: 10 }} className="nodrag nopan">
          {selected ? (
            <button
              onClick={(e) => { e.stopPropagation(); data?.onDelete?.(id, source, target); }}
              title="Remove connection"
              style={{ width: 22, height: 22, borderRadius: '50%', background: '#EF4444', border: '2px solid #FCA5A5', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 2px 8px rgba(239,68,68,0.5)', transition: 'transform 0.1s' }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
            >
              <X size={11} />
            </button>
          ) : (
            <button
              onClick={(e) => { e.stopPropagation(); data?.onInsert?.(id, source, target); }}
              title={`Insert ${T} between`}
              style={{ width: 18, height: 18, borderRadius: '50%', background: 'rgb(var(--dos-surface2))', border: '1px solid rgb(var(--dos-border))', color: 'rgb(var(--dos-muted))', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', opacity: 0.7, transition: 'opacity 0.15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.borderColor = 'rgb(var(--dos-accent))'; e.currentTarget.style.color = 'rgb(var(--dos-accent))'; }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '0.7'; e.currentTarget.style.borderColor = 'rgb(var(--dos-border))'; e.currentTarget.style.color = 'rgb(var(--dos-muted))'; }}
            >
              <Plus size={9} />
            </button>
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { dependency: DependencyNode };
const edgeTypes  = { insert: EdgeWithInsert };

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function sanitizePosition(candidate, fallback) {
  if (candidate && isFiniteNumber(candidate.x) && isFiniteNumber(candidate.y)) return candidate;
  return fallback;
}

function normalizeEdges(nodes, edges) {
  const nodeIds = new Set((nodes || []).map((n) => n.id));
  const seen = new Set();
  const out = [];
  (edges || []).forEach((e) => {
    if (!e?.id || seen.has(e.id)) return;
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target)) return;
    if (e.source === e.target) return;
    seen.add(e.id);
    out.push(e);
  });
  return out;
}

// ── Compute all node IDs transitively downstream of rootIds ───────────────────
function computeDownstreamIds(rawNodes, rootIds) {
  const childrenOf = {};
  rawNodes.forEach((n) => {
    (n.depends_on || []).forEach((depId) => {
      if (!childrenOf[depId]) childrenOf[depId] = [];
      childrenOf[depId].push(n.id);
    });
  });
  const rootSet = new Set(rootIds);
  const hidden  = new Set();
  const queue   = [...rootIds];
  let qi = 0;
  while (qi < queue.length) {
    const id = queue[qi++];
    (childrenOf[id] || []).forEach((childId) => {
      if (!hidden.has(childId) && !rootSet.has(childId)) {
        hidden.add(childId);
        queue.push(childId);
      }
    });
  }
  return hidden;
}

// ── Order nodes inside each layer to reduce edge crossings (Sugiyama barycenter) ─
function refineLayerOrderForCrossings(byLevel, childrenOf) {
  const levels = Object.keys(byLevel)
    .map(Number)
    .filter((k) => !Number.isNaN(k))
    .sort((a, b) => a - b);
  if (levels.length <= 1) return;

  const forward = () => {
    for (let li = 1; li < levels.length; li++) {
      const lvl = levels[li];
      const prevLvl = levels[li - 1];
      const prevArr = byLevel[prevLvl];
      if (!prevArr?.length) continue;
      const idx = new Map(prevArr.map((n, i) => [n.id, i]));
      byLevel[lvl].sort((a, b) => {
        const bary = (n) => {
          const deps = n.depends_on || [];
          const pos = deps.map((d) => idx.get(d)).filter((x) => x !== undefined);
          if (!pos.length) return 1e6;
          return pos.reduce((s, x) => s + x, 0) / pos.length;
        };
        const d = bary(a) - bary(b);
        return d !== 0 ? d : (a.title || '').localeCompare(b.title || '');
      });
    }
  };

  const backward = () => {
    for (let li = levels.length - 2; li >= 0; li--) {
      const lvl = levels[li];
      const nextLvl = levels[li + 1];
      const nextArr = byLevel[nextLvl];
      if (!nextArr?.length) continue;
      const idx = new Map(nextArr.map((n, i) => [n.id, i]));
      byLevel[lvl].sort((a, b) => {
        const bary = (n) => {
          const ch = childrenOf[n.id] || [];
          const pos = ch.map((c) => idx.get(c)).filter((x) => x !== undefined);
          if (!pos.length) return 1e6;
          return pos.reduce((s, x) => s + x, 0) / pos.length;
        };
        const d = bary(a) - bary(b);
        return d !== 0 ? d : (a.title || '').localeCompare(b.title || '');
      });
    }
  };

  for (let i = 0; i < 10; i++) {
    forward();
    backward();
  }
}

// ── Topological BFS layout (Kahn's algorithm) ─────────────────────────────────
// skipRootEdgeIds: plain array of node IDs that should NOT get a root→node edge
// collapseMeta: { [nodeId]: { isCollapsed, downstreamCount, hasChildren } }
function computeDAGLayout(
  rawNodes,
  resolveOwnerFn,
  members,
  onOpen,
  onCollapse,
  savedPositions = {},
  projectName = 'Project',
  skipRootEdgeIds = [],
  collapseMeta = {},
  readOnly = false,
  canMoveNodeFn = null,
  projectId = null
) {
  if (!rawNodes.length) return { nodes: [], edges: [] };

  const skipSet = new Set(skipRootEdgeIds);
  const inDegree   = {};
  const childrenOf = {};

  rawNodes.forEach((n) => {
    inDegree[n.id]   = inDegree[n.id]   ?? 0;
    childrenOf[n.id] = childrenOf[n.id] ?? [];
    (n.depends_on || []).forEach((dep) => {
      inDegree[n.id] = (inDegree[n.id] || 0) + 1;
      childrenOf[dep] = childrenOf[dep] ?? [];
      childrenOf[dep].push(n.id);
    });
  });

  const level = {};
  const queue = rawNodes.filter((n) => !inDegree[n.id]).map((n) => n.id);
  queue.forEach((id) => { level[id] = 1; });

  let qi = 0;
  while (qi < queue.length) {
    const id = queue[qi++];
    (childrenOf[id] || []).forEach((childId) => {
      level[childId] = Math.max(level[childId] || 0, level[id] + 1);
      inDegree[childId]--;
      if (inDegree[childId] === 0) queue.push(childId);
    });
  }

  rawNodes.forEach((n) => { if (level[n.id] == null) level[n.id] = 1; });

  const byLevel = {};
  rawNodes.forEach((n) => {
    const l = level[n.id];
    (byLevel[l] = byLevel[l] || []).push(n);
  });
  Object.values(byLevel).forEach((arr) => arr.sort((a, b) => a.title.localeCompare(b.title)));
  refineLayerOrderForCrossings(byLevel, childrenOf);

  const COL_W = 300;
  const ROW_H = 124;
  // Root has fixed box width (288) at ROOT_X; keep column 1 past it so nothing stacks on the project card
  const ROOT_X = 24;
  const ROOT_RESERVE_W = 300;
  const GAP_AFTER_ROOT = 56;
  const X0 = ROOT_X + ROOT_RESERVE_W + GAP_AFTER_ROOT;
  const Y0 = 40;

  const flowNodes = [];
  Object.entries(byLevel).sort(([a], [b]) => +a - +b).forEach(([lvl, arr]) => {
    arr.forEach((n, row) => {
      const owner = resolveOwnerFn(n, members);
      const x = X0 + (+lvl - 1) * COL_W;
      const totalH = arr.length * ROW_H;
      const y = Y0 + (totalH / 2) - (arr.length / 2) * ROW_H + row * ROW_H;
      const savedPos = savedPositions[n.id];
      const meta = collapseMeta[n.id] || {};
      flowNodes.push({
        id: n.id,
        type: 'dependency',
        position: sanitizePosition(savedPos, { x, y }),
        draggable: !!canMoveNodeFn?.(n) && !readOnly,
        data: {
          id: n.id,
          label: n.title,
          status: n.status,
          nodeType: normalizeMapNodeType(n.type, n.canonical_type),
          phase: n.phase, owner: owner?.name || null, ownerId: n.owner_id || null,
          dueDate: n.due_date, onOpen,
          canMove: !!canMoveNodeFn?.(n) && !readOnly,
          onCollapse, isCollapsed: meta.isCollapsed || false,
          downstreamCount: meta.downstreamCount || 0, hasChildren: meta.hasChildren || false,
        },
      });
    });
  });

  // Virtual root node
  const rootLevel1Nodes = rawNodes.filter((n) => level[n.id] === 1);
  const totalLevel1H    = rootLevel1Nodes.length * ROW_H;
  const rootY = Y0 + totalLevel1H / 2 - ROW_H / 2;
  const ROOT_ID = '__root__';
  flowNodes.unshift({
    id: ROOT_ID,
    type: 'dependency',
    position: { x: ROOT_X, y: rootY },
    draggable: false,
    style: { zIndex: 2 },
    data: { id: ROOT_ID, label: projectName, nodeType: 'root', onOpen, projectId },
  });

  // Real dependency edges
  const flowEdges = [];
  rawNodes.forEach((n) => {
    (n.depends_on || []).forEach((depId) => {
      flowEdges.push({
        id: `${depId}->${n.id}`, source: depId, target: n.id,
        type: 'insert',
        animated: mapDisplayStatus(n.status) === 'in_progress',
        style: { stroke: n.status === 'blocked' ? '#EF4444' : '#2D3748', strokeWidth: n.status === 'blocked' ? 2 : 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color: n.status === 'blocked' ? '#EF4444' : '#2D3748', width: 12, height: 12 },
        data: { readOnly },
      });
    });
  });

  // Root → level-1 edges (skip new standalone nodes)
  rootLevel1Nodes.forEach((n) => {
    if (skipSet.has(n.id)) return;
    flowEdges.push({
      id: `${ROOT_ID}->${n.id}`, source: ROOT_ID, target: n.id,
      type: 'smoothstep',
      style: { stroke: '#6C5CE7', strokeWidth: 1.5, strokeDasharray: '4 3' },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#6C5CE7', width: 10, height: 10 },
    });
  });

  return { nodes: flowNodes, edges: normalizeEdges(flowNodes, flowEdges) };
}

// ── Add Node modal ─────────────────────────────────────────────────────────────
function AddNodeModal({ context, onAdd, onClose, members = [], existingNodes = [] }) {
  const [title, setTitle]       = useState('');
  const [type, setType]         = useState('internal');
  const [assigneeId, setAssigneeId] = useState('');
  const [dueDate, setDueDate]   = useState('');
  const [linkFromId, setLinkFromId] = useState('');
  const [saving, setSaving]     = useState(false);
  const { T, TC } = useTerminology();

  const isToolbar = context?.mode === 'toolbar';

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    const selectedMember = members.find((m) => m.id === assigneeId);
    const resolvedContext = isToolbar && linkFromId
      ? { ...context, mode: 'drag', fromId: linkFromId }
      : context;
    await onAdd({ title: title.trim(), type, context: resolvedContext, owner_id: assigneeId || null, owner: selectedMember?.name || null, dueDate: dueDate || null });
    setSaving(false);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <form onSubmit={handleSubmit} className="bg-dos-surface border border-dos-border rounded-xl p-6 w-80 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-dos-text">
            {context?.mode === 'insert' ? `Insert ${TC} Between` : `Add ${TC}`}
          </h3>
          <button type="button" onClick={onClose} className="w-6 h-6 flex items-center justify-center rounded text-dos-muted hover:text-dos-text"><X size={14} /></button>
        </div>

        {context?.mode === 'insert' && (
          <div className="text-[10px] text-dos-muted bg-dos-surface2 rounded-md px-3 py-2">
            Will be inserted between <span className="text-dos-text font-medium">{context.sourceId}</span> and <span className="text-dos-text font-medium">{context.targetId}</span>
          </div>
        )}
        {context?.mode === 'drag' && (
          <div className="text-[10px] text-dos-accent bg-dos-accent/8 border border-dos-accent/20 rounded-md px-3 py-2">
            Connected from <span className="font-medium">{context.fromId}</span>
          </div>
        )}

        <div>
          <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Title</label>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className="input-field text-sm" placeholder={`${TC} title...`} />
        </div>
        <div>
          <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Type</label>
          <select value={type} onChange={(e) => setType(e.target.value)} className="input-field text-sm">
            <option value="internal">Task</option>
            <option value="external">External Dependency</option>
            <option value="approval_gate">Approval Gate</option>
          </select>
        </div>
        {isToolbar && (
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Link after task (optional)</label>
            <select value={linkFromId} onChange={(e) => setLinkFromId(e.target.value)} className="input-field text-sm">
              <option value="">No link (standalone)</option>
              {existingNodes.map((n) => <option key={n.id} value={n.id}>{n.title}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Assignee — determines who owns this task in the map</label>
          <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} className="input-field text-sm">
            <option value="">Unassigned</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div>
          <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Due Date (optional)</label>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="input-field text-sm" />
        </div>

        <div className="flex gap-2 pt-1">
          <button type="submit" disabled={saving || !title.trim()} className="btn-primary flex-1 text-xs py-2 disabled:opacity-50">
            {saving ? 'Adding…' : `Add ${TC}`}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-3">Cancel</button>
        </div>
      </form>
    </div>
  );
}

// ── Whiteboard floating widget ────────────────────────────────────────────────
const WHITEBOARD_SAMPLE = `We need to build a customer onboarding automation system. First, design the KYC verification flow — owned by compliance. Then build the document upload service, which depends on the KYC design. In parallel, the data team sets up the customer risk scoring model. Once document upload and risk scoring are done, build the automated approval engine. After that, compliance sign-off before production. The final step is deployment, needing both approval engine and compliance sign-off. DevOps sets up CI/CD — starts immediately, must finish before deployment.`;

function WhiteboardDAGCanvas({ nodes, edges }) {
  const NODE_W = 150, NODE_H = 52, GAP_X = 36, GAP_Y = 24;
  const incomingEdges = new Map();
  edges.forEach((e) => {
    if (!incomingEdges.has(e.target_id)) incomingEdges.set(e.target_id, []);
    incomingEdges.get(e.target_id).push(e.source_id);
  });
  const layers = new Map();
  const visited = new Set();
  function getLayer(id) {
    if (layers.has(id)) return layers.get(id);
    if (visited.has(id)) return 0;
    visited.add(id);
    const deps = incomingEdges.get(id) || [];
    const layer = deps.length === 0 ? 0 : Math.max(...deps.map(getLayer)) + 1;
    layers.set(id, layer);
    return layer;
  }
  nodes.forEach((n) => getLayer(n.id));
  const layerGroups = {};
  nodes.forEach((n) => { const l = layers.get(n.id) || 0; (layerGroups[l] = layerGroups[l] || []).push(n); });
  const maxPerLayer = Math.max(...Object.values(layerGroups).map((g) => g.length), 1);
  const svgW = Object.keys(layerGroups).length * (NODE_W + GAP_X) + 40;
  const svgH = maxPerLayer * (NODE_H + GAP_Y) + 40;
  const positions = new Map();
  Object.entries(layerGroups).forEach(([layer, group]) => {
    const l = parseInt(layer);
    const totalH = group.length * (NODE_H + GAP_Y) - GAP_Y;
    const startY = (svgH - totalH) / 2;
    group.forEach((n, i) => { positions.set(n.id, { x: 20 + l * (NODE_W + GAP_X), y: startY + i * (NODE_H + GAP_Y) }); });
  });
  const typeColors = { task: '#3B82F6', dependency: '#14B8A6', approval_gate: '#F59E0B' };
  return (
    <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full" style={{ minHeight: 200 }}>
      <defs><marker id="wbarrow" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto"><polygon points="0 0,8 3,0 6" fill="rgb(var(--dos-muted))" /></marker></defs>
      {edges.map((e, i) => {
        const from = positions.get(e.source_id), to = positions.get(e.target_id);
        if (!from || !to) return null;
        return <line key={i} x1={from.x + NODE_W} y1={from.y + NODE_H / 2} x2={to.x} y2={to.y + NODE_H / 2} stroke="rgb(var(--dos-border))" strokeWidth="1.5" markerEnd="url(#wbarrow)" />;
      })}
      {nodes.map((n) => {
        const pos = positions.get(n.id); if (!pos) return null;
        const color = typeColors[n.node_type] || '#6C5CE7';
        return (
          <g key={n.id}>
            <rect x={pos.x} y={pos.y} width={NODE_W} height={NODE_H} rx="7" fill="rgb(var(--dos-surface2))" stroke={color} strokeWidth="1.5" />
            <text x={pos.x + 10} y={pos.y + 19} fill="rgb(var(--dos-text))" fontSize="9" fontWeight="600">{n.label?.length > 20 ? n.label.slice(0, 20) + '…' : n.label}</text>
            <text x={pos.x + 10} y={pos.y + 33} fill="rgb(var(--dos-muted))" fontSize="8">{n.suggested_owner_name || 'Unassigned'}</text>
            <rect x={pos.x + NODE_W - 40} y={pos.y + 5} width={32} height={13} rx="3" fill={color} opacity="0.2" />
            <text x={pos.x + NODE_W - 38} y={pos.y + 14} fill={color} fontSize="7" fontWeight="600">{n.node_type?.replace('_', ' ')}</text>
          </g>
        );
      })}
    </svg>
  );
}

function WhiteboardWidget() {
  const { T, Ts } = useTerminology();
  const { selectedProjectId, currentUserId } = useApp();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [loading, setLoading] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [result, setResult] = useState(null);
  const [nodeApprovals, setNodeApprovals] = useState({});
  const [error, setError] = useState(null);
  // 'input' | 'review' | 'success'
  const [step, setStep] = useState('input');
  const [pushedCount, setPushedCount] = useState(0);

  function handleClose() {
    setOpen(false);
    // Reset to input if success so next open starts fresh
    if (step === 'success') {
      setStep('input'); setResult(null); setTranscript('');
      setNodeApprovals({}); setError(null);
    }
  }

  async function handleInterpret() {
    if (!transcript.trim()) return;
    setLoading(true); setResult(null); setError(null);
    try {
      const res = await apiPost('/whiteboard/interpret', { transcript });
      setResult(res);
      const approvals = {};
      (res.nodes || []).forEach((n) => { approvals[n.id] = true; });
      setNodeApprovals(approvals);
      setStep('review');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  async function handlePushToMap() {
    const approved = (result?.nodes || []).filter((n) => nodeApprovals[n.id]);
    if (!approved.length) return;
    setPushing(true);
    try {
      await Promise.all(approved.map((n) =>
        fetchAuthJSON(`${API}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            title: n.label,
            type: n.node_type === 'task' ? 'internal' : n.node_type === 'approval_gate' ? 'approval_gate' : 'external',
            project_id: selectedProjectId || null,
            owner_id: null,
            due_date: null,
            depends_on: [],
          }),
        })
      ));
      void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: ['projects', currentUserId] });
      setPushedCount(approved.length);
      setStep('success');
    } catch (err) { setError('Push failed: ' + err.message); }
    finally { setPushing(false); }
  }

  const approvedCount = Object.values(nodeApprovals).filter(Boolean).length;

  return (
    <>
      {/* Floating button — top-right of canvas */}
      <button
        onClick={() => setOpen(true)}
        title="Voice Whiteboard — describe a project to generate a DAG"
        className="absolute top-3 right-3 z-10 flex items-center gap-2 px-3 py-2 rounded-lg bg-dos-surface border border-dos-border text-xs font-medium text-dos-muted hover:text-dos-text hover:border-dos-accent/50 transition-all"
        style={{ boxShadow: '0 2px 12px rgba(0,0,0,0.5)' }}
      >
        <PenLine size={12} className="text-dos-accent" />
        <span className="hidden sm:inline">Whiteboard</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-dos-surface border border-dos-border rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-dos-border shrink-0">
              <div>
                <div className="text-sm font-bold text-dos-text flex items-center gap-2">
                  <PenLine size={14} className="text-dos-accent" />
                  Voice Whiteboard
                </div>
                <div className="text-[11px] text-dos-muted mt-0.5">
                  {step === 'input' && 'Describe your project → structured dependency graph'}
                  {step === 'review' && `${result?.nodes?.length || 0} ${Ts} generated — review and push to map`}
                  {step === 'success' && `${pushedCount} ${Ts} added to the Execution Map`}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {step === 'review' && (
                  <button onClick={() => setStep('input')} className="text-[10px] text-dos-muted hover:text-dos-text transition-colors">
                    ← Back
                  </button>
                )}
                <button onClick={handleClose} className="w-7 h-7 flex items-center justify-center rounded-lg text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all">
                  <X size={14} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">

              {/* ── STEP: INPUT ── */}
              {step === 'input' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] text-dos-muted uppercase tracking-wider">Project Description</label>
                    <button onClick={() => setTranscript(WHITEBOARD_SAMPLE)} className="text-[10px] text-dos-accent hover:underline">Load sample</button>
                  </div>
                  <textarea
                    className="input-field h-36 resize-none font-mono text-xs w-full"
                    placeholder="Describe your project as if speaking it aloud…"
                    value={transcript}
                    onChange={(e) => setTranscript(e.target.value)}
                  />
                  {error && <div className="px-3 py-2 bg-dos-danger/10 border border-dos-danger/30 rounded-lg text-xs text-dos-danger">{error}</div>}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-dos-muted">{transcript.split(/\s+/).filter(Boolean).length} words</span>
                    <button
                      className="btn-primary text-xs py-1.5 px-5 disabled:opacity-50"
                      disabled={!transcript.trim() || loading}
                      onClick={handleInterpret}
                    >
                      {loading ? 'Interpreting…' : '⬡ Interpret as DAG'}
                    </button>
                  </div>
                  {result?.cycle_detected && (
                    <div className="px-3 py-2 bg-dos-warning/10 border border-dos-warning/30 rounded-lg text-xs text-dos-warning">⚠ Cycle detected — {result.cycle_warning}</div>
                  )}
                </div>
              )}

              {/* ── STEP: REVIEW ── */}
              {step === 'review' && result?.nodes?.length > 0 && (
                <>
                  {/* DAG preview */}
                  <div className="bg-dos-surface2 rounded-xl p-3 border border-dos-border overflow-x-auto">
                    <WhiteboardDAGCanvas nodes={result.nodes} edges={result.edges || []} />
                  </div>

                  {/* Task checklist */}
                  <div>
                    <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">
                      Select {Ts} to push — {approvedCount}/{result.nodes.length} selected
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {result.nodes.map((node) => (
                        <div
                          key={node.id}
                          onClick={() => setNodeApprovals((prev) => ({ ...prev, [node.id]: !prev[node.id] }))}
                          className={`flex items-start gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-all ${
                            nodeApprovals[node.id] ? 'border-dos-success/40 bg-dos-success/5' : 'border-dos-border opacity-50'
                          }`}
                        >
                          <div className={`w-4 h-4 rounded flex items-center justify-center text-[10px] shrink-0 mt-0.5 ${nodeApprovals[node.id] ? 'bg-dos-success/20 text-dos-success' : 'bg-dos-surface2 text-dos-muted'}`}>
                            {nodeApprovals[node.id] ? '✓' : '○'}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-dos-text truncate">{node.label}</div>
                            <div className="text-[10px] text-dos-muted mt-0.5">{node.node_type?.replace('_', ' ')} · {node.suggested_owner_name || 'Unassigned'}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {error && <div className="px-3 py-2 bg-dos-danger/10 border border-dos-danger/30 rounded-lg text-xs text-dos-danger">{error}</div>}
                </>
              )}

              {/* ── STEP: SUCCESS ── */}
              {step === 'success' && (
                <div className="flex flex-col items-center justify-center py-12 gap-4 text-center">
                  <div className="w-14 h-14 rounded-full bg-dos-success/15 flex items-center justify-center">
                    <CheckCircle size={28} className="text-dos-success" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-dos-text">{pushedCount} {pushedCount !== 1 ? Ts : T} added to the Execution Map</div>
                    <div className="text-xs text-dos-muted mt-1">They appear as standalone {Ts}. Connect them on the map.</div>
                  </div>
                  <button
                    onClick={() => { setStep('input'); setResult(null); setTranscript(''); setNodeApprovals({}); setError(null); }}
                    className="text-xs text-dos-accent hover:underline"
                  >
                    Interpret another project
                  </button>
                </div>
              )}
            </div>

            {/* Footer — only on review step */}
            {step === 'review' && (
              <div className="px-5 py-4 border-t border-dos-border shrink-0 flex items-center justify-between gap-3">
                <span className="text-xs text-dos-muted">
                  {approvedCount} {approvedCount !== 1 ? Ts : T} selected
                </span>
                <button
                  className="btn-primary text-xs py-2 px-5 disabled:opacity-50 flex items-center gap-2"
                  disabled={approvedCount === 0 || pushing}
                  onClick={handlePushToMap}
                >
                  {pushing ? 'Pushing…' : `Push ${approvedCount} to Execution Map`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

// ── Execution Map side panel ──────────────────────────────────────────────────
// Shows per-person task breakdowns alongside the main canvas.
// "Focus" button syncs the main canvas to that member's individual DAG view.
// Project filter controls the same selectedProjectId used by the main canvas.
function ExecMapPanel({ allProjects, selectedProjectId, setSelectedProjectId, allNodes, members, isCEO, isPM, isTeamLead, teamViewMemberId, setTeamViewMemberId, setMapMode, openDrawer, onClose }) {
  const selectedProject = allProjects.find((p) => p.id === selectedProjectId) || allProjects[0];
  const projectNodeIds = new Set(selectedProject?.node_ids || []);
  const { Ts } = useTerminology();

  const contributorIds = new Set(
    (selectedProject?.workspace_contributor_ids || []).length > 0
      ? selectedProject.workspace_contributor_ids
      : (selectedProject?.stakeholders || []).map((s) => s.member_id)
  );
  const ceoid = members.find((m) => m.role_type === 'ceo')?.id;

  // CEO sees all non-CEO members; PM/team_lead see workspace contributors
  const panelMembers = isCEO
    ? members.filter((m) => m.id !== ceoid)
    : members.filter((m) => contributorIds.has(m.id) && m.id !== ceoid);

  return (
    <div className="w-80 shrink-0 border-l border-dos-border bg-dos-surface flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-dos-border shrink-0">
        <div className="flex items-center gap-2">
          <PanelRight size={13} className="text-dos-accent" />
          <span className="text-xs font-semibold text-dos-text">Execution Map</span>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-md hover:bg-dos-surface2 text-dos-muted hover:text-dos-text transition-colors"
        >
          <X size={13} />
        </button>
      </div>

      {/* Project filter */}
      {allProjects.length > 1 && (
        <div className="px-4 py-2.5 border-b border-dos-border shrink-0">
          <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Project</label>
          <select
            value={selectedProjectId || ''}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-1.5 text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
          >
            {allProjects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
      )}

      {/* Per-member task breakdowns */}
      <div className="flex-1 overflow-y-auto">
        {panelMembers.length === 0 ? (
          <div className="flex items-center justify-center h-24">
            <p className="text-xs text-dos-muted italic">No workspace members found.</p>
          </div>
        ) : (
          panelMembers.map((member) => {
            const memberTasks = allNodes.filter(
              (n) => n.owner_id === member.id &&
                !n.parent_node_id &&
                (projectNodeIds.size === 0 || projectNodeIds.has(n.id))
            );
            const blockedCount = memberTasks.filter((n) => n.status === 'blocked').length;
            const resolvedCount = memberTasks.filter((n) => n.status === 'resolved').length;
            const isActive = teamViewMemberId === member.id;

            return (
              <div
                key={member.id}
                className={`border-b border-dos-border/50 transition-colors ${isActive ? 'bg-dos-accent/5' : ''}`}
              >
                {/* Member row */}
                <div className="flex items-center gap-2.5 px-4 py-2.5">
                  <UserAvatar userId={member.id} name={member.name} size={24} />
                  <div className="flex-1 min-w-0">
                    <div className={`text-xs font-semibold truncate ${isActive ? 'text-dos-accent' : 'text-dos-text'}`}>
                      {member.name}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-dos-muted">
                      <span>{memberTasks.length} {Ts}</span>
                      {blockedCount > 0 && <span className="text-dos-danger font-semibold">{blockedCount} blocked</span>}
                      {resolvedCount > 0 && <span className="text-dos-success">{resolvedCount} done</span>}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setMapMode('team');
                      setTeamViewMemberId(isActive ? null : member.id);
                    }}
                    title={isActive ? 'Back to full project view' : `Focus ${member.name}'s map`}
                    className={`text-[10px] px-2 py-0.5 rounded-md border font-medium transition-all shrink-0 ${
                      isActive
                        ? 'bg-dos-accent text-white border-dos-accent'
                        : 'text-dos-muted border-dos-border hover:text-dos-accent hover:border-dos-accent/40 hover:bg-dos-accent/5'
                    }`}
                  >
                    {isActive ? 'Active' : 'Focus'}
                  </button>
                </div>

                {/* Task list */}
                {memberTasks.length > 0 ? (
                  <div className="pb-2">
                    {memberTasks.map((task) => {
                      const dotColor = STATUS_DOT[task.status] || STATUS_DOT.pending;
                      const isDone = task.status === 'resolved';
                      const isBlocked = task.status === 'blocked';
                      return (
                        <button
                          key={task.id}
                          onClick={() => openDrawer(task.id)}
                          className="w-full text-left px-4 pl-11 py-1 hover:bg-dos-surface2 transition-colors flex items-center gap-2 group"
                        >
                          <div style={{ width: 6, height: 6, borderRadius: '50%', background: dotColor, flexShrink: 0 }} />
                          <span className={`flex-1 min-w-0 text-[11px] truncate transition-colors ${isDone ? 'line-through text-dos-muted' : 'text-dos-text group-hover:text-dos-accent'}`}>
                            {task.title}
                          </span>
                          {isBlocked && <AlertTriangle size={9} className="text-dos-danger shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="px-4 pl-11 pb-2.5 text-[10px] text-dos-muted italic">No tasks in this project</p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// ── Project selector ──────────────────────────────────────────────────────────
// Receives user-scoped projects from parent — no separate fetch needed.
function truncateProjectName(name, max = 22) {
  if (!name) return 'Project';
  return name.length > max ? name.slice(0, max) + '…' : name;
}

function ProjectSelector({ projects, selectedProjectId, setSelectedProjectId }) {
  if (projects.length === 0) return null;
  const selected = projects.find((p) => p.id === selectedProjectId) || projects[0];
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] text-dos-muted hidden lg:block">Project:</span>
      <div className="relative">
        <select
          value={selected?.id || ''}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="text-xs font-medium bg-dos-surface2 border border-dos-border rounded-lg text-transparent pl-3 pr-6 py-1.5 min-w-[8rem] max-w-[14rem] cursor-pointer focus:outline-none focus:border-dos-accent appearance-none"
          title={selected?.name || ''}
        >
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {/* Overlay the truncated label on top of the invisible select text */}
        <span className="pointer-events-none absolute inset-0 flex items-center pl-3 pr-6 text-xs font-medium text-dos-text truncate">
          {truncateProjectName(selected?.name)}
        </span>
        <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-dos-muted" style={{ fontSize: 9 }}>▾</span>
      </div>
      {selected && (
        <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
          selected.status === 'active' ? 'text-dos-accent border-dos-accent/20 bg-dos-accent/8' : 'text-dos-muted border-dos-border'
        }`}>
          {selected.status}
        </span>
      )}
    </div>
  );
}

// ── Inner component ────────────────────────────────────────────────────────────
const STATUS_FILTERS = ['all', 'dependencies', 'blocked', 'in_progress', 'pending', 'resolved'];

function ExecutionMapInner() {
  const { screenToFlowPosition, fitView } = useReactFlow();
  const { data } = useWorkspaceData();
  const queryClient = useQueryClient();
  const { openDrawer, resolveOwner, currentUserId, selectedProjectId, setSelectedProjectId } = useApp();
  const mapLocation = useLocation();
  const fromWorkspace = new URLSearchParams(mapLocation.search).get('from') === 'workspace';
  const modeParam = new URLSearchParams(mapLocation.search).get('mode');

  const canvasBg   = cssVar('--dos-canvas-bg')  || '#0B0E14';
  const canvasGrid = cssVar('--dos-canvas-grid') || '#1E2330';

  const [statusFilter, setStatusFilter] = useState('all');
  const [showFilters, setShowFilters] = useState(false);
  // Persisted so it survives project-switch remounts (mapKey change causes full remount).
  // URL ?mode param always wins over localStorage so "My Map" (?mode=personal) reliably opens personal.
  const [mapMode, setMapMode] = usePageState('map_mode', modeParam === 'team' ? 'team' : 'personal');
  useEffect(() => {
    if (modeParam === 'personal' || modeParam === 'team') setMapMode(modeParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // run once on mount — overrides any stale localStorage value
  const [teamViewMemberId, setTeamViewMemberId] = useState(null);
  const [teamPanelOpen, setTeamPanelOpen] = useState(false);
  const [selectedTeamDept, setSelectedTeamDept] = useState(null);
  const [addModal, setAddModal] = useState(null);
  const [localNodes, setLocalNodes] = useState([]);
  const [localEdges, setLocalEdges] = useState([]);
  const [skipRootIds, setSkipRootIds] = useState([]);
  const [reanalyzingDAG, setReanalyzingDAG] = useState(false);
  const [execMapPanelOpen, setExecMapPanelOpen] = useState(false);
  // Node collapse: persisted per-project so collapse state survives refresh/navigation
  const [collapsedNodeIds, setCollapsedNodeIds] = usePageState(`map_collapsed_${selectedProjectId || 'default'}`, []);
  // Reset key: bumping this forces the sync effect to fire even when node IDs haven't changed
  const [resetKey, setResetKey] = useState(0);

  // Per-filter positions: keyed separately for personal vs team mode.
  // Personal mode:  per-user key so rearranging your own view never touches the shared layout.
  // Team mode:      shared key — this IS the source-of-truth layout for the workspace.
  // Structure: { [key]: { [nodeId]: { x, y } } }
  const [allPositions, setAllPositions] = usePageState('map_positions_v2', {});
  const posKey = mapMode === 'personal'
    ? `personal_${currentUserId}_${selectedProjectId || 'default'}_${statusFilter}`
    : `team_${selectedProjectId || 'default'}_${statusFilter}`;
  const currentPositions = allPositions[posKey] || {};

  const saveNodePosition = useCallback((nodeId, pos) => {
    if (!isFiniteNumber(pos?.x) || !isFiniteNumber(pos?.y)) return;
    setAllPositions((prev) => ({
      ...prev,
      [posKey]: { ...(prev[posKey] || {}), [nodeId]: pos },
    }));
  }, [posKey, setAllPositions]);

  const clearCurrentPositions = useCallback(() => {
    setAllPositions((prev) => {
      const next = { ...prev };
      delete next[posKey];
      return next;
    });
  }, [posKey, setAllPositions]);

  const members     = data?.team_members || [];
  const allProjects = data?.projects  || [];
  // Scope nodes to the current user's visible projects (plain computation — no extra hook)
  const allNodes = (() => {
    const raw = data?.tasks || [];
    if (!allProjects.length) return raw;
    const visibleProjectIds = new Set(allProjects.map((p) => p.id));
    const nodeToProject = {};
    allProjects.forEach((p) => (p.node_ids || []).forEach((nid) => { nodeToProject[nid] = p.id; }));
    return raw.filter((n) => {
      const pid = n.project_id || nodeToProject[n.id];
      return !pid || visibleProjectIds.has(pid);
    });
  })();

  // Role detection — combines persona + role_type field from team member data
  const { workspaceRole } = useWorkspacePersona();
  const { T: mapT, Ts: mapTs, TC: mapTC } = useTerminology();
  const isWorkspaceOwner = workspaceRole === WORKSPACE_ROLE.OWNER;
  const isDeptHead = workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT;
  const currentMember = members.find((m) => m.id === currentUserId);

  // role_type overrides: take precedence over rbac_tier-derived persona
  const isCEO      = currentMember?.role_type === 'ceo';
  const isPM       = currentMember?.role_type === 'pm';
  const isTeamLead = currentMember?.role_type === 'team_lead';
  // Project owners always get team-mode access regardless of role_type
  const isProjectOwner = allProjects.some((p) => p.owner_id === currentUserId);
  const canSeeTeamMode = isCEO || isPM || isTeamLead || isProjectOwner;

  // Guard: if URL said mode=team but this user can't see team mode, fall back to personal
  useEffect(() => {
    if (!canSeeTeamMode && mapMode === 'team') setMapMode('personal');
  }, [canSeeTeamMode, mapMode]);

  // Team map: read-only for CEOs (org-wide shared view) and non-workspace-owners.
  // Personal map: always editable — layout is stored per-user, never affects the shared DAG.
  const mapReadOnly = mapMode === 'team' && (isCEO || !isWorkspaceOwner);
  const canMoveNode = useCallback((n) => {
    if (!n) return false;
    if (isWorkspaceOwner || n.owner_id === currentUserId) return true;
    // Contributors can freely rearrange nodes in their personal view only.
    // Personal layout is stored per-user, so this never affects the shared/team DAG.
    if (mapMode === 'personal') return true;
    return false;
  }, [isWorkspaceOwner, currentUserId, mapMode]);

  // Reports: who this user can drill into in team mode
  // team_lead → direct reports; pm/project_owner → all members except self; ceo → nobody (dept-level only)
  const myReports = isTeamLead && currentMember
    ? members.filter((m) => m.manager_id === currentUserId)
    : (isPM || isProjectOwner)
    ? members.filter((m) => m.id !== currentUserId)
    : [];

  // All unique departments — exclude null (CEO has no department)
  const allDepartments = [...new Set(members.filter((m) => m.department).map((m) => m.department))].sort();

  // PM-scoped departments: only depts from projects the PM owns or is a stakeholder in.
  // Derived from node owners within those projects. Falls back to all departments if no
  // PM's managed departments: derived from all projects visible to them (= all their stakeholder projects).
  // Since allProjects is already scoped to the current user, every project in it is one the PM manages.
  const pmManagedDepts = useMemo(() => {
    if (!isPM) return allDepartments;
    const depts = new Set();
    allProjects.forEach((p) => {
      const owner = members.find((m) => m.id === p.owner_id);
      if (owner?.department) depts.add(owner.department);
    });
    return depts.size > 0 ? [...depts].sort() : allDepartments;
  }, [isPM, allProjects, members, allDepartments]);

  // Reset view state only when the active user actually changes (not on every mount).
  // Using a ref to track previous userId so project switches (which remount this component
  // via mapKey) don't incorrectly reset mapMode and kick the user out of team view.
  // selectedProjectId is also intentionally NOT reset here — see outer ExecutionMap effect.
  const prevUserIdRef = useRef(currentUserId);
  useEffect(() => {
    if (prevUserIdRef.current === currentUserId) return; // same user — project switch remount, do nothing
    prevUserIdRef.current = currentUserId;
    setMapMode('personal');
    setSelectedTeamDept(null);
    setTeamViewMemberId(null);
    setTeamPanelOpen(false);
    setStatusFilter('all');
  }); // no dep array — runs every render but skips unless userId changed

  // Notification / deep-link: open node drawer after navigating to the map
  useEffect(() => {
    if (mapLocation.pathname !== '/execution/map') return;
    try {
      const raw = sessionStorage.getItem(OPEN_TASK_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const nodeId = parsed?.taskId || parsed?.nodeId;
      if (!nodeId) return;
      sessionStorage.removeItem(OPEN_TASK_STORAGE_KEY);
      if (parsed.projectId) setSelectedProjectId(parsed.projectId);
      setTimeout(() => openDrawer(nodeId), 100);
    } catch {
      try {
        sessionStorage.removeItem(OPEN_TASK_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }, [mapLocation.pathname, mapLocation.key, setSelectedProjectId, openDrawer]);

  // If ?task=<id> (or legacy ?node=) is in the URL, select project and open drawer.
  useEffect(() => {
    const params = new URLSearchParams(mapLocation.search);
    const targetNodeId = params.get('task') || params.get('node');
    if (!targetNodeId || !allNodes.length) return;
    // Find the project that owns this node
    const nodeProjectMap = {};
    allProjects.forEach((p) => (p.node_ids || []).forEach((nid) => { nodeProjectMap[nid] = p.id; }));
    const targetNode = allNodes.find((n) => n.id === targetNodeId);
    if (!targetNode) return;
    const projectId = targetNode.project_id || nodeProjectMap[targetNodeId];
    if (projectId) setSelectedProjectId(projectId);
    // Small delay so the project filter settles before the drawer opens
    setTimeout(() => openDrawer(targetNodeId), 100);
  }, [allNodes.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // In team mode, CEO and PM need a dept selected — auto-pick first if none chosen.
  // PM uses their scoped dept list; CEO uses all departments.
  useEffect(() => {
    if (mapMode !== 'team' || (!isCEO && !isPM)) return;
    const deptList = isPM ? pmManagedDepts : allDepartments;
    if (!selectedTeamDept && deptList.length > 0) {
      setSelectedTeamDept(deptList[0]);
    } else if (selectedTeamDept && deptList.length > 0 && !deptList.includes(selectedTeamDept)) {
      // Selected dept no longer in scope (e.g. PM's projects changed) — reset
      setSelectedTeamDept(deptList[0]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapMode, isCEO, isPM, selectedTeamDept, pmManagedDepts.length, allDepartments.length]);

  const selectedProject  = allProjects.find((p) => p.id === selectedProjectId) || allProjects[0];
  const projectName      = selectedProject?.name || 'Project';
  const projectNodeIds   = new Set(selectedProject?.node_ids || []);

  // When there are no projects yet, show every node; otherwise scope to the selected project.
  const projectNodes = allProjects.length === 0
    ? allNodes
    : allNodes.filter((n) =>
        projectNodeIds.has(n.id) ||
        (selectedProject?.id && n.project_id === selectedProject.id)
      );
  const statusFiltered = statusFilter === 'all'
    ? projectNodes
    : statusFilter === 'dependencies'
    ? projectNodes.filter((n) => n.owner_id !== currentUserId && n.type !== 'approval_gate' && n.status !== 'resolved')
    : projectNodes.filter((n) => nodeMatchesStatusFilter(n, statusFilter));

  // ── Workspace visibility: non-members only see their own tasks ──────────────
  const isWorkspaceMember = canSeeTeamMode ||
    (selectedProject?.workspace_contributor_ids || []).includes(currentUserId) ||
    selectedProject?.owner_id === currentUserId;

  // ── Personal-scope helper ────────────────────────────────────────────────────
  // Returns nodes relevant to a specific user's personal map:
  //   • nodes assigned to them  (tasks, approval gates they own, external deps they own)
  //   • nodes their assigned work depends on  (blocking upstream dependencies)
  //
  // Dep lookup uses projectNodes (not statusFiltered) so deps are found regardless of
  // which status tab is active; the status filter is applied on the result.
  const buildPersonalScope = (userId) => {
    // Non-workspace-members only see their own tasks — no dependency context
    if (!isWorkspaceMember) {
      return statusFiltered.filter((n) => n.owner_id === userId).map((n) => ({
        ...n,
        perspective_role: n.canonical_type === 'approval_gate' ? 'approval_pending' : 'mine',
      }));
    }

    const ownedIds = new Set(
      projectNodes.filter((n) => n.owner_id === userId && !n.parent_node_id).map((n) => n.id)
    );
    const depIds = new Set();
    projectNodes.filter((n) => n.owner_id === userId).forEach((n) => {
      (n.depends_on || []).forEach((id) => depIds.add(id));
    });
    // downstream: nodes that depend on this user's tasks
    const downstreamIds = new Set();
    projectNodes.forEach((n) => {
      if (!ownedIds.has(n.id) && (n.depends_on || []).some((d) => ownedIds.has(d))) {
        downstreamIds.add(n.id);
      }
    });

    return statusFiltered
      .filter((n) => ownedIds.has(n.id) || depIds.has(n.id))
      .map((n) => {
        if (ownedIds.has(n.id)) {
          // own work: perspective_role = mine (or approval_pending if gate awaiting action)
          const role = (n.canonical_type === 'approval_gate' && n.status === 'pending')
            ? 'approval_pending'
            : (n.canonical_type === 'approval_gate' && n.requester_id === userId)
            ? 'approval_requested'
            : 'mine';
          return { ...n, perspective_role: role };
        }
        // Nodes this user depends on: surface as dependency or approval gate
        // (mirrors the My Team individual-member view transformation)
        const role = downstreamIds.has(n.id) ? 'dependent' : 'dependency';
        return {
          ...n,
          type: n.type === 'approval_gate' ? 'approval_gate' : 'external',
          perspective_role: role,
        };
      });
  };

  // Role-aware graph filter
  const employeeFiltered = (() => {
    // Personal mode (or users with no team-mode access):
    // show only what directly concerns this user — their work and what they're waiting on
    if (mapMode === 'personal' || (!isCEO && !isPM && !isTeamLead && !isProjectOwner)) {
      return buildPersonalScope(currentUserId);
    }

    // Team mode: individual member drill-down (team leads, PMs, and project owners)
    if ((isTeamLead || isPM || isProjectOwner) && teamViewMemberId) {
      // Individual member perspective: their own work stays as tasks;
      // what they are waiting on (owned by someone else) is translated to dependency/approval types.
      // Scope to projectNodes so only tasks belonging to the selected project are shown.
      const memberBase = statusFilter === 'all'
        ? projectNodes
        : projectNodes.filter((n) => nodeMatchesStatusFilter(n, statusFilter));
      const ownedIds = new Set(
        memberBase.filter((n) => n.owner_id === teamViewMemberId).map((n) => n.id)
      );
      // Nodes this person is blocked by / waiting on from other people.
      // Use allNodes for the dep lookup so cross-project dependencies still surface as external nodes.
      const waitingOnIds = new Set();
      memberBase.filter((n) => n.owner_id === teamViewMemberId).forEach((n) => {
        (n.depends_on || []).forEach((depId) => {
          const dep = allNodes.find((d) => d.id === depId);
          if (dep && dep.owner_id !== teamViewMemberId) waitingOnIds.add(depId);
        });
      });
      return memberBase
        .filter((n) => ownedIds.has(n.id) || waitingOnIds.has(n.id))
        .map((n) => {
          if (ownedIds.has(n.id)) return n; // their own work — keep original type
          // What they're waiting on: surface as dependency or approval gate
          return { ...n, type: n.type === 'approval_gate' ? 'approval_gate' : 'external' };
        });
    }
    if ((isCEO || isPM) && selectedTeamDept) {
      const deptMemberIds = new Set(members.filter((m) => m.department === selectedTeamDept).map((m) => m.id));
      // Scope to the selected project so dept view only shows tasks within that project.
      const teamBase = statusFilter === 'all'
        ? projectNodes
        : projectNodes.filter((n) => nodeMatchesStatusFilter(n, statusFilter));
      return teamBase.filter((n) => deptMemberIds.has(n.owner_id));
    }
    // Team lead / project owner "All in [workspace]" — source-of-truth DAG.
    // Force every node to 'internal' (TASK) — the ALL view shows structural flow, not user perspective.
    if (isTeamLead || isProjectOwner) {
      return statusFiltered.map((n) => ({ ...n, type: 'internal', canonical_type: 'task' }));
    }
    // CEO/PM in team mode with no dept chosen yet — show nothing until auto-select kicks in
    if (isCEO || isPM) return [];

    return buildPersonalScope(currentUserId);
  })();

  // Compute which nodes are hidden because they're downstream of a collapsed node
  const downstreamHiddenIds = useMemo(
    () => computeDownstreamIds(employeeFiltered, collapsedNodeIds),
    // collapsedNodeIds is a plain array — replace-atomic, ref changes only when content changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employeeFiltered, collapsedNodeIds]
  );

  // Remove hidden nodes from the layout input
  const filteredRaw = downstreamHiddenIds.size
    ? employeeFiltered.filter((n) => !downstreamHiddenIds.has(n.id))
    : employeeFiltered;

  // Build collapse metadata for each visible node
  const collapseMeta = useMemo(() => {
    // Build childrenOf for the full employeeFiltered graph (to know hasChildren)
    const childrenOf = {};
    employeeFiltered.forEach((n) => {
      (n.depends_on || []).forEach((depId) => {
        if (!childrenOf[depId]) childrenOf[depId] = [];
        childrenOf[depId].push(n.id);
      });
    });
    const meta = {};
    filteredRaw.forEach((n) => {
      const isCollapsed = collapsedNodeIds.includes(n.id);
      const downstreamCount = isCollapsed
        ? computeDownstreamIds(employeeFiltered, [n.id]).size
        : 0;
      meta[n.id] = {
        isCollapsed,
        downstreamCount,
        hasChildren: (childrenOf[n.id]?.length || 0) > 0,
      };
    });
    return meta;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredRaw, collapsedNodeIds, employeeFiltered]);

  const handleToggleCollapse = useCallback((nodeId) => {
    setCollapsedNodeIds((prev) =>
      prev.includes(nodeId) ? prev.filter((id) => id !== nodeId) : [...prev, nodeId]
    );
  }, []);

  const handleInsertBetween = useCallback((edgeId, sourceId, targetId) => {
    if (mapReadOnly) return;
    setAddModal({ mode: 'insert', edgeId, sourceId, targetId });
  }, [mapReadOnly]);

  const handleDeleteEdge = useCallback((edgeId, sourceId, targetId) => {
    if (mapReadOnly) return;
    // Remove edge from local state (use ref to avoid TDZ — setEdges declared below)
    setEdgesRef.current?.((eds) => eds.filter((e) => e.id !== edgeId));
    // Persist: remove sourceId from target node's depends_on
    const targetNode = allNodes.find((n) => n.id === targetId);
    if (targetNode) {
      const updated = (targetNode.depends_on || []).filter((d) => d !== sourceId);
      fetchAuthJSON(`${API}/tasks/${targetId}`, {
        method: 'PATCH',
        body: JSON.stringify({ depends_on: updated }),
      }).then(() => { void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] }); })
        .catch((err) => console.error('Failed to remove connection:', err));
    }
  }, [mapReadOnly, allNodes, queryClient]);

  // ── Node deletion (Delete key or node menu) ──────────────────────────────────
  // React Flow's `deleteKeyCode` removes nodes from the client view but does
  // nothing server-side. We intercept `onNodesDelete` to confirm + persist.
  const nodesRef = useRef([]);
  const [pendingDelete, setPendingDelete] = useState(null); // { nodes: [], titles: string }
  const [deleteLoading, setDeleteLoading] = useState(false);

  const handleNodesDelete = useCallback((toDelete) => {
    if (mapReadOnly) return;
    // Never delete the virtual project root.
    const real = (toDelete || []).filter((n) => n?.data?.nodeType !== 'root');
    if (!real.length) return;
    const titles = real.map((n) => n.data?.label || n.id).join(', ');
    setPendingDelete({ nodes: real, titles });
  }, [mapReadOnly]);

  const cancelDelete = useCallback(() => {
    if (!pendingDelete) return;
    // Restore the nodes React Flow optimistically removed from its local state.
    setNodesRef.current?.((curr) => {
      const existing = new Set(curr.map((n) => n.id));
      const restored = pendingDelete.nodes.filter((n) => !existing.has(n.id));
      return restored.length ? [...curr, ...restored] : curr;
    });
    setPendingDelete(null);
  }, [pendingDelete]);

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete || !currentUserId) return;
    setDeleteLoading(true);
    const tempPrefix = 'tmp_';
    const failures = [];
    try {
      for (const n of pendingDelete.nodes) {
        // Locally-added (unsaved) nodes: drop from local state, no backend call.
        if (n.id.startsWith(tempPrefix)) {
          setLocalNodes((prev) => prev.filter((ln) => ln.id !== n.id));
          continue;
        }
        try {
          await fetchAuthJSON(`${API}/tasks/${n.id}`, {
            method: 'DELETE',
            body: JSON.stringify({ user_id: currentUserId }),
          });
        } catch (err) {
          failures.push({ node: n, error: err });
        }
      }
      if (failures.length) {
        // Restore failed nodes so the map doesn't silently lie.
        setNodesRef.current?.((curr) => {
          const existing = new Set(curr.map((x) => x.id));
          const restored = failures
            .map((f) => f.node)
            .filter((n) => !existing.has(n.id));
          return restored.length ? [...curr, ...restored] : curr;
        });
        const firstMsg = failures[0].error?.message || 'Delete failed';
        console.error('[execution-map] delete failures:', failures);
        alert(
          failures.length === pendingDelete.nodes.length
            ? `Could not delete: ${firstMsg}`
            : `Deleted ${pendingDelete.nodes.length - failures.length}, but ${failures.length} failed: ${firstMsg}`,
        );
      }
      // Refresh source of truth so Kanban/My Tasks/etc. stay in sync.
      void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    } finally {
      setDeleteLoading(false);
      setPendingDelete(null);
    }
  }, [pendingDelete, currentUserId, queryClient]);

  // Triggered from a node's in-card delete button; routes through the same
  // confirmation dialog as the keyboard Delete key path.
  const handleDeleteNodeById = useCallback((nodeId) => {
    if (mapReadOnly) return;
    const node = nodesRef.current.find((n) => n.id === nodeId);
    if (!node || node.data?.nodeType === 'root') return;
    handleNodesDelete([node]);
  }, [mapReadOnly, handleNodesDelete]);

  // ── Compute layout — only recomputes when inputs meaningfully change ───────
  const { nodes: layoutNodes, edges: layoutEdges } = useMemo(() => {
    const combined = [
      ...filteredRaw,
      ...localNodes.map((ln) => ({ id: ln.id, title: ln.title, type: ln.type, depends_on: ln.depends_on || [], status: 'in_progress' })),
    ];
    const result = computeDAGLayout(
      combined,
      resolveOwner,
      members,
      openDrawer,
      handleToggleCollapse,
      currentPositions,
      projectName,
      skipRootIds,
      collapseMeta,
      mapReadOnly,
      canMoveNode,
      selectedProjectId
    );
    if (!mapReadOnly) {
      result.nodes = result.nodes.map((n) =>
        n.data?.nodeType === 'root'
          ? n
          : { ...n, data: { ...n.data, onDeleteNode: handleDeleteNodeById } }
      );
    }
    result.edges = result.edges.map((e) =>
      e.type === 'insert'
        ? { ...e, data: { ...e.data, readOnly: mapReadOnly, onInsert: mapReadOnly ? undefined : handleInsertBetween, onDelete: mapReadOnly ? undefined : handleDeleteEdge } }
        : e
    );
    const extra = localEdges.map((le) => ({
      ...le, type: 'insert',
      style: { stroke: '#2D3748', strokeWidth: 1.5 },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#2D3748', width: 12, height: 12 },
      data: { readOnly: mapReadOnly, onInsert: mapReadOnly ? undefined : handleInsertBetween, onDelete: mapReadOnly ? undefined : handleDeleteEdge },
    }));
    result.edges = normalizeEdges(result.nodes, [...result.edges, ...extra]);
    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredRaw, localNodes, localEdges, resolveOwner, members, openDrawer, handleToggleCollapse, handleInsertBetween, handleDeleteEdge, handleDeleteNodeById, currentPositions, projectName, skipRootIds, collapseMeta, mapReadOnly, canMoveNode]);

  // ── Initialize ReactFlow state from computed layout ───────────────────────
  // Component is key-mounted per project, so these initialize ONCE correctly.
  const [nodes, setNodes, onNodesChange] = useNodesState(layoutNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(layoutEdges);
  const canDragAnyNode = useMemo(() => nodes.some((n) => !!n?.data?.canMove), [nodes]);

  // Keep nodesRef current so handleDeleteNodeById can look up the full node by ID.
  useEffect(() => { nodesRef.current = nodes; }, [nodes]);

  // ── Sync when layout output changes: IDs, node data (status/title/owner), or edges ─
  // IDs-only was insufficient: edits from NodeDrawer (status, etc.) didn't update cards.
  // We still skip fitView unless the node set or resetKey changes so status edits don't re-zoom.
  const prevSyncRef = useRef({ fullSig: '', ids: '', resetKey: -1 });
  const setEdgesRef = useRef(null);
  setEdgesRef.current = setEdges;
  const setNodesRef = useRef(null);
  setNodesRef.current = setNodes;
  useEffect(() => {
    const ids = layoutNodes.map((n) => n.id).sort().join(',');
    const dataSig = layoutNodes
      .map((n) => {
        const d = n.data || {};
        return `${n.id}:${d.status ?? ''}:${d.label ?? ''}:${d.owner ?? ''}:${d.nodeType ?? ''}`;
      })
      .sort()
      .join('|');
    const edgeSig = layoutEdges
      .map((e) => `${e.id}:${e.animated ? '1' : '0'}:${String(e.style?.stroke ?? '')}`)
      .sort()
      .join('|');
    const fullSig = `${ids}|${dataSig}|${edgeSig}|r${resetKey}|m${mapMode}`;
    if (fullSig === prevSyncRef.current.fullSig) return;

    const prevIds = prevSyncRef.current.ids;
    const prevReset = prevSyncRef.current.resetKey;
    prevSyncRef.current = { fullSig, ids, resetKey };

    setNodes(layoutNodes);
    setEdges(layoutEdges);
    if (ids !== prevIds || resetKey !== prevReset) {
      requestAnimationFrame(() => {
        fitView({ padding: 0.18, duration: 300 });
      });
    }
  }, [layoutNodes, layoutEdges, setNodes, setEdges, fitView, resetKey, mapMode]);

  // ── Connect existing nodes by drag ─────────────────────────────────────────
  const onConnect = useCallback((connection) => {
    if (mapReadOnly) return;
    setEdges((eds) => {
      if (!connection?.source || !connection?.target) return eds;
      if (eds.some((e) => e.source === connection.source && e.target === connection.target)) return eds;
      return addEdge({
        ...connection,
        id: `${connection.source}->${connection.target}`,
        type: 'insert',
        style: { stroke: '#2D3748', strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#2D3748', width: 12, height: 12 },
        data: { onInsert: handleInsertBetween, onDelete: handleDeleteEdge },
      }, eds);
    });
    // Persist the new dependency: target node depends on source node.
    const targetNode = allNodes.find((n) => n.id === connection.target);
    if (targetNode) {
      const merged = [...new Set([...(targetNode.depends_on || []), connection.source])];
      fetchAuthJSON(`${API}/tasks/${connection.target}`, {
        method: 'PATCH',
        body: JSON.stringify({ depends_on: merged }),
      }).then(() => { void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] }); })
        .catch((err) => console.error('Failed to persist connection:', err));
    }
  }, [setEdges, handleInsertBetween, handleDeleteEdge, mapReadOnly, allNodes, queryClient]);

  // ── Drag to empty space ─────────────────────────────────────────────────────
  const onConnectEnd = useCallback((event, connectionState) => {
    if (mapReadOnly) return;
    if (connectionState?.isValid) return;
    const fromId = connectionState?.fromNode?.id;
    if (!fromId) return;
    const pos = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    setAddModal({ mode: 'drag', fromId, pos });
  }, [screenToFlowPosition, mapReadOnly]);

  // ── Dept-head approval actions ───────────────────────────────────────────
  async function handleApproveNode(nodeId) {
    await fetchAuthJSON(`${API}/tasks/${nodeId}`, { method: 'PATCH', body: JSON.stringify({ status: 'resolved' }) });
    void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  async function handleRejectNode(nodeId) {
    await fetchAuthJSON(`${API}/tasks/${nodeId}`, { method: 'PATCH', body: JSON.stringify({ status: 'in_progress' }) });
    void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  // ── Handle modal confirm ──────────────────────────────────────────────────
  async function handleAddNode({ title, type, context, owner_id, owner, dueDate }) {
    if (mapReadOnly) return;
    // For insert mode, capture the edge context BEFORE any async ops
    const insertContext = context?.mode === 'insert' ? { ...context } : null;

    const tempId  = `task_temp_${Date.now()}`;
    const isDrag  = context?.mode === 'drag';
    const dragFrom = isDrag && context.fromId && context.fromId !== '__root__' ? context.fromId : null;
    const tempNode = { id: tempId, title, type, depends_on: dragFrom ? [dragFrom] : [], status: 'pending', owner: owner || null };

    // Optimistic: add temp node + mark as standalone only if no real parent
    setLocalNodes((prev) => [...prev, tempNode]);
    if (!dragFrom) setSkipRootIds((prev) => [...prev, tempId]);

    // Save drop position immediately so layout uses it instead of computing a default
    if (isDrag && context.pos) {
      saveNodePosition(tempId, context.pos);
    }

    if (isDrag && context.fromId) {
      setLocalEdges((prev) => {
        const next = [...prev, { id: `${context.fromId}->${tempId}`, source: context.fromId, target: tempId }];
        const seen = new Set();
        return next.filter((e) => {
          if (seen.has(e.id)) return false;
          seen.add(e.id);
          return true;
        });
      });
    }

    // Handle insert edge-wiring synchronously (before async)
    if (insertContext) {
      setEdges((eds) => {
        const filtered = eds.filter((e) => e.id !== insertContext.edgeId);
        const edgeStyle = { stroke: '#2D3748', strokeWidth: 1.5 };
        const edgeME    = { type: MarkerType.ArrowClosed, color: '#2D3748', width: 12, height: 12 };
        const next = [
          ...filtered,
          { id: `${insertContext.sourceId}->${tempId}`, source: insertContext.sourceId, target: tempId, type: 'insert', style: edgeStyle, markerEnd: edgeME, data: { onInsert: handleInsertBetween, onDelete: handleDeleteEdge } },
          { id: `${tempId}->${insertContext.targetId}`, source: tempId, target: insertContext.targetId, type: 'insert', style: edgeStyle, markerEnd: edgeME, data: { onInsert: handleInsertBetween, onDelete: handleDeleteEdge } },
        ];
        const seen = new Set();
        return next.filter((e) => {
          if (seen.has(e.id)) return false;
          seen.add(e.id);
          return true;
        });
      });
    }

    // Persist to backend
    try {
      const { task: node } = await fetchAuthJSON(`${API}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          title, type,
          project_id: selectedProject?.id || null,
          owner_id: owner_id || null,
          due_date: dueDate || null,
          depends_on: dragFrom
            ? [dragFrom]
            : insertContext
            ? (insertContext.sourceId === '__root__' ? [] : [insertContext.sourceId])
            : [],
        }),
      });

      // Transfer saved drop position from temp ID to real node ID
      if (isDrag && context.pos) {
        setAllPositions((prev) => {
          const posMap = { ...(prev[posKey] || {}) };
          delete posMap[tempId];
          posMap[node.id] = context.pos;
          return { ...prev, [posKey]: posMap };
        });
      }

      // Replace temp → real in all collections atomically
      setLocalNodes((prev) => prev.filter((n) => n.id !== tempId));
      setLocalEdges((prev) => {
        const filtered = prev.filter((e) => e.source !== tempId && e.target !== tempId);
        // Drag-created nodes have real depends_on in backend, so localEdge is no longer needed
        return filtered;
      });
      if (!dragFrom) setSkipRootIds((prev) => [...prev.filter((id) => id !== tempId), node.id]);

      // Update insert edges to use real ID
      if (insertContext) {
        setEdges((eds) => {
          const rewired = eds.map((e) => {
            if (e.source === tempId) return { ...e, id: `${insertContext.sourceId}->${node.id}`, source: insertContext.sourceId, target: node.id };
            if (e.target === tempId) return { ...e, id: `${node.id}->${insertContext.targetId}`, source: node.id, target: insertContext.targetId };
            return e;
          });
          const seen = new Set();
          return rewired.filter((e) => {
            if (seen.has(e.id)) return false;
            seen.add(e.id);
            return true;
          });
        });

        // Persist "between" semantics: target now depends on the new node.
        const targetNode =
          allNodes.find((n) => n.id === insertContext.targetId)
          || projectNodes.find((n) => n.id === insertContext.targetId)
          || filteredRaw.find((n) => n.id === insertContext.targetId);

        const baseDeps = Array.isArray(targetNode?.depends_on) ? targetNode.depends_on : [];
        const pruned = insertContext.sourceId === '__root__'
          ? baseDeps
          : baseDeps.filter((d) => d !== insertContext.sourceId);
        const updatedDeps = [...new Set(pruned.concat(node.id))];

        await fetchAuthJSON(`${API}/tasks/${insertContext.targetId}`, {
          method: 'PATCH',
          body: JSON.stringify({ depends_on: updatedDeps.length ? updatedDeps : [node.id] }),
        });
      }

      // Refresh data so NodeDrawer can find the real node
      void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      queryClient.invalidateQueries({ queryKey: ['projects', currentUserId] });

      // If the node was added without an explicit connection context (standalone toolbar add),
      // give the background AI ~3 seconds to compute DAG placement then apply high-confidence suggestions.
      if (!dragFrom && !insertContext && node?.id) {
        setTimeout(async () => {
          try {
            const result = await fetchAuthJSON(`${API}/tasks/${node.id}/apply-ai-connections`, { method: 'POST' });
            if (result?.applied?.length > 0) {
              // AI connected the node — remove it from standalone list and refresh
              setSkipRootIds((prev) => prev.filter((id) => id !== node.id));
              void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
            }
          } catch {
            // Non-critical — node stays standalone if AI placement fails
          }
        }, 3500); // 3.5s lets the background AI call finish before we read results
      }
    } catch (err) {
      console.error('Failed to persist task:', err);
    }
  }

  const counts = {
    all:          projectNodes.length,
    dependencies: projectNodes.filter((n) => n.owner_id !== currentUserId && n.type !== 'approval_gate' && n.status !== 'resolved').length,
    blocked:      projectNodes.filter((n) => n.status === 'blocked').length,
    in_progress:  projectNodes.filter((n) => n.status === 'in_progress').length,
    pending:          projectNodes.filter((n) => n.status === 'pending').length,
    resolved:         projectNodes.filter((n) => n.status === 'resolved').length,
    pending_approval: projectNodes.filter((n) => n.status === 'pending_approval').length,
  };

  return (
    <div className="flex flex-col h-full w-full min-w-0 min-h-0">
      {/* Toolbar */}
      <div className="flex items-center justify-between px-5 py-3 border-b border-dos-border bg-dos-surface/90 shrink-0 gap-3 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Project switcher — visible to all users */}
          <ProjectSelector
            projects={allProjects}
            selectedProjectId={selectedProjectId}
            setSelectedProjectId={setSelectedProjectId}
          />
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-all border ${
              showFilters ? 'bg-dos-accent/10 border-dos-accent/30 text-dos-accent' : 'border-dos-border text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
            }`}
          >
            <Filter size={11} />
            Filter{statusFilter !== 'all' ? ' •' : ''}
          </button>
          {showFilters && (
            <div className="flex gap-1 flex-wrap">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f}
                  onClick={() => setStatusFilter(f)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                    statusFilter === f ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
                  }`}
                >
                  {f === 'all' ? `All (${counts.all})` : f === 'dependencies' ? `Dependencies (${counts.dependencies})` : `${STATUS_LABEL[f] || f.replace('_', ' ')} (${counts[f]})`}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Personal / Team toggle — team leads, PMs, CEO, and project owners */}
          {(isCEO || isPM || isTeamLead || isProjectOwner) && (
            <div className="flex gap-0.5 bg-dos-surface2 border border-dos-border rounded-lg p-0.5">
              <button
                onClick={() => { setMapMode('personal'); setTeamPanelOpen(false); }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  mapMode === 'personal' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'
                }`}
              >
                My Map
              </button>
              <button
                onClick={() => setMapMode('team')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  mapMode === 'team' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'
                }`}
              >
                My Team
              </button>
            </div>
          )}
          {mapReadOnly && (
            <span className="text-[10px] text-dos-muted bg-dos-surface2 border border-dos-border px-2 py-1 rounded-md">
              View only
            </span>
          )}
          {/* Reanalyze DAG — available in team mode full-project view to infer task relationships */}
          {mapMode === 'team' && !teamViewMemberId && selectedProjectId && (
            <button
              onClick={async () => {
                if (reanalyzingDAG) return;
                setReanalyzingDAG(true);
                try {
                  await fetchAuthJSON(`${API}/tasks/reanalyze-dag`, {
                    method: 'POST',
                    body: JSON.stringify({ project_id: selectedProjectId }),
                  });
                  clearCurrentPositions();
                  void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
                } catch { /* non-critical */ } finally {
                  setReanalyzingDAG(false);
                }
              }}
              disabled={reanalyzingDAG}
              title="Use AI to infer dependency connections between all tasks in this workspace"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-text text-xs transition-all disabled:opacity-50"
            >
              <Sparkles size={11} className={reanalyzingDAG ? 'animate-pulse text-dos-accent' : ''} />
              <span className="hidden sm:inline">{reanalyzingDAG ? 'Analyzing…' : 'Infer Connections'}</span>
            </button>
          )}
          {localNodes.length > 0 && (
            <span className="text-[10px] text-dos-warning bg-dos-warning/10 border border-dos-warning/20 px-2 py-1 rounded-md">
              {localNodes.length} saving…
            </span>
          )}

          {!mapReadOnly && (
            <>
              <button
                onClick={() => {
                  clearCurrentPositions();
                  setResetKey((k) => k + 1);
                }}
                title="Reset task positions to default layout for this filter view"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-text text-xs transition-all"
              >
                <RotateCcw size={11} />
                <span className="hidden sm:inline">Reset Layout</span>
              </button>
              <button
                onClick={() => setAddModal({ mode: 'toolbar' })}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/80 transition-all"
              >
                <Plus size={12} />
                Add {mapTC}
              </button>
            </>
          )}
          <div className="text-xs text-dos-muted hidden lg:block">
            {mapReadOnly && mapMode === 'personal'
              ? 'Viewing your own map · Switch to Team to see team execution'
              : mapReadOnly && mapMode === 'team'
              ? 'Click a task to view details · Use the team panel to switch views'
              : 'Click task · Drag handle to connect · + on edge to insert'}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-5 px-5 py-2 border-b border-dos-border bg-dos-surface/60 text-[10px] shrink-0 flex-wrap">
        {Object.entries(NODE_ACCENT).filter(([t]) => t !== 'root').map(([type, vis]) => (
          <div key={type} className="flex items-center gap-1.5">
            <div style={{ width: 10, height: 10, borderRadius: 2, background: `${vis.accent}22`, borderLeft: `3px solid ${vis.accent}` }} />
            <span style={{ color: vis.accent }}>{vis.label}</span>
          </div>
        ))}
        <div className="w-px h-3 bg-dos-border" />
        {Object.entries(STATUS_DOT).map(([status, color]) => (
          <div key={status} className="flex items-center gap-1">
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: color }} />
            <span className="text-dos-muted">{STATUS_LABEL[status] || status.replace('_', ' ')}</span>
          </div>
        ))}
        <div className="ml-auto flex items-center gap-3 text-dos-muted">
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-px bg-dos-danger" />
            <span>Blocked edge</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Home size={9} />
            <span>Root task</span>
          </div>
        </div>
      </div>

      {/* Canvas */}
      <div className="flex-1 flex min-h-0">
      <div className="relative flex-1 min-w-0">
        {/* Team panel — visible to team leads, PMs, CEO, and project owners in team mode only */}
        {(isTeamLead || isPM || isCEO || isProjectOwner) && mapMode === 'team' && (
          <div className="absolute top-4 left-4 z-10">
            {/* Trigger button */}
            <button
              onClick={() => setTeamPanelOpen((v) => !v)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium shadow-lg backdrop-blur-sm transition-all ${
                teamViewMemberId || selectedTeamDept
                  ? 'bg-dos-accent text-white border-dos-accent/60'
                  : 'bg-dos-surface/95 text-dos-text border-dos-border hover:border-dos-muted'
              }`}
            >
              <span>
                {teamViewMemberId
                  ? members.find((r) => r.id === teamViewMemberId)?.name || 'Team'
                  : `All in ${selectedProject?.workspace_name || selectedProject?.name || 'Workspace'}`}
              </span>
              <ChevronDown size={12} className={`transition-transform ${teamPanelOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown */}
            {teamPanelOpen && (
              <div className="mt-1.5 w-60 bg-dos-surface/95 border border-dos-border rounded-xl shadow-2xl backdrop-blur-sm overflow-hidden max-h-[70vh] overflow-y-auto">

                {/* CEO view: team (dept) switcher only — no member drill-down, no All Teams */}
                {isCEO && (
                  <>
                    <div className="px-3 py-2 border-b border-dos-border">
                      <div className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold">Teams</div>
                    </div>
                    <div className="py-1">
                      {allDepartments.map((dept) => {
                        const deptMembers = members.filter((m) => m.department === dept);
                        const nodeCount = allNodes.filter((n) => deptMembers.some((m) => m.id === n.owner_id)).length;
                        const blockedCount = allNodes.filter((n) => deptMembers.some((m) => m.id === n.owner_id) && n.status === 'blocked').length;
                        const isSelected = selectedTeamDept === dept;
                        return (
                          <button
                            key={dept}
                            onClick={() => { setSelectedTeamDept(dept); setTeamViewMemberId(null); setTeamPanelOpen(false); }}
                            className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center gap-2 ${
                              isSelected ? 'bg-dos-accent/15 text-dos-accent font-medium' : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSelected ? 'bg-dos-accent' : 'bg-dos-muted/40'}`} />
                            <div className="flex-1 min-w-0">
                              <div className="truncate">{dept}</div>
                              <div className="text-[10px] text-dos-muted">{deptMembers.length} members</div>
                            </div>
                            <div className="shrink-0 text-right">
                              {blockedCount > 0 && <div className="text-[9px] text-dos-danger font-semibold">{blockedCount} blocked</div>}
                              <div className="text-[9px] text-dos-muted">{nodeCount} {mapTs}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* PM + Team Lead + Project Owner view: workspace-scoped — "All in [workspace]" + individual perspectives */}
                {(isPM || isTeamLead || isProjectOwner) && (() => {
                  const workspaceName = selectedProject?.workspace_name || selectedProject?.name || 'Workspace';
                  // Workspace members: all contributors to the selected project who have tasks,
                  // falling back to all stakeholders. Not limited to direct reports —
                  // a team lead may manage a workspace with contributors from other teams.
                  const contributorIds = new Set(
                    (selectedProject?.workspace_contributor_ids || []).length > 0
                      ? selectedProject.workspace_contributor_ids
                      : (selectedProject?.stakeholders || []).map((s) => s.member_id)
                  );
                  // Exclude the current user and CEO (super_admin) — they don't appear as drillable members
                  const ceoid = members.find((m) => m.role_type === 'ceo')?.id;
                  const workspaceMembers = members.filter(
                    (m) => contributorIds.has(m.id) && m.id !== currentUserId && m.id !== ceoid
                  );
                  return (
                    <>
                      <div className="px-3 py-2 border-b border-dos-border">
                        <div className="text-[10px] text-dos-muted uppercase tracking-wider font-semibold truncate">{workspaceName}</div>
                      </div>
                      <div className="py-1">
                        {/* All combined view */}
                        <button
                          onClick={() => { setTeamViewMemberId(null); setTeamPanelOpen(false); }}
                          className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center gap-2 ${
                            !teamViewMemberId ? 'bg-dos-accent/15 text-dos-accent font-medium' : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-dos-accent shrink-0" />
                          <span className="flex-1 truncate">All in {workspaceName}</span>
                        </button>
                        {/* Individual member perspectives */}
                        {workspaceMembers.map((report) => {
                          const nodeCount = allNodes.filter((n) => n.owner_id === report.id).length;
                          const blockedCount = allNodes.filter((n) => n.owner_id === report.id && n.status === 'blocked').length;
                          const isSelected = teamViewMemberId === report.id;
                          return (
                            <button
                              key={report.id}
                              onClick={() => { setTeamViewMemberId(isSelected ? null : report.id); setTeamPanelOpen(false); }}
                              className={`w-full text-left px-3 py-2 text-xs transition-colors flex items-center gap-2 ${
                                isSelected ? 'bg-dos-accent/15 text-dos-accent font-medium' : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
                              }`}
                            >
                              <UserAvatar userId={report.id} name={report.name} size={20} />
                              <div className="flex-1 min-w-0">
                                <div className="truncate">{report.name}</div>
                                <div className="text-[10px] text-dos-muted truncate">{report.job_title}</div>
                              </div>
                              <div className="shrink-0 text-right">
                                {blockedCount > 0 && <div className="text-[9px] text-dos-danger font-semibold">{blockedCount}</div>}
                                <div className="text-[9px] text-dos-muted">{nodeCount}n</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}


              </div>
            )}
          </div>
        )}
        {!mapReadOnly && <WhiteboardWidget />}
        {mapMode === 'personal' && filteredRaw.length === 0 && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center z-10"
            style={{ background: canvasBg }}
          >
            <div className="w-16 h-16 rounded-2xl bg-dos-surface2 border border-dos-border flex items-center justify-center">
              <MapPin size={24} className="text-dos-muted" />
            </div>
            <p className="text-dos-text text-sm font-medium">No tasks assigned to you</p>
            <p className="text-dos-muted text-xs max-w-xs">
              Tasks appear here when you are set as the assignee. Switch to My Team to see the full project DAG.
            </p>
          </div>
        )}
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodesDelete={mapReadOnly ? undefined : handleNodesDelete}
          onConnect={mapReadOnly ? undefined : onConnect}
          onConnectEnd={mapReadOnly ? undefined : onConnectEnd}
          onNodeDragStop={(_, node) => {
            if (!node?.data?.canMove) return;
            saveNodePosition(node.id, { x: node.position.x, y: node.position.y });
          }}
          nodesDraggable={canDragAnyNode}
          nodesConnectable={!mapReadOnly}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: 0.18 }}
          minZoom={0.1}
          maxZoom={2.5}
          style={{ background: canvasBg }}
          proOptions={{ hideAttribution: true }}
          deleteKeyCode={mapReadOnly ? null : 'Delete'}
        >
          <Background color={canvasGrid} gap={24} size={1} />
          <Controls style={{ background: 'rgb(var(--dos-surface2))', border: '1px solid rgb(var(--dos-border))', borderRadius: 8 }} />
          <MiniMap
            nodeColor={(n) => n.data?.nodeType === 'root' ? '#6C5CE7' : (STATUS_DOT[n.data?.status] || '#6B7280')}
            style={{ background: 'rgb(var(--dos-surface))', border: '1px solid rgb(var(--dos-border))', borderRadius: 8 }}
          />
        </ReactFlow>
      </div> {/* end main map */}

      {/* Execution Map right panel */}
      {execMapPanelOpen && canSeeTeamMode && mapMode === 'team' && (
        <ExecMapPanel
          allProjects={allProjects}
          selectedProjectId={selectedProjectId}
          setSelectedProjectId={setSelectedProjectId}
          allNodes={allNodes}
          members={members}
          isCEO={isCEO}
          isPM={isPM}
          isTeamLead={isTeamLead}
          teamViewMemberId={teamViewMemberId}
          setTeamViewMemberId={setTeamViewMemberId}
          setMapMode={setMapMode}
          openDrawer={openDrawer}
          onClose={() => setExecMapPanelOpen(false)}
        />
      )}
      </div> {/* end canvas flex row */}

      {addModal && !mapReadOnly && (
        <AddNodeModal context={addModal} members={members} existingNodes={projectNodes} onAdd={handleAddNode} onClose={() => setAddModal(null)} />
      )}

      <DestructiveConfirmDialog
        open={!!pendingDelete}
        title={
          pendingDelete && pendingDelete.nodes.length > 1
            ? `Delete ${pendingDelete.nodes.length} tasks?`
            : 'Delete this task?'
        }
        description="This removes the task from the workspace, the Kanban board, and any dependency lists. This can't be undone."
        highlight={pendingDelete?.titles}
        confirmLabel={deleteLoading ? 'Deleting…' : 'Delete'}
        loading={deleteLoading}
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    </div>
  );
}

// ── Loading state ──────────────────────────────────────────────────────────────
function MapLoading() {
  const canvasBg = cssVar('--dos-canvas-bg') || '#0B0E14';
  return (
    <div className="flex-1 flex items-center justify-center" style={{ background: canvasBg }}>
      <div className="w-full max-w-5xl px-6">
        <div className="rounded-xl border border-dos-border bg-dos-surface/70 p-5 animate-pulse">
          <div className="h-5 w-48 rounded bg-dos-surface2 mb-4" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            <div className="h-10 rounded bg-dos-surface2" />
            <div className="h-10 rounded bg-dos-surface2" />
            <div className="h-10 rounded bg-dos-surface2" />
          </div>
          <div className="h-[360px] rounded-lg bg-dos-surface2 border border-dos-border" />
        </div>
      </div>
    </div>
  );
}

// ── Outer wrapper — key resets ReactFlow when project changes ─────────────────
export default function ExecutionMap() {
  const { selectedProjectId, setSelectedProjectId } = useApp();
  const { data } = useWorkspaceData();
  const location = useLocation();
  const fromWorkspace = new URLSearchParams(location.search).get('from') === 'workspace';

  // If ?project_id= is provided (e.g. from "View in graph" button), pre-select that project
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const pid = params.get('project_id');
    if (pid) setSelectedProjectId(pid);
  }, [location.search, setSelectedProjectId]);

  useEffect(() => {
    if (!data?.projects?.length) return;
    const params = new URLSearchParams(location.search);
    const allProjects = data.projects;
    const selected = allProjects.find((p) => String(p.id) === String(selectedProjectId));
    if (!selected) {
      setSelectedProjectId(allProjects[0].id);
      return;
    }
    const noWorkspaceProject = !selected.has_workspace && selected.workspace_name == null;
    if (noWorkspaceProject && params.get('from') === 'workspace') {
      const next = allProjects.find((p) => p.has_workspace) || allProjects[0];
      setSelectedProjectId(next.id);
    }
  }, [data?.projects, selectedProjectId, setSelectedProjectId, location.search]);

  // Key forces a full ReactFlow remount when:
  // 1. Data first loads (prevents fitView on empty canvas)
  // 2. Project switches (gives fresh state, correct fitView)
  const mapKey = data ? `map-${selectedProjectId || 'default'}` : 'map-loading';

  return (
    <div className="flex flex-col h-[calc(100vh-48px)] w-full min-w-0 min-h-0">
      {fromWorkspace && (
        <div className="shrink-0 px-4 py-2 border-b border-dos-border bg-dos-surface flex items-center">
          <Link
            to={selectedProjectId ? `/execution/kanban?project_id=${selectedProjectId}` : '/execution/kanban'}
            className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors"
          >
            <ArrowLeft size={12} /> Back to Workspace
          </Link>
        </div>
      )}
      {!data && <MapLoading />}
      {data && (
        <div className="flex-1 flex flex-col min-h-0 w-full min-w-0">
          <ReactFlowProvider key={mapKey}>
            <ExecutionMapInner />
          </ReactFlowProvider>
        </div>
      )}
    </div>
  );
}
