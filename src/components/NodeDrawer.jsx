// ============================================================================
// NodeDrawer — Expanded node detail panel
// Tabs: Overview | History | Connections
// Inline owner editing, duplicate detection, wiki content, source meeting
// ============================================================================
import React, { useEffect, useRef, useState } from 'react';
import {
  X, ExternalLink, AlertTriangle, CheckCircle, Clock, Circle,
  User, Calendar, GitBranch, FileText, Trash2, Bell,
  AlertCircle, Mail, ChevronDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useDummyData, API } from '../data/useDummyData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { PERSONA } from '../lib/workspaceRole';

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS_CONFIG = {
  blocked:          { icon: AlertTriangle, color: 'text-dos-danger',   bg: 'bg-dos-danger/10',   border: 'border-dos-danger/30',   label: 'Blocked' },
  in_progress:      { icon: Clock,         color: 'text-dos-blue',     bg: 'bg-dos-blue/10',     border: 'border-dos-blue/30',     label: 'In Progress' },
  resolved:         { icon: CheckCircle,   color: 'text-dos-success',  bg: 'bg-dos-success/10',  border: 'border-dos-success/30',  label: 'Done' },
  pending:          { icon: Circle,        color: 'text-dos-muted',    bg: 'bg-dos-muted/10',    border: 'border-dos-muted/30',    label: 'Pending' },
  pending_approval: { icon: Clock,         color: 'text-dos-warning',  bg: 'bg-dos-warning/10',  border: 'border-dos-warning/30',  label: 'Pending Approval' },
};

// ── Node type config ──────────────────────────────────────────────────────────
const NODE_TYPE = {
  internal:      { label: 'Task',          color: '#3B82F6', bg: 'rgba(59,130,246,0.1)' },
  external:      { label: 'Dependency',    color: '#14B8A6', bg: 'rgba(20,184,166,0.1)' },
  approval_gate: { label: 'Approval Gate', color: '#F59E0B', bg: 'rgba(245,158,11,0.1)' },
};

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending;
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium ${cfg.color} ${cfg.bg} ${cfg.border}`}>
      <Icon size={11} />
      {cfg.label}
    </span>
  );
}

function TypeChip({ type }) {
  const t = NODE_TYPE[type];
  if (!t) return null;
  return (
    <span
      style={{ background: t.bg, color: t.color, borderRadius: 6, padding: '2px 8px', fontSize: 10, fontWeight: 700 }}
    >
      {t.label.toUpperCase()}
    </span>
  );
}

// ── Owner edit row ────────────────────────────────────────────────────────────
function OwnerRow({ owner, members, onSave, readOnly }) {
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState(owner?.id || '');

  if (!editing) {
    return (
      <div className="flex items-start gap-3 py-2.5 border-b border-dos-border">
        <User size={14} className="text-dos-muted mt-0.5 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-0.5">Owner</div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {owner ? (
                <>
                  <div
                    style={{ width: 18, height: 18, borderRadius: '50%', background: 'rgba(108,92,231,0.2)', color: '#6C5CE7', fontSize: 9, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                  >
                    {owner.name?.[0]?.toUpperCase()}
                  </div>
                  <span className="text-sm text-dos-text truncate">{owner.name}</span>
                  {owner.job_title && <span className="text-xs text-dos-muted">· {owner.job_title}</span>}
                </>
              ) : (
                <span className="text-sm text-dos-muted">Unassigned</span>
              )}
            </div>
            {!readOnly && (
              <button
                onClick={() => { setSelected(owner?.id || ''); setEditing(true); }}
                className="text-[10px] text-dos-muted hover:text-dos-accent underline underline-offset-2 shrink-0 transition-colors"
              >
                edit
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-dos-border">
      <User size={14} className="text-dos-muted mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">Owner</div>
        <div className="flex items-center gap-2">
          <select
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="flex-1 text-xs bg-dos-surface2 border border-dos-border rounded-md px-2 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent"
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name} — {m.job_title}</option>
            ))}
          </select>
          <button
            onClick={() => {
              const member = members.find((m) => m.id === selected) || null;
              onSave(member);
              setEditing(false);
            }}
            className="text-xs px-2.5 py-1.5 rounded-md bg-dos-accent text-white hover:bg-dos-accent/80 transition-all shrink-0"
          >
            Save
          </button>
          <button
            onClick={() => setEditing(false)}
            className="text-xs px-2 py-1.5 rounded-md bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-text transition-all shrink-0"
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Slack Activity Signals ────────────────────────────────────────────────────
const SLACK_ACTIVITIES = {
  node_001: [
    { status: 'done',        text: 'Aligned with Chidi on transaction schema for V2 fraud model input layer',  channel: '#fraud-detection',  date: 'Mar 11', person: 'Ada Okonkwo',   confidence: 88 },
    { status: 'in_progress', text: 'Coordinating with Daniel on labelled dataset export from data warehouse',  channel: '#fraud-detection',  date: 'Mar 15', person: 'Ada Okonkwo',   confidence: 81 },
  ],
  node_002: [
    { status: 'done',        text: 'Submitted DevOps ticket for Redis cluster sizing — 16GB requested',        channel: '#infra-requests',   date: 'Mar 13', person: 'Brian Eze',     confidence: 84 },
    { status: 'in_progress', text: 'Capacity planning doc circulated; Brian reviewing provisioning timeline',  channel: '#backend-eng',      date: 'Mar 16', person: 'Chidi Obi',     confidence: 72 },
    { status: 'blocked',     text: 'Waiting on DevOps sign-off before cluster spin-up can proceed',           channel: '#infra-requests',   date: 'Mar 17', person: 'Brian Eze',     confidence: 90 },
  ],
  node_003: [
    { status: 'done',        text: 'Downloaded DPIA template from Anita in compliance',                       channel: '#compliance',       date: 'Mar 15', person: 'Ngozi Adaeze',  confidence: 76 },
    { status: 'in_progress', text: 'Completing sections 2–4; expect to submit to DPO by end of week',         channel: '#compliance',       date: 'Mar 17', person: 'Ngozi Adaeze',  confidence: 83 },
  ],
  node_004: [
    { status: 'done',        text: 'Baseline model trained on Q4 2024 transaction dataset — AUC 0.91',        channel: '#ml-platform',      date: 'Mar 10', person: 'Ada Okonkwo',   confidence: 93 },
    { status: 'in_progress', text: 'Re-training with updated feature set; tracking experiment run #14',       channel: '#ml-platform',      date: 'Mar 17', person: 'Ada Okonkwo',   confidence: 87 },
  ],
  node_005: [
    { status: 'in_progress', text: 'VPC peering config drafted; sent to Kunle for network security review',   channel: '#infra-requests',   date: 'Mar 14', person: 'Brian Eze',     confidence: 79 },
    { status: 'blocked',     text: 'Approval gate unresolved — Kunle flagged routing conflict with prod VPC', channel: '#infra-requests',   date: 'Mar 16', person: 'Kunle Adeyemi', confidence: 88 },
  ],
  node_006: [
    { status: 'done',        text: 'Spark streaming job scaffold pushed to feature-pipeline branch',           channel: '#backend-eng',      date: 'Mar 12', person: 'Chidi Obi',     confidence: 85 },
    { status: 'in_progress', text: 'Integrating windowed aggregations for real-time feature delivery',        channel: '#backend-eng',      date: 'Mar 16', person: 'Chidi Obi',     confidence: 80 },
    { status: 'blocked',     text: 'Feature store write path blocked on Redis provisioning (node_002)',       channel: '#fraud-detection',  date: 'Mar 17', person: 'Ada Okonkwo',   confidence: 92 },
  ],
  node_007: [
    { status: 'done',        text: 'Reviewed existing Jira audit workflow with Amara for reuse opportunity',  channel: '#compliance',       date: 'Mar 13', person: 'Amara Nwosu',   confidence: 74 },
    { status: 'in_progress', text: 'Drafting audit trail schema — targeting append-only log in Supabase',     channel: '#compliance',       date: 'Mar 17', person: 'Amara Nwosu',   confidence: 81 },
  ],
  node_008: [
    { status: 'done',        text: 'Model latency benchmarked at p99 < 40ms on staging cluster',              channel: '#ml-platform',      date: 'Mar 14', person: 'Ada Okonkwo',   confidence: 90 },
    { status: 'in_progress', text: 'Hardening inference API — adding circuit-breaker pattern for fallback',   channel: '#backend-eng',      date: 'Mar 17', person: 'Chidi Obi',     confidence: 77 },
  ],
  node_009: [
    { status: 'done',        text: 'Canary rollout to 5% of payment traffic — zero false-positive spike',     channel: '#fraud-detection',  date: 'Mar 15', person: 'Ada Okonkwo',   confidence: 89 },
    { status: 'in_progress', text: 'Monitoring dashboards live; reviewing recall/precision on live traffic',  channel: '#fraud-detection',  date: 'Mar 17', person: 'Ada Okonkwo',   confidence: 85 },
  ],
};

function SlackSignalRow({ activity }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      className="relative flex items-start gap-2 text-xs"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span className="mt-0.5 shrink-0">
        {activity.status === 'done'        && <CheckCircle size={12} className="text-dos-success" />}
        {activity.status === 'in_progress' && <Clock size={12} className="text-dos-blue" />}
        {activity.status === 'blocked'     && <AlertCircle size={12} className="text-dos-warning" />}
      </span>
      <div className="flex-1 min-w-0">
        <span className={activity.status === 'done' ? 'text-dos-muted line-through' : 'text-dos-text'}>
          {activity.text}
        </span>
        <div className="text-[10px] text-dos-muted mt-0.5">{activity.channel} · {activity.date}</div>
      </div>
      {hovered && (
        <div className="absolute left-0 bottom-full mb-1.5 z-10 bg-dos-surface border border-dos-border rounded-lg px-2.5 py-2 shadow-xl w-64 pointer-events-none">
          <div className="text-[10px] space-y-1">
            <div className="flex justify-between gap-2">
              <span className="text-dos-muted">Channel</span>
              <span className="text-dos-text font-mono">{activity.channel}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-dos-muted">Date</span>
              <span className="text-dos-text">{activity.date}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-dos-muted">Inferred from</span>
              <span className="text-dos-text">{activity.person}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-dos-muted">Confidence</span>
              <span className={`font-semibold ${activity.confidence >= 85 ? 'text-dos-success' : activity.confidence >= 70 ? 'text-dos-warning' : 'text-dos-danger'}`}>
                {activity.confidence}%
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SlackActivityPreview({ nodeId }) {
  const { slackConnected } = useApp();
  const activities = SLACK_ACTIVITIES[nodeId];
  if (!slackConnected || !activities) return null;
  return (
    <div className="pt-4 border-t border-dos-border">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[10px] font-semibold text-dos-muted uppercase tracking-wider">Activity Signals</span>
        <span className="text-[9px] bg-dos-warning/15 text-dos-warning border border-dos-warning/25 px-1.5 py-0.5 rounded-full font-semibold">
          Preview · Demo data
        </span>
        <span className="text-[10px] text-dos-muted ml-auto">From Slack</span>
      </div>
      <div className="space-y-2.5">
        {activities.map((a, i) => <SlackSignalRow key={i} activity={a} />)}
      </div>
      <p className="text-[10px] text-dos-muted mt-3 italic">Hover a signal to see source attribution. Full integration available in the next release.</p>
    </div>
  );
}

// ── Overview tab ──────────────────────────────────────────────────────────────
function OverviewTab({ node, owner, members, onOwnerSave, readOnly }) {
  return (
    <div className="space-y-4">
      {/* Core fields */}
      <div className="bg-dos-surface2/60 rounded-xl divide-y divide-dos-border">
        <OwnerRow owner={owner} members={members} onSave={onOwnerSave} readOnly={readOnly} />

        {node.due_date && (
          <div className="flex items-start gap-3 py-2.5">
            <Calendar size={14} className="text-dos-muted mt-0.5 shrink-0" />
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-0.5">Due</div>
              <div className="text-sm text-dos-text">{node.due_date}</div>
            </div>
          </div>
        )}

        {node.risk_band && (
          <div className="flex items-start gap-3 py-2.5">
            <AlertTriangle size={14} className="text-dos-muted mt-0.5 shrink-0" />
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-0.5">Risk Band</div>
              <span className={`text-sm font-medium ${
                node.risk_band === 'high' ? 'text-dos-danger'
                : node.risk_band === 'medium' ? 'text-dos-warning'
                : 'text-dos-muted'
              }`}>
                {node.risk_band.charAt(0).toUpperCase() + node.risk_band.slice(1)}
              </span>
            </div>
          </div>
        )}

        {node.project_id && (
          <div className="flex items-start gap-3 py-2.5">
            <GitBranch size={14} className="text-dos-muted mt-0.5 shrink-0" />
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-0.5">Project</div>
              <div className="text-sm text-dos-text">{node.project_id}</div>
            </div>
          </div>
        )}
      </div>

      {/* Description */}
      {node.description && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">Description</div>
          <p className="text-sm text-dos-text leading-relaxed">{node.description}</p>
        </div>
      )}

      {/* Wiki content */}
      {node.wiki_content && (
        <div>
          <div className="flex items-center gap-1.5 text-[10px] text-dos-muted uppercase tracking-wider mb-2">
            <FileText size={11} />
            Wiki
          </div>
          <div className="bg-dos-surface2 rounded-lg px-3 py-2.5 text-xs text-dos-text/80 leading-relaxed">
            {node.wiki_content}
          </div>
        </div>
      )}

      {/* Slack Activity Signals — directly below wiki */}
      <SlackActivityPreview nodeId={node.id} />

      {/* Tags */}
      {node.tags?.length > 0 && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">Tags</div>
          <div className="flex flex-wrap gap-1.5">
            {node.tags.map((t) => (
              <span key={t} className="px-2 py-0.5 rounded-md bg-dos-accent/10 text-dos-accent text-xs border border-dos-accent/20">
                {t}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Duplicate warnings */}
      {node.potential_duplicates?.length > 0 && (
        <div className="px-3 py-3 bg-dos-warning/5 border border-dos-warning/30 rounded-xl">
          <div className="text-[10px] text-dos-warning font-bold uppercase tracking-wider mb-2">
            ⚠ Possible Duplicates
          </div>
          <div className="space-y-1.5">
            {node.potential_duplicates.map((d, i) => (
              <div key={i} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-dos-text truncate">{d.existing_title}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-dos-warning/70">{d.similarity}%</span>
                  <span className="text-[10px] text-dos-muted">existing node</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── History tab ───────────────────────────────────────────────────────────────
function HistoryTab({ node }) {
  return (
    <div className="space-y-4">
      {node.source_meeting_id ? (
        <div className="px-3 py-3 bg-dos-accent/5 border border-dos-accent/20 rounded-xl">
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1.5">Source Meeting</div>
          <div className="text-sm text-dos-accent font-medium">{node.source_meeting_id}</div>
          {node.committed_by && (
            <div className="text-xs text-dos-muted mt-1">
              Committed by <span className="text-dos-text">{node.committed_by}</span>
              {node.created_at && ` on ${new Date(node.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`}
            </div>
          )}
        </div>
      ) : (
        <div className="text-xs text-dos-muted italic">No source meeting recorded — node predates transcript tracking.</div>
      )}

      {node.last_activity_at && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Last Activity</div>
          <div className="text-xs text-dos-text">
            {new Date(node.last_activity_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
        </div>
      )}

      {node.confidence_score != null && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">AI Confidence at Extraction</div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 bg-dos-surface2 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  node.confidence_score >= 0.85 ? 'bg-dos-success'
                  : node.confidence_score >= 0.6 ? 'bg-dos-warning'
                  : 'bg-dos-danger'
                }`}
                style={{ width: `${Math.round(node.confidence_score * 100)}%` }}
              />
            </div>
            <span className="text-xs text-dos-muted font-mono">
              {Math.round(node.confidence_score * 100)}%
            </span>
          </div>
        </div>
      )}

      {node.sla_days != null && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">SLA</div>
          <div className="text-xs text-dos-text">{node.sla_days} days</div>
        </div>
      )}
    </div>
  );
}

// ── Connections tab ───────────────────────────────────────────────────────────
function ConnectionsTab({ node, allNodes, openDrawer }) {
  const blockedBy = (node.depends_on || []).map((id) => allNodes.find((n) => n.id === id)).filter(Boolean);
  const blocking  = allNodes.filter((n) => (n.depends_on || []).includes(node.id));

  const NodeLink = ({ n }) => {
    const cfg = STATUS_CONFIG[n.status] || STATUS_CONFIG.pending;
    return (
      <button
        onClick={() => openDrawer(n.id)}
        className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs transition-all hover:brightness-125 ${cfg.bg} ${cfg.border}`}
      >
        <div className={`font-semibold ${cfg.color} mb-0.5`}>{n.title}</div>
        <div className="text-dos-muted text-[10px]">{cfg.label}</div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {blockedBy.length > 0 && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">
            Depends On ({blockedBy.length})
          </div>
          <div className="space-y-1.5">
            {blockedBy.map((n) => <NodeLink key={n.id} n={n} />)}
          </div>
        </div>
      )}

      {blocking.length > 0 && (
        <div>
          <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">
            Blocking ({blocking.length})
          </div>
          <div className="space-y-1.5">
            {blocking.map((n) => <NodeLink key={n.id} n={n} />)}
          </div>
        </div>
      )}

      {blockedBy.length === 0 && blocking.length === 0 && (
        <p className="text-xs text-dos-muted italic">No dependency connections for this node.</p>
      )}
    </div>
  );
}

// ── Delete confirmation modal ─────────────────────────────────────────────────
function DeleteConfirmModal({ nodeTitle, onConfirm, onCancel, deleting }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-dos-surface border border-dos-danger/40 rounded-xl p-6 w-80 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-dos-danger/15 flex items-center justify-center shrink-0">
            <Trash2 size={16} className="text-dos-danger" />
          </div>
          <div>
            <div className="text-sm font-bold text-dos-text">Delete node?</div>
            <div className="text-[11px] text-dos-muted mt-0.5">This cannot be undone.</div>
          </div>
        </div>
        <div className="bg-dos-surface2 rounded-lg px-3 py-2 text-xs text-dos-text border border-dos-border truncate">
          {nodeTitle}
        </div>
        <div className="flex gap-2">
          <button
            onClick={onConfirm}
            disabled={deleting}
            className="flex-1 px-3 py-2 rounded-lg bg-dos-danger text-white text-xs font-medium hover:bg-dos-danger/80 disabled:opacity-50 transition-all"
          >
            {deleting ? 'Deleting…' : 'Yes, delete'}
          </button>
          <button
            onClick={onCancel}
            disabled={deleting}
            className="flex-1 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-text text-xs font-medium hover:border-dos-muted transition-all"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main drawer ───────────────────────────────────────────────────────────────
export default function NodeDrawer() {
  const { drawerNodeId, currentUserId, openDrawer, closeDrawer, resolveOwner, setOwnerOverride } = useApp();
  const { persona } = useWorkspacePersona();
  const canApprove = persona === PERSONA.DEPT_HEAD || persona === PERSONA.SUPER_ADMIN;
  /** Dept heads monitor the graph; they approve via Approvals / map panel, not by editing nodes here. */
  const hodViewOnly = persona === PERSONA.DEPT_HEAD;
  const { data } = useDummyData();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [nudgeSent, setNudgeSent] = useState(false);
  const [nudging, setNudging] = useState(false);
  const [nudgeCount, setNudgeCount] = useState(0);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const statusMenuRef = useRef(null);

  const node = drawerNodeId ? (data?.nodes || []).find((n) => n.id === drawerNodeId) : null;
  const allNodes = data?.nodes || [];
  const members = data?.team_members || [];
  const drawerNodeType = node?.type || node?.node_type || node?.nodeType;
  const nudgeOwnerId = node?.owner_id || node?.ownerId;
  const showNudgeBell =
    !!nudgeOwnerId &&
    (drawerNodeType === 'external' || drawerNodeType === 'approval_gate' || node?.item_type === 'dependency');

  useEffect(() => { setActiveTab('overview'); setShowDeleteConfirm(false); setNudgeSent(false); setNudgeCount(0); setStatusMenuOpen(false); }, [drawerNodeId]);

  // Close status menu on outside click
  useEffect(() => {
    function onClickOutside(e) {
      if (statusMenuRef.current && !statusMenuRef.current.contains(e.target)) setStatusMenuOpen(false);
    }
    if (statusMenuOpen) document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [statusMenuOpen]);

  async function handleNudge() {
    if (!nudgeOwnerId || nudging || nudgeSent) return;
    setNudging(true);
    try {
      await fetchAuthJSON(`${API}/nodes/${node.id}/nudge`, {
        method: 'POST',
        body: JSON.stringify({ from_user_id: currentUserId }),
      });
      setNudgeSent(true);
      setNudgeCount((c) => c + 1);
      setTimeout(() => setNudgeSent(false), 3000);
    } finally {
      setNudging(false);
    }
  }

  function handleEscalate() {
    localStorage.setItem('dos:escalation_node', JSON.stringify(node.id));
    closeDrawer();
    navigate('/workflow/escalations');
  }

  async function handleStatusChange(newStatus) {
    if (!node || updatingStatus || newStatus === node.status) return;
    // Employees marking done → requires dept-head approval first
    const effectiveStatus = (!canApprove && newStatus === 'resolved') ? 'pending_approval' : newStatus;
    setStatusMenuOpen(false);
    setUpdatingStatus(true);
    try {
      await fetchAuthJSON(`${API}/nodes/${node.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: effectiveStatus }),
      });
      await queryClient.refetchQueries({ queryKey: ['bootstrap'] });
      closeDrawer();
      navigate('/execution/map');
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleDelete() {
    if (!node) return;
    setDeleting(true);
    try {
      await fetchAuthJSON(`${API}/nodes/${node.id}`, { method: 'DELETE' });
      await queryClient.refetchQueries({ queryKey: ['bootstrap'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      closeDrawer();
      navigate('/execution/map');
    } catch {
      setDeleting(false);
      setShowDeleteConfirm(false);
    } finally {
      setDeleting(false);
    }
  }

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape') closeDrawer(); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeDrawer]);

  if (!drawerNodeId) return null;

  const owner = resolveOwner(node, members);

  const blockedByCount = node ? (node.depends_on || []).length : 0;
  const blockingCount  = node ? allNodes.filter((n) => (n.depends_on || []).includes(node.id)).length : 0;
  const connectionCount = blockedByCount + blockingCount;

  const TABS = [
    { id: 'overview',     label: 'Overview' },
    { id: 'history',      label: 'History' },
    { id: 'connections',  label: `Connections${connectionCount ? ` (${connectionCount})` : ''}` },
  ];

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={closeDrawer} />

      <aside className="fixed right-0 top-0 bottom-0 z-50 w-[400px] bg-dos-surface border-l border-dos-border flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between px-5 py-4 border-b border-dos-border shrink-0">
          <div className="flex-1 min-w-0 pr-3">
            {node ? (
              <>
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <StatusBadge status={node.status} />
                  <TypeChip type={drawerNodeType || node.type} />
                </div>
                <h2 className="text-sm font-bold leading-snug text-dos-text">{node.title}</h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] text-dos-muted font-mono">{node.id}</span>
                </div>
              </>
            ) : (
              <div className="text-sm text-dos-muted">Node not found</div>
            )}
          </div>
          <button
            onClick={closeDrawer}
            className="w-7 h-7 rounded-md flex items-center justify-center text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        {/* Tabs */}
        {node && (
          <div className="flex border-b border-dos-border px-5 shrink-0">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2.5 text-xs font-medium border-b-2 -mb-px transition-all ${
                  activeTab === tab.id
                    ? 'border-dos-accent text-dos-accent'
                    : 'border-transparent text-dos-muted hover:text-dos-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {/* Tab body */}
        {node && (
          <div className="flex-1 overflow-y-auto px-5 py-4">
            {activeTab === 'overview' && (
              <OverviewTab
                node={node}
                owner={owner}
                members={members}
                onOwnerSave={(m) => setOwnerOverride(node.id, m)}
                readOnly={hodViewOnly}
              />
            )}
            {activeTab === 'history' && <HistoryTab node={node} />}
            {activeTab === 'connections' && (
              <ConnectionsTab node={node} allNodes={allNodes} openDrawer={openDrawer} />
            )}
          </div>
        )}

        {/* Footer */}
        {node && (
          <div className="px-5 py-4 border-t border-dos-border shrink-0 space-y-2">
            {/* Status selector — read-only for dept heads (use Approvals / map panel to act) */}
            <div className="relative" ref={statusMenuRef}>
              {hodViewOnly ? (
                <div className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-xs font-medium text-dos-text">
                  {(() => {
                    const cfg = STATUS_CONFIG[node.status] || STATUS_CONFIG.pending;
                    const Icon = cfg.icon;
                    return <><Icon size={11} className={cfg.color} /><span>{cfg.label}</span></>;
                  })()}
                  <span className="ml-auto text-[10px] text-dos-muted">View only</span>
                </div>
              ) : (
                <>
                  <button
                    onClick={() => setStatusMenuOpen((v) => !v)}
                    disabled={updatingStatus}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-xs font-medium text-dos-text hover:border-dos-muted transition-all disabled:opacity-50"
                  >
                    <span className="flex items-center gap-1.5">
                      {(() => {
                        const cfg = STATUS_CONFIG[node.status] || STATUS_CONFIG.pending;
                        const Icon = cfg.icon;
                        return <><Icon size={11} className={cfg.color} /><span>{updatingStatus ? 'Updating…' : cfg.label}</span></>;
                      })()}
                    </span>
                    <ChevronDown size={12} className="text-dos-muted" />
                  </button>
                  {statusMenuOpen && (
                    <div className="absolute bottom-full mb-1 left-0 right-0 bg-dos-surface border border-dos-border rounded-lg shadow-xl overflow-hidden z-10">
                      {Object.entries(STATUS_CONFIG).filter(([key]) => {
                        if (key === 'pending_approval' && !canApprove) return false;
                        return true;
                      }).map(([key, cfg]) => {
                        const Icon = cfg.icon;
                        const displayLabel = (!canApprove && key === 'resolved') ? 'Done (requests approval)' : cfg.label;
                        return (
                          <button
                            key={key}
                            onClick={() => handleStatusChange(key)}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-dos-surface2 transition-colors ${key === node.status ? 'opacity-50 pointer-events-none' : ''}`}
                          >
                            <Icon size={11} className={cfg.color} />
                            <span className={cfg.color}>{displayLabel}</span>
                            {key === node.status && <span className="ml-auto text-[10px] text-dos-muted">current</span>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Action buttons */}
            <div className="flex gap-2">
              <Link
                to="/execution/map"
                onClick={closeDrawer}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/80 transition-all"
              >
                <ExternalLink size={12} />
                View in Map
              </Link>
              <Link
                to="/intelligence/assistant"
                onClick={closeDrawer}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-text text-xs font-medium hover:border-dos-muted transition-all"
              >
                Ask AI
              </Link>
              {showNudgeBell && (
                nudgeCount >= 2 ? (
                  <button
                    onClick={handleEscalate}
                    title="Nudged twice — escalate this node"
                    className="w-8 h-8 flex items-center justify-center rounded-lg border transition-all shrink-0 bg-dos-danger/10 border-dos-danger/40 text-dos-danger hover:bg-dos-danger/20 animate-pulse"
                  >
                    <Mail size={13} />
                  </button>
                ) : (
                  <button
                    onClick={handleNudge}
                    disabled={nudging || nudgeSent}
                    title={nudgeSent ? `Nudge sent! (${nudgeCount}/2 — nudge again to escalate)` : `Nudge owner about "${node.title}"`}
                    className={`w-8 h-8 flex items-center justify-center rounded-lg border transition-all shrink-0 ${
                      nudgeSent
                        ? 'bg-dos-success/15 border-dos-success/40 text-dos-success'
                        : 'bg-dos-surface2 border-dos-border text-dos-muted hover:text-dos-warning hover:border-dos-warning/40'
                    } disabled:opacity-60`}
                  >
                    <Bell size={13} className={nudgeSent ? 'animate-bounce' : ''} />
                  </button>
                )
              )}
              {!hodViewOnly && (
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  title="Delete this node"
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-danger hover:border-dos-danger/40 transition-all shrink-0"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>
        )}
      </aside>

      {showDeleteConfirm && node && (
        <DeleteConfirmModal
          nodeTitle={node.title}
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
          deleting={deleting}
        />
      )}
    </>
  );
}
