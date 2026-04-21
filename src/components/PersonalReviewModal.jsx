// ============================================================================
// PersonalReviewModal — Individual's view of their meeting outcomes
// Opened from the Home page when a team lead/PM has pushed items to them.
// Tabs: Review | Flow | People | Attach
// ============================================================================
import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { X, ArrowRight, CheckCircle, AlertCircle, Circle, Users } from 'lucide-react';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { WORKSPACE_ROLE } from '../lib/workspaceRole';
import { BOOTSTRAP_QUERY_KEY } from '../lib/queryConstants';

const TYPE_META = {
  task:          { label: 'Task',       colorClass: 'text-blue-400',   style: { background: 'rgba(59,130,246,0.12)', border: '1px solid rgba(59,130,246,0.35)', color: '#93C5FD' } },
  dependency:    { label: 'Dependency', colorClass: 'text-teal-400',   style: { background: 'rgba(20,184,166,0.12)', border: '1px solid rgba(20,184,166,0.35)', color: '#5EEAD4' } },
  approval_gate: { label: 'Approval',   colorClass: 'text-amber-400',  style: { background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.35)', color: '#FCD34D' } },
};

const REL_META = {
  task:                  { label: 'Your tasks',                colorClass: 'text-blue-400' },
  dependency_delivering: { label: 'Dependencies on you',       colorClass: 'text-teal-400' },
  approval_to_give:      { label: 'Approvals needed from you', colorClass: 'text-amber-400' },
  approval_requested:    { label: 'Approvals you requested',   colorClass: 'text-purple-400' },
};

// ── Review Tab ─────────────────────────────────────────────────────────────────
function ReviewTab({ assignments, workspaceRole }) {
  const groups = {};
  assignments.forEach((a) => {
    if (!groups[a.relationship]) groups[a.relationship] = [];
    groups[a.relationship].push(a);
  });

  const isEmployee = workspaceRole === WORKSPACE_ROLE.CONTRIBUTOR;
  const isAdmin = !isEmployee;

  return (
    <div className="space-y-5">
      {['task', 'dependency_delivering', 'approval_to_give', 'approval_requested'].map((rel) => {
        const items = groups[rel];
        if (!items?.length) return null;
        const meta = REL_META[rel];
        return (
          <div key={rel}>
            <div className={`text-[10px] font-bold uppercase tracking-widest mb-2 ${meta.colorClass}`}>
              {isEmployee
                ? (rel === 'task' ? `You've been assigned (${items.length})` : rel === 'dependency_delivering' ? `Blocking others (${items.length})` : `Approvals (${items.length})`)
                : `${meta.label} · ${items.length}`
              }
            </div>
            <div className="space-y-1.5">
              {items.map((a, i) => {
                const node = a.node;
                if (!node) return null;
                const isSalesItem = a.intent === 'add_subtask_to_opportunity';
                const typeMeta = TYPE_META[node.type] || TYPE_META.task;
                const subtaskTypeLabels = { note: 'Note', follow_up: 'Follow-Up', checklist: 'Checklist' };
                const subtaskLabel = isSalesItem && node.subtask_type ? subtaskTypeLabels[node.subtask_type] : null;
                return (
                  <div key={i} className="flex items-start gap-2.5 px-3 py-3 rounded-xl border border-dos-border bg-dos-surface2">
                    {subtaskLabel ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded shrink-0 mt-0.5 bg-dos-accent/15 text-dos-accent border border-dos-accent/30">
                        {subtaskLabel}
                      </span>
                    ) : (
                      <span style={typeMeta.style} className="text-[10px] font-bold px-2 py-0.5 rounded shrink-0 mt-0.5">
                        {typeMeta.label}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      {isSalesItem && node.opportunity_name && (
                        <p className="text-[10px] text-dos-accent font-semibold mb-0.5 truncate">{node.opportunity_name}</p>
                      )}
                      <p className="text-xs font-medium text-dos-text truncate">{node.title}</p>
                      {node.source_excerpt && (
                        <p className="text-[10px] text-dos-muted mt-0.5 italic leading-snug line-clamp-2">
                          "{node.source_excerpt}"
                        </p>
                      )}
                      {node.due_date && (
                        <p className="text-[10px] text-dos-warning mt-0.5">Due: {node.due_date}</p>
                      )}
                    </div>
                    {!isSalesItem && node.priority && (
                      <span className={`text-[10px] font-bold shrink-0 ${
                        node.priority === 'urgent' ? 'text-red-400' :
                        node.priority === 'high' ? 'text-orange-400' :
                        node.priority === 'medium' ? 'text-yellow-400' : 'text-dos-muted'
                      }`}>
                        {node.priority}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {assignments.length === 0 && (
        <p className="text-xs text-dos-muted italic">No items in this assignment.</p>
      )}
    </div>
  );
}

// ── Flow Tab ───────────────────────────────────────────────────────────────────
function FlowTab({ assignments }) {
  const nodes = assignments.map((a) => a.node).filter(Boolean);
  const nodeIds = new Set(nodes.map((n) => n.id));

  // Build connections from depends_on within this set
  const connections = [];
  nodes.forEach((node) => {
    (node.depends_on || []).forEach((depId) => {
      if (nodeIds.has(depId)) {
        connections.push({ from: depId, to: node.id });
      }
    });
  });

  // Topological order
  const inDegree = {};
  nodes.forEach((n) => { inDegree[n.id] = 0; });
  connections.forEach((c) => { inDegree[c.to] = (inDegree[c.to] || 0) + 1; });
  const order = [];
  const queue = nodes.filter((n) => !inDegree[n.id]);
  const visited = new Set();
  while (queue.length) {
    const n = queue.shift();
    if (visited.has(n.id)) continue;
    visited.add(n.id);
    order.push(n);
    connections.filter((c) => c.from === n.id).forEach((c) => {
      inDegree[c.to]--;
      if (inDegree[c.to] === 0) {
        const next = nodes.find((nd) => nd.id === c.to);
        if (next) queue.push(next);
      }
    });
  }
  nodes.forEach((n) => { if (!visited.has(n.id)) order.push(n); });

  return (
    <div className="space-y-5">
      <div>
        <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-3">
          Execution Order
        </div>
        {order.length === 0 ? (
          <p className="text-xs text-dos-muted italic">No items.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {order.map((node, i) => {
              const rel = assignments.find((a) => a.node_id === node.id)?.relationship;
              const meta = REL_META[rel] || REL_META.task;
              return (
                <div key={node.id} className="flex items-center gap-2">
                  <span className={`text-[10px] font-bold w-5 text-right shrink-0 tabular-nums ${meta.colorClass}`}>
                    {i + 1}
                  </span>
                  <div className="flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dos-border bg-dos-surface2">
                    <span className="flex-1 min-w-0 text-xs text-dos-text truncate">{node.title}</span>
                    <span className={`text-[10px] shrink-0 ${meta.colorClass}`}>{meta.label}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {connections.length > 0 && (
        <div>
          <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-2">
            Dependencies ({connections.length})
          </div>
          <div className="border border-dos-border rounded-xl overflow-hidden">
            {connections.map((c, i) => {
              const fromNode = nodes.find((n) => n.id === c.from);
              const toNode = nodes.find((n) => n.id === c.to);
              return (
                <div key={i} className="flex items-center gap-2 px-4 py-2.5"
                  style={{ borderBottom: i < connections.length - 1 ? '1px solid rgba(37,43,59,0.6)' : 'none' }}>
                  <span className="text-xs text-dos-text truncate max-w-[35%]">{fromNode?.title}</span>
                  <ArrowRight size={12} className="text-dos-muted shrink-0" />
                  <span className="text-xs text-dos-text truncate max-w-[35%]">{toNode?.title}</span>
                  <span className="ml-auto text-[10px] font-bold text-blue-400 shrink-0">precedes</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── People Tab ─────────────────────────────────────────────────────────────────
function PeopleTab({ assignments }) {
  const nodes = assignments.map((a) => ({ ...a.node, relationship: a.relationship })).filter(Boolean);

  // Collect unique people from nodes
  const peopleMap = {};
  nodes.forEach((node) => {
    if (node.owner_id && node.owner_name) {
      if (!peopleMap[node.owner_id]) peopleMap[node.owner_id] = { id: node.owner_id, name: node.owner_name, role: 'owner', items: [] };
      peopleMap[node.owner_id].items.push(node.title);
    }
    if (node.requester_id) {
      const key = `req_${node.requester_id}`;
      if (!peopleMap[key]) peopleMap[key] = { id: node.requester_id, name: node.requester_id, role: 'requester', items: [] };
      peopleMap[key].items.push(node.title);
    }
  });

  const people = Object.values(peopleMap);

  return (
    <div className="space-y-3">
      <p className="text-xs text-dos-muted">People involved in your assigned items.</p>
      {!people.length ? (
        <p className="text-xs text-dos-muted italic">No people data available.</p>
      ) : (
        people.map((person) => (
          <div key={person.id + person.role} className="flex items-start gap-3 px-4 py-3.5 rounded-xl border border-dos-border bg-dos-surface2">
            <div className="w-9 h-9 rounded-full bg-dos-accent/15 flex items-center justify-center text-dos-accent font-bold text-sm shrink-0">
              {person.name?.[0]?.toUpperCase() || '?'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-dos-text">{person.name}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-dos-surface border border-dos-border text-dos-muted uppercase tracking-wide">
                  {person.role}
                </span>
              </div>
              <p className="text-[11px] text-dos-muted mt-0.5">
                {person.items.length} item{person.items.length !== 1 ? 's' : ''}
              </p>
            </div>
            <Users size={14} className="text-dos-muted shrink-0 mt-1" />
          </div>
        ))
      )}
    </div>
  );
}

// ── Attach Tab ─────────────────────────────────────────────────────────────────
function AttachTab({ assignments }) {
  const nodes = assignments.map((a) => a.node).filter(Boolean).filter((n) => n.attach_after_id || n.attach_before_id);

  if (!nodes.length) {
    return (
      <div className="rounded-xl border border-dashed border-dos-border/50 p-5 text-center">
        <p className="text-xs text-dos-muted">No automatic placement context for your items.</p>
        <p className="text-[11px] text-dos-muted/70 mt-1">Your tasks will appear in the project graph after the team lead commits them to the Execution Map.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-dos-muted">Where your items will be placed in the project graph.</p>
      {nodes.map((node) => (
        <div key={node.id} className="px-4 py-3.5 rounded-xl border border-dos-border bg-dos-surface2">
          <p className="text-xs font-medium text-dos-text mb-1.5">{node.title}</p>
          {node.attach_after_id && (
            <p className="text-[11px] text-dos-muted">
              <span className="text-dos-accent">After:</span> {node.attach_after_id}
            </p>
          )}
          {node.attach_before_id && (
            <p className="text-[11px] text-dos-muted">
              <span className="text-dos-accent">Before:</span> {node.attach_before_id}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Main Modal ─────────────────────────────────────────────────────────────────
export default function PersonalReviewModal({ review, currentUserId, onClose, onCommitted, onDismissed }) {
  const [activeTab, setActiveTab] = useState('review');
  const [loading, setLoading] = useState(false);
  const [mappingNotice, setMappingNotice] = useState(null);
  const [error, setError] = useState(null);
  const queryClient = useQueryClient();
  const { workspaceRole } = useWorkspacePersona();
  const isEmployee = workspaceRole === WORKSPACE_ROLE.CONTRIBUTOR;
  const isAdmin = !isEmployee;

  const assignments = review?.node_assignments || [];
  const projectNames = (review?.project_ids || []).join(', ');

  // Sales mode: all assignments carry add_subtask_to_opportunity intent
  const isSalesReview = assignments.length > 0 && assignments.every((a) => a.intent === 'add_subtask_to_opportunity');

  const tabs = [
    { id: 'review',  label: 'Review',  badge: assignments.length },
    { id: 'people',  label: 'People',  badge: null },
  ];

  const taskCount = assignments.filter((a) => a.relationship === 'task').length;
  const depCount = assignments.filter((a) => a.relationship === 'dependency_delivering').length;
  const approvalCount = assignments.filter((a) => ['approval_to_give', 'approval_requested'].includes(a.relationship)).length;

  async function handleCommit() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAuthJSON(`${API}/meeting/reviews/${review.id}/commit`, {
        method: 'POST',
        body: JSON.stringify({ user_id: currentUserId }),
      });
      if (res.success) {
        setMappingNotice('Mapping AI is syncing your graph…');
        // Mapping AI runs in setImmediate after the response; give it a beat
        // before refetching the bootstrap so new nodes + edges are visible.
        setTimeout(() => {
          queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
          setMappingNotice(null);
          onCommitted(review.id);
        }, 1500);
      }
    } catch (err) {
      setError(err.message || 'Failed to push to project');
    } finally {
      setLoading(false);
    }
  }

  async function handleDismiss() {
    setLoading(true);
    try {
      await fetchAuthJSON(`${API}/meeting/reviews/${review.id}/dismiss`, {
        method: 'POST',
        body: JSON.stringify({ user_id: currentUserId }),
      });
      onDismissed(review.id);
    } catch { /* silently close */ }
    finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-dos-surface border border-dos-border rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[88vh]">

        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-dos-border shrink-0">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-bold text-dos-text">
                Your meeting outcomes
              </h2>
              <p className="text-xs text-dos-muted mt-1 leading-relaxed">
                From <span className="text-dos-text font-medium">{review.assigned_by_name}</span>
                {' · '}
                {taskCount > 0 && `${taskCount} task${taskCount !== 1 ? 's' : ''}`}
                {depCount > 0 && `${taskCount > 0 ? ', ' : ''}${depCount} dep${depCount !== 1 ? 's' : ''}`}
                {approvalCount > 0 && `${taskCount + depCount > 0 ? ', ' : ''}${approvalCount} approval${approvalCount !== 1 ? 's' : ''}`}
              </p>
              {isAdmin && (
                <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded bg-dos-accent/10 border border-dos-accent/20 text-dos-accent">
                  Full DAG view
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="w-7 h-7 rounded-md flex items-center justify-center text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all shrink-0 ml-4"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-dos-border px-6 shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 -mb-px transition-all ${
                activeTab === tab.id
                  ? 'border-dos-accent text-dos-accent'
                  : 'border-transparent text-dos-muted hover:text-dos-text'
              }`}
            >
              {tab.label}
              {tab.badge != null && tab.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-dos-surface2 text-dos-muted">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {activeTab === 'review'  && <ReviewTab assignments={assignments} workspaceRole={workspaceRole} />}
          {activeTab === 'people'  && <PeopleTab assignments={assignments} />}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-dos-border shrink-0">
          {error && <p className="text-xs text-dos-danger mb-3">{error}</p>}
          {mappingNotice && (
            <p className="text-xs text-dos-accent mb-3">{mappingNotice}</p>
          )}
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-dos-muted">
              {isSalesReview
                ? 'Adding subtasks directly to your opportunity cards.'
                : 'Pushing creates real tasks in your project and triggers Mapping AI to recompute dependencies.'}
            </p>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={handleDismiss}
                disabled={loading}
                className="btn-secondary text-xs px-4 py-2 disabled:opacity-50"
              >
                Dismiss
              </button>
              <button
                onClick={handleCommit}
                disabled={loading}
                className="btn-primary text-xs px-5 py-2 flex items-center gap-1.5 disabled:opacity-50"
              >
                {loading ? 'Pushing…' : isSalesReview ? 'Push to Campaign' : 'Push to Project'}
                {!loading && <CheckCircle size={13} />}
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
