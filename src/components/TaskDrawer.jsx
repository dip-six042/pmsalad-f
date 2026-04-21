// ============================================================================
// TaskDrawer — Expanded task detail panel
// Tabs: Overview | History | Connections
// Inline owner editing, duplicate detection, wiki content, source meeting
// ============================================================================
import React, { useEffect, useRef, useState } from 'react';
import {
  X, ExternalLink, AlertTriangle, CheckCircle, Clock, Circle,
  User, Calendar, GitBranch, FileText, Trash2, Bell,
  AlertCircle, Mail, ChevronDown, MessageSquare, Link2, Plus, Pencil,
} from 'lucide-react';
import CreateTicketModal from './CreateTicketModal';
import { useApp } from '../context/AppContext';
import { useWorkspaceData, API, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { WORKSPACE_ROLE, ORG_FULL_ACCESS_ROLES } from '../lib/workspaceRole';
import { useTerminology } from '../hooks/useTerminology';
import UserAvatar from './UserAvatar';
import LinkedKeyResultsBlock from './LinkedKeyResultsBlock';
import WikiDraftModal, { hasWikiContent } from './WikiDraftModal';
import DestructiveConfirmDialog from './DestructiveConfirmDialog';
import NodeSuggestionsPanel from './NodeSuggestionsPanel';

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
function OwnerRow({ owner, members, onSave, readOnly, canClaim, canEditAssignment, currentUserId, onClaim }) {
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
                <span className="text-sm text-dos-warning font-medium">Unassigned</span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {/* Claim button: unassigned + workspace member + not read-only */}
              {!owner && canClaim && !readOnly && (
                <button
                  onClick={() => onClaim?.()}
                  className="text-[10px] px-2.5 py-1 rounded-md bg-dos-accent/10 text-dos-accent border border-dos-accent/30 hover:bg-dos-accent/20 font-semibold transition-all"
                >
                  Claim
                </button>
              )}
              {/* Assign/edit: only for workspace owners */}
              {!readOnly && canEditAssignment && (
                <button
                  onClick={() => { setSelected(owner?.id || ''); setEditing(true); }}
                  className="text-[10px] text-dos-muted hover:text-dos-accent underline underline-offset-2 transition-colors"
                >
                  {owner ? 'edit' : 'assign'}
                </button>
              )}
            </div>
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
    { status: 'blocked',     text: 'Feature store write path blocked on Redis provisioning (task_002)',       channel: '#fraud-detection',  date: 'Mar 17', person: 'Ada Okonkwo',   confidence: 92 },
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

// ── Comments tab ──────────────────────────────────────────────────────────────
function CommentsTab({ node, members, currentUserId }) {
  const [comments, setComments] = useState(() => (node.comments || []));
  const [draft, setDraft] = useState('');
  const me = members.find((m) => m.id === currentUserId);

  function submit(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    const c = {
      id: `c_${Date.now()}`,
      author_id: currentUserId,
      body: draft.trim(),
      created_at: new Date().toISOString(),
    };
    setComments((prev) => [...prev, c]);
    setDraft('');
  }

  return (
    <div className="space-y-4">
      {comments.length === 0 && (
        <p className="text-xs text-dos-muted italic">No comments yet. Be the first to add one.</p>
      )}
      <div className="space-y-3">
        {comments.map((c) => {
          const author = members.find((m) => m.id === c.author_id);
          return (
            <div key={c.id} className="flex gap-2.5">
              <UserAvatar userId={author?.id} name={author?.name} size={24} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 mb-0.5">
                  <span className="text-xs font-semibold text-dos-text">{author?.name || 'Unknown'}</span>
                  <span className="text-[10px] text-dos-muted">
                    {new Date(c.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                  </span>
                </div>
                <p className="text-xs text-dos-text/90 leading-relaxed">{c.body}</p>
              </div>
            </div>
          );
        })}
      </div>
      <form onSubmit={submit} className="flex gap-2 pt-1 border-t border-dos-border">
        <UserAvatar userId={me?.id} name={me?.name} size={24} />
        <div className="flex-1 space-y-1.5">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Add a comment…"
            rows={2}
            className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-dos-text placeholder-dos-muted focus:outline-none focus:border-dos-accent/50 resize-none transition-colors"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!draft.trim()}
              className="text-xs px-3 py-1.5 rounded-lg bg-dos-accent text-white hover:bg-dos-accent/80 disabled:opacity-40 transition-all"
            >
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

// ── Subtasks section (inside Overview tab) ────────────────────────────────────
function SubtasksSection({ node, allNodes }) {
  const subtasks = allNodes.filter((n) => n.parent_node_id === node.id);

  return (
    <div>
      <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">
        Subtasks {subtasks.length > 0 ? `(${subtasks.length})` : ''}
      </div>

      {subtasks.length > 0 ? (
        <div className="space-y-1">
          {subtasks.map((st) => (
            <div key={st.id} className="flex items-center gap-2 text-xs text-dos-text px-2 py-1.5 bg-dos-surface2 rounded-lg border border-dos-border">
              {st.status === 'resolved' ? (
                <CheckCircle size={11} className="text-dos-success shrink-0" />
              ) : (
                <Circle size={11} className="text-dos-muted shrink-0" />
              )}
              <span className={st.status === 'resolved' ? 'line-through text-dos-muted' : ''}>{st.title}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-[11px] text-dos-muted italic">No subtasks — add them in the workspace ticket view.</div>
      )}
    </div>
  );
}

// ── Overview tab ──────────────────────────────────────────────────────────────
function OverviewTab({
  node, owner, members, onOwnerSave, readOnly, allNodes, currentUserId, onOpenWiki, projects,
  okrPlans, patchNodeKR, syncKRLinkKR, patchDescription, allowDescriptionEdit = true,
  canEditOwnerAssignment = false,
  isWorkspaceMember = false,
  onClaimTask,
}) {
  const { T } = useTerminology();
  const [descDraft, setDescDraft] = useState(node.description || '');
  const [descSaving, setDescSaving] = useState(false);
  const [descErr, setDescErr] = useState('');
  useEffect(() => {
    setDescDraft(node.description || '');
    setDescErr('');
  }, [node.id, node.description]);

  async function saveDescription() {
    if (!patchDescription || !allowDescriptionEdit) return;
    setDescSaving(true);
    setDescErr('');
    try {
      await patchDescription(descDraft);
    } catch (e) {
      setDescErr(e?.message || 'Save failed');
    } finally {
      setDescSaving(false);
    }
  }
  // Reporter = project owner (the person who owns the project this task belongs to)
  const nodeProject = projects?.find((p) => p.id === node.project_id);
  const reporter = members.find((m) => m.id === (nodeProject?.owner_id || node.reporter_id || node.created_by));

  return (
    <div className="space-y-4">
      {/* Core fields */}
      <div className="bg-dos-surface2/60 rounded-xl divide-y divide-dos-border">
        <OwnerRow
          owner={owner}
          members={members}
          onSave={onOwnerSave}
          readOnly={readOnly}
          canClaim={isWorkspaceMember && !owner}
          canEditAssignment={canEditOwnerAssignment}
          currentUserId={currentUserId}
          onClaim={onClaimTask}
        />

        {/* Reporter row — project owner */}
        <div className="flex items-start gap-3 py-2.5">
          <User size={14} className="text-dos-muted mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-0.5">Reporter</div>
            <div className="text-sm text-dos-text">
              {reporter ? reporter.name : <span className="text-dos-muted italic">Unknown</span>}
            </div>
            {nodeProject && (
              <div className="text-[10px] text-dos-muted mt-0.5 truncate">{nodeProject.name}</div>
            )}
          </div>
        </div>

        {node.due_date && (
          <div className="flex items-start gap-3 py-2.5">
            <Calendar size={14} className="text-dos-muted mt-0.5 shrink-0" />
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-0.5">Due</div>
              <div className="text-sm text-dos-text">{node.due_date?.slice(0, 10)}</div>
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

        {node.project_id && nodeProject && (
          <div className="flex items-start gap-3 py-2.5">
            <GitBranch size={14} className="text-dos-muted mt-0.5 shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-0.5">Project</div>
              <div className="text-sm text-dos-text truncate" title={nodeProject.name}>
                {nodeProject.name.length > 28 ? nodeProject.name.slice(0, 28) + '…' : nodeProject.name}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Wiki draft — compact inline indicator; full content opens via modal */}
      {hasWikiContent(node.wiki_content) && (
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border cursor-pointer hover:border-dos-accent/40 transition-colors group"
          onClick={onOpenWiki}
        >
          <FileText size={12} className="text-dos-accent shrink-0" />
          <span className="text-xs text-dos-text flex-1">Wiki draft available</span>
          <span className="text-[10px] text-dos-muted group-hover:text-dos-accent transition-colors">View →</span>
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

      {/* Subtasks are managed in the workspace ticket view — not duplicated here */}

      <LinkedKeyResultsBlock
        nodeId={node.id}
        node={node}
        okrPlans={okrPlans}
        members={members}
        currentUserId={currentUserId}
        readOnly={readOnly}
        patchNode={patchNodeKR}
        syncKRLink={syncKRLinkKR}
      />

      {/* AI Suggestions — duplicate merges, status/priority/description updates */}
      <NodeSuggestionsPanel
        nodeId={node.id}
        currentUserId={currentUserId}
        canAct={!readOnly && (node.owner_id === currentUserId || node.requester_id === currentUserId)}
      />
    </div>
  );
}

// ── History tab ───────────────────────────────────────────────────────────────
function HistoryTab({ node }) {
  const { T } = useTerminology();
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
        <div className="text-xs text-dos-muted italic">No source meeting recorded — this {T} predates transcript tracking.</div>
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
  const { T } = useTerminology();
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
        <p className="text-xs text-dos-muted italic">No dependency connections for this {T}.</p>
      )}
    </div>
  );
}

// ── Main drawer ───────────────────────────────────────────────────────────────
export default function TaskDrawer() {
  const { drawerTaskId, currentUserId, openDrawer, closeDrawer, resolveOwner, setOwnerOverride } = useApp();
  const { workspaceRole } = useWorkspacePersona();
  const { T, TC } = useTerminology();
  const canApprove = workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT || ORG_FULL_ACCESS_ROLES.includes(workspaceRole);
  const isWorkspaceOwner = workspaceRole === WORKSPACE_ROLE.OWNER;
  /** Dept heads monitor the graph; they approve via Approvals / map panel, not by editing nodes here. */
  const hodViewOnly = workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT;
  const { data } = useWorkspaceData();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [nudgeSent, setNudgeSent] = useState(false);
  const [nudging, setNudging] = useState(false);
  const [nudgeCount, setNudgeCount] = useState(0);
  const [escalationRequired, setEscalationRequired] = useState(false);
  const [escalationPrefill, setEscalationPrefill] = useState(null);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [optimisticStatusByTask, setOptimisticStatusByTask] = useState({});
  const [statusUpdateError, setStatusUpdateError] = useState('');
  const [showWikiModal, setShowWikiModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showClaimConfirm, setShowClaimConfirm] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState('');
  const statusMenuRef = useRef(null);

  const rawNode = drawerTaskId ? (data?.tasks || []).find((n) => n.id === drawerTaskId) : null;
  const node = rawNode
    ? {
        ...rawNode,
        status: optimisticStatusByTask[rawNode.id] ?? rawNode.status,
      }
    : null;
  const allNodes = data?.tasks || [];
  const members = data?.team_members || [];
  const meetings = data?.meetings || [];
  const projects = data?.projects || [];
  const okrPlans = data?.okr_plans || [];

  // Is this user a workspace member of the node's project?
  const nodeProject = node ? projects.find((p) => p.id === node.project_id) : null;
  const isWorkspaceMember = !!(
    nodeProject && (
      nodeProject.owner_id === currentUserId ||
      (nodeProject.workspace_contributor_ids || []).includes(currentUserId) ||
      (nodeProject.stakeholders || []).some((s) => s.member_id === currentUserId)
    )
  );

  async function patchNodeOwner(member) {
    if (!node?.id) return;
    setOwnerOverride(node.id, member); // optimistic local update
    await fetchAuthJSON(`${API}/tasks/${node.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ owner_id: member?.id || null, user_id: currentUserId }),
    });
    await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  async function handleClaimTask() {
    if (!node?.id || !currentUserId) return;
    setClaiming(true);
    setClaimError('');
    try {
      const res = await fetchAuthJSON(`${API}/tasks/${node.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ owner_id: currentUserId, user_id: currentUserId }),
      });
      if (res?.error) {
        setClaimError(res.message || 'This task has already been claimed by another contributor.');
      } else {
        setOwnerOverride(node.id, members.find((m) => m.id === currentUserId) || { id: currentUserId });
        await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
        setShowClaimConfirm(false);
      }
    } catch (err) {
      setClaimError(err?.message || 'This task has already been claimed by another contributor.');
    } finally {
      setClaiming(false);
    }
  }

  async function patchNodeKR(fields) {
    if (!node?.id) return;
    await fetchAuthJSON(`${API}/tasks/${node.id}`, {
      method: 'PATCH',
      body: JSON.stringify(fields),
    });
    await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    await queryClient.invalidateQueries({ queryKey: ['okr-plans-project'] });
  }

  async function patchNodeDescription(description) {
    if (!node?.id) return;
    await fetchAuthJSON(`${API}/tasks/${node.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ description }),
    });
    await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  async function syncKRLinkKR(planId, objId, krId, add) {
    if (!node?.id) return;
    const plan = okrPlans.find((p) => p.id === planId);
    if (!plan) return;
    const updatedObjs = plan.objectives.map((o) =>
      o.id !== objId ? o : {
        ...o,
        key_results: o.key_results.map((kr) =>
          kr.id !== krId ? kr : {
            ...kr,
            linked_node_ids: add
              ? [...new Set([...(kr.linked_node_ids || []), node.id])]
              : (kr.linked_node_ids || []).filter((id) => id !== node.id),
          }
        ),
      }
    );
    await fetchAuthJSON(`${API}/okr-planning/${planId}`, {
      method: 'PUT',
      body: JSON.stringify({ objectives: updatedObjs }),
    });
    await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    await queryClient.invalidateQueries({ queryKey: ['okr-plans-project'] });
  }

  const drawerNodeType = node?.type || node?.node_type || node?.nodeType;
  const nudgeOwnerId = node?.owner_id || node?.ownerId;
  // Nudge/escalation only applies to dependencies and approval gates — not personal tasks
  const resolvedCanonical = node?.canonical_type
    || (node?.type === 'external' ? 'dependency' : node?.type === 'approval_gate' ? 'approval_gate' : 'task');
  const isNudgeable = resolvedCanonical === 'dependency' || resolvedCanonical === 'approval_gate';
  const myBlockingContextTask = isNudgeable
    ? allNodes.find((n) => n.owner_id === currentUserId && (n.depends_on || []).includes(node?.id))
    : null;
  const isDirectlyTiedForNudge = isNudgeable && (
    !!myBlockingContextTask ||
    (resolvedCanonical === 'approval_gate' && node?.requester_id === currentUserId)
  );
  const showNudgeBell = !!nudgeOwnerId && nudgeOwnerId !== currentUserId && isDirectlyTiedForNudge;

  useEffect(() => {
    setActiveTab('overview');
    setShowDeleteConfirm(false);
    setNudgeSent(false);
    setNudgeCount(0);
    setEscalationRequired(false);
    setEscalationPrefill(null);
    setStatusMenuOpen(false);
  }, [drawerTaskId]);

  // Load nudge count from backend when node opens
  useEffect(() => {
    if (!drawerTaskId || !currentUserId) return;
    fetchAuthJSON(`${API}/tasks/${drawerTaskId}/nudge-status?user_id=${currentUserId}`)
      .then((d) => {
        setNudgeCount(d.nudge_count || 0);
        setEscalationRequired(!!d.escalation_required);
      })
      .catch(() => {});
  }, [drawerTaskId, currentUserId]);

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
      const result = await fetchAuthJSON(`${API}/tasks/${node.id}/nudge`, {
        method: 'POST',
        body: JSON.stringify({
          from_user_id: currentUserId,
          context_task_id: myBlockingContextTask?.id || null,
          test_mode: true,
        }),
      });
      if (result.escalation_required) {
        setEscalationRequired(true);
        setEscalationPrefill(result.escalation_prefill || null);
      } else {
        setNudgeSent(true);
        setNudgeCount(result.nudge_count || nudgeCount + 1);
        if (result.escalation_available) setEscalationRequired(false);
        setTimeout(() => setNudgeSent(false), 3000);
      }
    } catch {
      // ignore
    } finally {
      setNudging(false);
    }
  }

  function handleEscalate() {
    const prefill = escalationPrefill
      ? { ...escalationPrefill, task_id: escalationPrefill.task_id || escalationPrefill.node_id }
      : { task_id: node.id };
    const targetId = prefill.task_id || prefill.node_id || node.id;
    try {
      localStorage.setItem('dos:escalation_task', JSON.stringify(targetId));
    } catch {
      /* ignore */
    }
    closeDrawer();
    navigate('/workflow/escalations', { state: { prefill: { task_id: targetId } } });
  }

  async function handleStatusChange(newStatus) {
    if (!node || updatingStatus || newStatus === node.status) return;
    if (!(node.owner_id === currentUserId || isWorkspaceOwner)) return;
    const previousStatus = rawNode?.status ?? node.status;
    // Employees marking done → requires dept-head approval first
    const effectiveStatus = (!canApprove && newStatus === 'resolved') ? 'pending_approval' : newStatus;
    setStatusMenuOpen(false);
    setStatusUpdateError('');
    setOptimisticStatusByTask((prev) => ({ ...prev, [node.id]: effectiveStatus }));
    setUpdatingStatus(true);
    try {
      await fetchAuthJSON(`${API}/tasks/${node.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: effectiveStatus, user_id: currentUserId }),
      });
      queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] })
        .finally(() => {
          setOptimisticStatusByTask((prev) => {
            const next = { ...prev };
            delete next[node.id];
            return next;
          });
        });
      closeDrawer();
      navigate('/execution/map');
    } catch {
      setOptimisticStatusByTask((prev) => ({ ...prev, [node.id]: previousStatus }));
      setStatusUpdateError('Could not update status. Reverted.');
      window.setTimeout(() => setStatusUpdateError(''), 2500);
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleDelete() {
    if (!node) return;
    setDeleting(true);
    try {
      await fetchAuthJSON(`${API}/tasks/${node.id}`, { method: 'DELETE' });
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

  if (!drawerTaskId) return null;

  const owner = resolveOwner(node, members);
  const canMoveTaskStatus = !!(node && (node.owner_id === currentUserId || isWorkspaceOwner));
  const canEditOwnerAssignment = isWorkspaceOwner;

  const blockedByCount = node ? (node.depends_on || []).length : 0;
  const blockingCount  = node ? allNodes.filter((n) => (n.depends_on || []).includes(node.id)).length : 0;
  const connectionCount = blockedByCount + blockingCount;

  const TABS = [
    { id: 'overview',    label: 'Overview' },
    { id: 'connections', label: `Connections${connectionCount ? ` (${connectionCount})` : ''}` },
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
              <div className="text-sm text-dos-muted">{TC} not found</div>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {/* Edit button — only for assignee or workspace owner */}
            {node && (node.owner_id === currentUserId || isWorkspaceOwner) && (
              <button
                onClick={() => setShowEditModal(true)}
                title="Edit task"
                className="w-7 h-7 rounded-md flex items-center justify-center text-dos-muted hover:text-dos-accent hover:bg-dos-surface2 transition-all"
              >
                <Pencil size={13} />
              </button>
            )}
            <button
              onClick={closeDrawer}
              className="w-7 h-7 rounded-md flex items-center justify-center text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all"
            >
              <X size={15} />
            </button>
          </div>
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
                onOwnerSave={patchNodeOwner}
                readOnly={hodViewOnly || !canEditOwnerAssignment}
                canEditOwnerAssignment={canEditOwnerAssignment}
                allNodes={allNodes}
                currentUserId={currentUserId}
                onOpenWiki={() => setShowWikiModal(true)}
                projects={projects}
                okrPlans={okrPlans}
                patchNodeKR={patchNodeKR}
                syncKRLinkKR={syncKRLinkKR}
                patchDescription={patchNodeDescription}
                allowDescriptionEdit
                isWorkspaceMember={isWorkspaceMember}
                onClaimTask={() => setShowClaimConfirm(true)}
              />
            )}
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
              {(hodViewOnly || !canMoveTaskStatus) ? (
                <div className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-xs font-medium text-dos-text">
                  {(() => {
                    const cfg = STATUS_CONFIG[node.status] || STATUS_CONFIG.pending;
                    const Icon = cfg.icon;
                    return <><Icon size={11} className={cfg.color} /><span>{cfg.label}</span></>;
                  })()}
                  <span className="ml-auto text-[10px] text-dos-muted">
                    {hodViewOnly ? 'View only' : 'Assignee/workspace owner only'}
                  </span>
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
                    <span className="flex items-center gap-1.5">
                      {updatingStatus && <span className="text-[10px] text-dos-muted">Syncing…</span>}
                      <ChevronDown size={12} className="text-dos-muted" />
                    </span>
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
            {statusUpdateError && (
              <div className="text-[10px] text-dos-danger px-1">{statusUpdateError}</div>
            )}

            {/* Action buttons */}
            <div className="flex gap-2">
              <Link
                to="/intelligence/assistant"
                state={{ prefill: `Tell me about this task: "${node.title}". What should I focus on?` }}
                onClick={closeDrawer}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/80 transition-all"
              >
                Ask AI
              </Link>
              <button
                onClick={() => setShowWikiModal(true)}
                title="Generate wiki draft for this task"
                className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-accent hover:border-dos-accent/40 text-xs font-medium transition-all shrink-0"
              >
                <FileText size={12} />
                Wiki
              </button>
              {showNudgeBell && (
                escalationRequired ? (
                  <button
                    onClick={handleEscalate}
                    title={`Nudged twice — escalate this ${T}`}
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
                    title={`Delete this ${T}`}
                  className="w-8 h-8 flex items-center justify-center rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-danger hover:border-dos-danger/40 transition-all shrink-0"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>
        )}
      </aside>

      <DestructiveConfirmDialog
        open={showDeleteConfirm && !!node}
        title={`Delete ${T}?`}
        description="This cannot be undone."
        highlight={node?.title}
        confirmLabel={deleting ? 'Deleting…' : 'Delete'}
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => !deleting && setShowDeleteConfirm(false)}
      />
      {showWikiModal && node && (
        <WikiDraftModal
          node={node}
          meetings={meetings}
          onClose={() => setShowWikiModal(false)}
          onSaved={() => {}}
        />
      )}

      {/* Edit task modal */}
      {showEditModal && node && (
        <CreateTicketModal
          editMode
          taskId={node.id}
          initialValues={node}
          members={members}
          workspaceMembers={members}
          currentUserId={currentUserId}
          onClose={() => setShowEditModal(false)}
          onSaved={async () => {
            setShowEditModal(false);
            await queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
          }}
        />
      )}

      {/* Claim task confirmation */}
      {showClaimConfirm && node && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => { if (!claiming) setShowClaimConfirm(false); }} />
          <div className="relative w-full max-w-sm bg-dos-surface border border-dos-border rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-dos-border">
              <h3 className="text-sm font-semibold text-dos-text">Claim this task?</h3>
              <p className="text-[11px] text-dos-muted mt-0.5 truncate">{node.title}</p>
            </div>
            <div className="px-5 py-4 text-xs text-dos-muted leading-relaxed">
              Claiming will assign this task to you and give you editing permissions.
            </div>
            {claimError && (
              <div className="mx-5 mb-3 text-[11px] text-dos-danger bg-dos-danger/10 border border-dos-danger/25 rounded-lg px-2.5 py-1.5">
                {claimError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-dos-border">
              <button
                onClick={() => { setShowClaimConfirm(false); setClaimError(''); }}
                disabled={claiming}
                className="px-3 py-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleClaimTask}
                disabled={claiming}
                className="px-4 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors disabled:opacity-50"
              >
                {claiming ? 'Claiming…' : 'Claim Task'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
