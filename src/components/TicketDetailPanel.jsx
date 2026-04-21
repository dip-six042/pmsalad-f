// ============================================================================
// TicketDetailPanel — Full ticket detail slide-in panel
// Opens when a Kanban card is clicked. Editable fields, subtasks, deps, activity.
// ============================================================================
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  X, User, Calendar, Tag, Zap, GitBranch, Link2, CheckSquare, Square,
  AlertTriangle, ChevronDown, Plus, Edit2, Check, ExternalLink, Flag,
  Clock, CheckCircle, Circle, FileText, MessageSquare, Layers, Target, Paperclip,
  Upload, Trash2, ImageIcon, ZoomIn, ZoomOut, Send, Sparkles, Info, CornerDownLeft, Reply,
  Building2, DollarSign, Phone, Mail, AtSign,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { BOOTSTRAP_QUERY_KEY, useWorkspaceData } from '../data/useWorkspaceData';
import { NOTIFY_COLS, COMPLETION_REVIEW_COLS, DONE_COLS, BlockedSuggestionModal, NotifyTransitionModal, CompletionReviewModal } from './StatusModals';
import { useTerminology } from '../hooks/useTerminology';
import UserAvatar from './UserAvatar';
import LinkedKeyResultsBlock from './LinkedKeyResultsBlock';
import WikiDraftModal, { hasWikiContent } from './WikiDraftModal';
import MentionTextarea from './MentionTextarea';
import { extractMentionUserIds, parseCommentTextToParts, plainTextPreviewForComment } from '../lib/mentions';

// ── Config ────────────────────────────────────────────────────────────────────
const CATEGORY_CONFIG = {
  startup:    { label: 'Startup',    color: '#3B82F6' },
  smb:        { label: 'SMB',        color: '#22C55E' },
  mid_market: { label: 'Mid-market', color: '#F59E0B' },
  enterprise: { label: 'Enterprise', color: '#8B5CF6' },
};

// Comprehensive fallback covering every column ID across all workspace templates.
// Used when no per-workspace column config is available.
const WORKFLOW_COLUMNS_FALLBACK = [
  // Engineering
  { id: 'todo',                  label: 'To Do',            color: '#6B7280' },
  { id: 'in_progress',           label: 'In Progress',      color: '#3B82F6' },
  { id: 'blocked',               label: 'Blocked',          color: '#EF4444' },
  { id: 'code_review',           label: 'Code Review',      color: '#8B5CF6' },
  { id: 'ready_for_qa',          label: 'Ready for QA',     color: '#14B8A6' },
  { id: 'ready_for_deployment',  label: 'Ready for Deploy', color: '#F59E0B' },
  { id: 'done',                  label: 'Done',             color: '#22C55E' },
  // Sales
  { id: 'backlog',               label: 'Backlog',          color: '#6B7280' },
  { id: 'prospecting',           label: 'Prospecting',      color: '#3B82F6' },
  { id: 'qualified',             label: 'Qualified',        color: '#8B5CF6' },
  { id: 'proposal',              label: 'Proposal',         color: '#F59E0B' },
  { id: 'negotiating',           label: 'Negotiating',      color: '#F97316' },
  { id: 'closed_won',            label: 'Closed Won',       color: '#22C55E' },
  { id: 'closed_lost',           label: 'Closed Lost',      color: '#EF4444' },
  // Marketing
  { id: 'ideas',                 label: 'Ideas',            color: '#6B7280' },
  { id: 'planning',              label: 'Planning',         color: '#3B82F6' },
  { id: 'in_production',         label: 'In Production',    color: '#8B5CF6' },
  { id: 'in_review',             label: 'In Review',        color: '#F59E0B' },
  { id: 'scheduled',             label: 'Scheduled',        color: '#14B8A6' },
  { id: 'published',             label: 'Published',        color: '#22C55E' },
  // Operations
  { id: 'submitted',             label: 'Submitted',        color: '#6B7280' },
  { id: 'pending_info',          label: 'Pending Info',     color: '#EF4444' },
  { id: 'pending_sign_off',      label: 'Pending Sign-off', color: '#F59E0B' },
  { id: 'approved',              label: 'Approved',         color: '#22C55E' },
  { id: 'rejected',              label: 'Rejected',         color: '#EF4444' },
  // Product
  { id: 'discovery',             label: 'Discovery',        color: '#6B7280' },
  { id: 'in_design',             label: 'In Design',        color: '#8B5CF6' },
  { id: 'in_development',        label: 'In Development',   color: '#F59E0B' },
  // Data / ML
  { id: 'exploration',           label: 'Exploration',      color: '#3B82F6' },
  { id: 'development',           label: 'Development',      color: '#8B5CF6' },
  { id: 'testing',               label: 'Testing',          color: '#F59E0B' },
  { id: 'peer_review',           label: 'Peer Review',      color: '#14B8A6' },
  { id: 'deployed',              label: 'Deployed',         color: '#22C55E' },
  // General
  { id: 'pending_review',        label: 'Pending Review',   color: '#F59E0B' },
];

const PRIORITY_CONFIG = {
  urgent: { label: 'Urgent', color: 'text-red-500',    bg: 'bg-red-500/10',    icon: '🔴' },
  high:   { label: 'High',   color: 'text-orange-500', bg: 'bg-orange-500/10', icon: '🟠' },
  medium: { label: 'Medium', color: 'text-yellow-500', bg: 'bg-yellow-500/10', icon: '🟡' },
  low:    { label: 'Low',    color: 'text-dos-muted',  bg: 'bg-dos-muted/10',  icon: '⚪' },
};

const TICKET_TYPE_CONFIG = {
  task:    { label: 'Task',    color: '#3B82F6', bg: 'rgba(59,130,246,0.12)' },
  bug:     { label: 'Bug',     color: '#EF4444', bg: 'rgba(239,68,68,0.12)' },
  feature: { label: 'Feature', color: '#8B5CF6', bg: 'rgba(139,92,246,0.12)' },
  story:   { label: 'Story',   color: '#14B8A6', bg: 'rgba(20,184,166,0.12)' },
  epic:    { label: 'Epic',    color: '#F59E0B', bg: 'rgba(245,158,11,0.12)' },
};

const LABEL_COLORS = [
  '#3B82F6', '#8B5CF6', '#14B8A6', '#F59E0B', '#EF4444',
  '#22C55E', '#EC4899', '#6B7280', '#F97316', '#06B6D4',
];

function labelColor(label) {
  let hash = 0;
  for (const ch of label) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffffffff;
  return LABEL_COLORS[Math.abs(hash) % LABEL_COLORS.length];
}


function WorkflowBadge({ wf, columns }) {
  const list = columns?.length ? columns : WORKFLOW_COLUMNS_FALLBACK;
  const cfg = list.find((c) => c.id === wf);
  if (!cfg) return null;
  return (
    <span style={{ background: `${cfg.color}1a`, color: cfg.color, border: `1px solid ${cfg.color}40`, borderRadius: 6, padding: '2px 8px', fontSize: 11, fontWeight: 600 }}>
      {cfg.label}
    </span>
  );
}

// ── Wiki description field — renders structured wiki_content objects nicely ───
// ── Editable text field ───────────────────────────────────────────────────────
function EditableField({ label, value: rawValue, onChange, multiline, placeholder }) {
  const value = rawValue == null ? '' : typeof rawValue === 'object' ? '' : String(rawValue);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || '');

  function save() {
    onChange(draft);
    setEditing(false);
  }
  function cancel() {
    setDraft(value);
    setEditing(false);
  }

  if (editing) {
    if (multiline) {
      return (
        <div className="space-y-2">
          <textarea
            autoFocus
            className="w-full bg-dos-surface2 border border-dos-accent/50 rounded-lg px-3 py-2 text-sm text-dos-text resize-none focus:outline-none focus:ring-1 focus:ring-dos-accent"
            rows={4}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={save}
              className="px-3 py-1 text-xs font-medium rounded-md bg-dos-accent text-white hover:bg-dos-accent/90 transition-colors"
            >
              Save
            </button>
            <button
              type="button"
              onClick={cancel}
              className="px-3 py-1 text-xs font-medium rounded-md bg-dos-surface2 text-dos-muted hover:text-dos-text transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      );
    }
    return (
      <input
        autoFocus
        className="w-full bg-dos-surface2 border border-dos-accent/50 rounded-lg px-3 py-2 text-sm text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); }}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => { setDraft(value || ''); setEditing(true); }}
      className="w-full text-left group"
    >
      {value ? (
        <span className="text-sm text-dos-text whitespace-pre-wrap">{value}</span>
      ) : (
        <span className="text-sm text-dos-muted italic">{placeholder || `Add ${label}…`}</span>
      )}
      <Edit2 size={10} className="inline ml-1.5 opacity-0 group-hover:opacity-40 transition-opacity" />
    </button>
  );
}

// ── Nudge / Escalate button for a blocking dependency ────────────────────────
function NudgeEscalateButton({ blockerNodeId, blockerOwnerId, currentUserId }) {
  // Never show nudge for self-owned blockers or when blocker owner is unknown
  if (!blockerOwnerId || blockerOwnerId === currentUserId) return null;
  const [status, setStatus] = useState(null); // null | 'nudged' | 'escalated' | 'error'
  const [nudgeCount, setNudgeCount] = useState(0);
  const [canEscalate, setCanEscalate] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!blockerNodeId || !currentUserId) return;
    fetchAuthJSON(`${API}/tasks/${blockerNodeId}/nudge-status?user_id=${currentUserId}`)
      .then((r) => {
        setNudgeCount(r.nudge_count || 0);
        setCanEscalate(r.escalation_required || false);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [blockerNodeId, currentUserId]);

  if (!loaded) return null;

  if (status === 'nudged') return <span className="text-[10px] text-dos-success ml-2">Nudge sent ✓</span>;
  if (status === 'escalated') return <span className="text-[10px] text-dos-warning ml-2">Escalated ✓</span>;
  if (status === 'error') return <span className="text-[10px] text-dos-danger ml-2">Failed</span>;

  async function sendNudge() {
    try {
      const r = await fetchAuthJSON(`${API}/tasks/${blockerNodeId}/nudge`, {
        method: 'POST',
        body: JSON.stringify({ from_user_id: currentUserId }),
      });
      if (r.escalation_required) { setCanEscalate(true); setNudgeCount(r.nudge_count); }
      else setStatus('nudged');
    } catch { setStatus('error'); }
  }

  async function sendEscalate() {
    try {
      await fetchAuthJSON(`${API}/escalation/fire`, {
        method: 'POST',
        body: JSON.stringify({
          task_id: blockerNodeId,
          from_user_id: currentUserId,
          message: 'Blocking dependency unresolved after multiple nudges',
        }),
      });
      setStatus('escalated');
    } catch { setStatus('error'); }
  }

  if (canEscalate) {
    return (
      <button type="button" onClick={sendEscalate}
        className="ml-2 px-2 py-0.5 text-[10px] font-medium rounded bg-dos-danger/10 text-dos-danger hover:bg-dos-danger/20 transition-colors">
        Escalate
      </button>
    );
  }
  return (
    <button type="button" onClick={sendNudge}
      className="ml-2 px-2 py-0.5 text-[10px] font-medium rounded bg-dos-warning/10 text-dos-warning hover:bg-dos-warning/20 transition-colors">
      Nudge{nudgeCount > 0 ? ` (${nudgeCount})` : ''}
    </button>
  );
}

// ── Subtask type picker ───────────────────────────────────────────────────────
const SUBTASK_TYPE_CONFIG = [
  { value: 'checklist', label: 'Checklist', icon: CheckSquare },
  { value: 'note',      label: 'Note',      icon: FileText },
  { value: 'follow_up', label: 'Follow-up', icon: GitBranch },
];

function SubtaskTypeDropdown({ value, onChange }) {
  const [open, setOpen] = React.useState(false);
  const current = SUBTASK_TYPE_CONFIG.find((t) => t.value === value) || SUBTASK_TYPE_CONFIG[0];
  const CurrentIcon = current.icon;
  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1.5 bg-dos-surface2 border border-dos-border rounded-lg text-[11px] font-medium text-dos-text hover:border-dos-accent/40 transition-colors"
      >
        <CurrentIcon size={11} className="text-dos-muted" />
        {current.label}
        <ChevronDown size={10} className="text-dos-muted" />
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 z-50 bg-dos-surface border border-dos-border rounded-xl shadow-2xl overflow-hidden min-w-[110px]">
          {SUBTASK_TYPE_CONFIG.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => { onChange(t.value); setOpen(false); }}
                className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors ${
                  t.value === value ? 'bg-dos-surface2 text-dos-text font-medium' : 'text-dos-muted hover:bg-dos-surface2 hover:text-dos-text'
                }`}
              >
                {t.value === value && <Check size={10} className="text-dos-accent shrink-0" />}
                {t.value !== value && <span className="w-[10px] shrink-0" />}
                <Icon size={11} className="shrink-0" />
                {t.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Subtask row ───────────────────────────────────────────────────────────────
const FOLLOWUP_STATUSES = [
  { value: 'todo',        label: 'To Do',       color: '#6B7280' },
  { value: 'in_progress', label: 'In Progress', color: '#3B82F6' },
  { value: 'done',        label: 'Done',        color: '#22C55E' },
];

function SubtaskRow({ subtask, members, onToggle, onUpdateFollowUpStatus, onUpdateNote, currentUserId }) {
  const type = subtask.subtask_type || 'checklist';
  const owner = members?.find((m) => m.id === subtask.owner_id);
  const creator = members?.find((m) => m.id === subtask.created_by);
  const showCreator = creator && subtask.created_by !== currentUserId;
  const [editingNote, setEditingNote] = React.useState(false);
  const [noteText, setNoteText] = React.useState(subtask.title || '');

  if (type === 'note') {
    return (
      <div className="py-1.5 px-2 rounded-lg hover:bg-dos-surface2 group">
        {editingNote ? (
          <div className="flex items-center gap-2">
            <input
              autoFocus
              className="flex-1 bg-dos-surface2 border border-dos-accent/50 rounded-lg px-2 py-1 text-xs text-dos-text focus:outline-none"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { onUpdateNote?.(subtask.id, noteText); setEditingNote(false); }
                if (e.key === 'Escape') { setNoteText(subtask.title); setEditingNote(false); }
              }}
            />
            <button type="button" onClick={() => { onUpdateNote?.(subtask.id, noteText); setEditingNote(false); }} className="p-1 rounded text-dos-accent hover:bg-dos-accent/10"><Check size={11} /></button>
            <button type="button" onClick={() => { setNoteText(subtask.title); setEditingNote(false); }} className="p-1 rounded text-dos-muted hover:bg-dos-surface2"><X size={11} /></button>
          </div>
        ) : (
          <div className="flex items-start gap-2">
            <FileText size={13} className="text-dos-muted shrink-0 mt-0.5" />
            <span className="flex-1 text-xs text-dos-text leading-relaxed">{subtask.title}</span>
            <button type="button" onClick={() => setEditingNote(true)} className="opacity-0 group-hover:opacity-100 p-1 rounded text-dos-muted hover:text-dos-accent transition-all"><Edit2 size={11} /></button>
          </div>
        )}
      </div>
    );
  }

  if (type === 'follow_up') {
    const currentStatus = subtask.workflow_status || subtask.follow_up_status || 'todo';
    const statusCfg = FOLLOWUP_STATUSES.find((s) => s.value === currentStatus) || FOLLOWUP_STATUSES[0];
    const tagged = members?.find((m) => m.id === subtask.owner_id);
    const hasOriginal = subtask.original_message && subtask.original_message !== subtask.title;
    return (
      <div className="py-1.5 px-2 rounded-lg hover:bg-dos-surface2 group space-y-1">
        <div className="flex items-center gap-2.5">
          <GitBranch size={13} className="text-dos-accent shrink-0" />
          <span className="flex-1 text-xs text-dos-text font-medium">{subtask.title}</span>
          {tagged && <UserAvatar userId={tagged.id} name={tagged.name} size={16} />}
          <select
            value={currentStatus}
            onChange={(e) => onUpdateFollowUpStatus?.(subtask.id, e.target.value)}
            className="text-[10px] font-medium rounded-md px-1.5 py-0.5 border focus:outline-none cursor-pointer"
            style={{ color: statusCfg.color, borderColor: `${statusCfg.color}40`, background: `${statusCfg.color}12` }}
          >
            {FOLLOWUP_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        {hasOriginal && (
          <p className="text-[10px] text-dos-muted leading-relaxed pl-5">{subtask.original_message}</p>
        )}
      </div>
    );
  }

  // Default: checklist
  const isDone = subtask.done ?? (subtask.status === 'resolved' || subtask.workflow_status === 'done');
  return (
    <div className="flex items-center gap-2.5 py-1.5 px-2 rounded-lg hover:bg-dos-surface2 group">
      <button type="button" onClick={() => onToggle(subtask.id, isDone)} className="shrink-0">
        {isDone
          ? <CheckSquare size={14} className="text-dos-success" />
          : <Square size={14} className="text-dos-muted hover:text-dos-accent" />}
      </button>
      <span className={`flex-1 text-xs ${isDone ? 'line-through text-dos-muted' : 'text-dos-text'}`}>{subtask.title}</span>
      {owner && <UserAvatar userId={owner.id} name={owner.name} size={16} />}
      {showCreator && (
        <span title={`Created by ${creator.name}`} className="shrink-0">
          <UserAvatar userId={creator.id} name={creator.name} size={14} />
        </span>
      )}
    </div>
  );
}

function CommentRichText({ text, className }) {
  const parts = parseCommentTextToParts(text);
  return (
    <p className={className}>
      {parts.map((p, i) =>
        p.type === 'mention' ? (
          <span key={i} className="text-blue-600 dark:text-blue-400 font-medium">
            @{p.label}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ))}
    </p>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────
export default function TicketDetailPanel({
  nodeId,
  members,
  onClose,
  currentUserId,
  isWorkspaceOwner = false,
  mentionCandidates = [],
  workflowColumns,
  workspaceMeta = null,
  initialTab = null,
}) {
  const qc = useQueryClient();
  const { data: bootstrap } = useWorkspaceData();
  const okrPlans = bootstrap?.okr_plans || [];
  const meetings = bootstrap?.meetings || [];
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [patchError, setPatchError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState(initialTab || 'details'); // details | subtasks | activity
  const { T, TC } = useTerminology();
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [newSubtaskType, setNewSubtaskType] = useState('checklist');
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [aiSuggesting, setAiSuggesting] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState(null);
  const [aiSelected, setAiSelected] = useState(new Set());
  const [aiConfirming, setAiConfirming] = useState(false);
  const [aiSubtaskError, setAiSubtaskError] = useState('');
  const [showWikiModal, setShowWikiModal] = useState(false);
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const [showPriorityMenu, setShowPriorityMenu] = useState(false);
  const [pendingStatus, setPendingStatus] = useState(null); // status waiting for modal confirmation
  const [showBlockedModal, setShowBlockedModal] = useState(false);
  const [showNotifyModal, setShowNotifyModal] = useState(false);
  const [pendingNotifyDefaults, setPendingNotifyDefaults] = useState([]);
  const [showCompletionReviewModal, setShowCompletionReviewModal] = useState(false);
  const [attachments, setAttachments] = useState([]); // [{ name, size, dataUrl, uploadedAt }]
  const [lightboxIdx, setLightboxIdx] = useState(null); // index of image open in lightbox
  const [lightboxZoom, setLightboxZoom] = useState(1);
  const [comments, setComments] = useState([]); // [{ id, author_id, text, created_at, reply_to?, mentions? }]
  const [newComment, setNewComment] = useState('');
  /** WhatsApp-style reply target — cleared after send */
  const [replyingTo, setReplyingTo] = useState(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [statusInference, setStatusInference] = useState(null);
  const [showInferencePopover, setShowInferencePopover] = useState(false);
  const [confirmingInference, setConfirmingInference] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef(null);

  // Derive the correct workflow columns for this ticket's workspace:
  // 1. Explicit columns passed from KanbanBoard (boardData.columns) — most accurate
  // 2. Per-project columns from bootstrap (workspace_workflow_columns added in API)
  // 3. Comprehensive fallback covering all template column IDs
  const activeColumns = (() => {
    if (workflowColumns?.length) return workflowColumns;
    const projId = data?.node?.project_id;
    if (projId) {
      const proj = (bootstrap?.projects || []).find((p) => p.id === projId);
      if (proj?.workspace_workflow_columns?.length) return proj.workspace_workflow_columns;
    }
    return WORKFLOW_COLUMNS_FALLBACK;
  })();

  const MAX_ATTACHMENTS = 5;

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatUploadTime(isoStr) {
    const d = new Date(isoStr);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) +
      ' · ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }

  function handleFileChange(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remaining = MAX_ATTACHMENTS - attachments.length;
    const toProcess = files.slice(0, remaining);
    let pending = toProcess.length;
    const newItems = [];
    toProcess.forEach((file) => {
      if (!file.type.startsWith('image/')) { pending--; return; }
      const reader = new FileReader();
      reader.onload = (ev) => {
        newItems.push({
          name: file.name,
          size: file.size,
          dataUrl: ev.target.result,
          uploadedAt: new Date().toISOString(),
        });
        pending--;
        if (pending === 0) {
          setAttachments((prev) => {
            const updated = [...prev, ...newItems].slice(0, MAX_ATTACHMENTS);
            // Persist immediately
            fetchAuthJSON(`${API}/tasks/${nodeId}`, {
              method: 'PATCH',
              body: JSON.stringify({ attachments: updated }),
            }).catch(() => {});
            return updated;
          });
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  }

  function removeAttachment(idx) {
    setAttachments((prev) => {
      const updated = prev.filter((_, i) => i !== idx);
      fetchAuthJSON(`${API}/tasks/${nodeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ attachments: updated }),
      }).catch(() => {});
      return updated;
    });
  }

  async function submitComment() {
    const text = newComment.trim();
    if (!text || submittingComment) return;
    setSubmittingComment(true);
    const mentionIds = extractMentionUserIds(text);
    const comment = {
      id: `cmt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      author_id: currentUserId,
      text,
      created_at: new Date().toISOString(),
      ...(mentionIds.length ? { mentions: mentionIds } : {}),
      ...(replyingTo
        ? {
            reply_to: {
              comment_id: replyingTo.comment_id,
              author_id: replyingTo.author_id,
              author_name: replyingTo.author_name,
              preview_text: replyingTo.preview,
            },
          }
        : {}),
    };
    const updated = [...comments, comment];
    try {
      await fetchAuthJSON(`${API}/tasks/${nodeId}`, {
        method: 'PATCH',
        body: JSON.stringify({ comments: updated }),
      });
      setComments(updated);
      setNewComment('');
      setReplyingTo(null);
    } catch { /* ignore */ } finally {
      setSubmittingComment(false);
    }
  }

  const loadNode = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchAuthJSON(`${API}/kanban/node/${nodeId}`);
      setData(res);
      // Hydrate attachments + comments from persisted node data
      const t = res?.task ?? res?.node;
      if (t?.attachments?.length) setAttachments(t.attachments);
      if (t?.comments?.length) {
        setComments(
          t.comments.map((c, i) => ({
            ...c,
            id:
              c.id ||
              `cmt_${nodeId}_${i}_${String(c.created_at || i).replace(/[^\w-]/g, '')}`,
          })),
        );
      } else {
        setComments([]);
      }
    } catch (e) {
      setLoadError(e?.message || 'Failed to load ticket');
    } finally {
      setLoading(false);
    }
  }, [nodeId]);

  useEffect(() => { loadNode(); }, [loadNode]);

  // Fetch any pending status inference for this node
  useEffect(() => {
    if (!nodeId) return;
    fetchAuthJSON(`${API}/tasks/${nodeId}/status-inference`)
      .then((r) => setStatusInference(r?.inference || null))
      .catch(() => {});
  }, [nodeId]);

  async function patch(fields) {
    setSaving(true);
    setPatchError(null);
    try {
      await fetchAuthJSON(`${API}/tasks/${nodeId}`, {
        method: 'PATCH',
        body: JSON.stringify(fields),
      });
      await loadNode();
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      qc.invalidateQueries({ queryKey: ['okr-plans-project'] });
    } catch (e) {
      setPatchError(e?.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  // Update the OKR plan's KR linked_node_ids to stay in sync with okr_key_result_id on the node
  async function syncKRLink(planId, objId, krId, add /* true=link, false=unlink */) {
    const plan = okrPlans.find((p) => p.id === planId);
    if (!plan) return;
    const updatedObjs = plan.objectives.map((o) =>
      o.id !== objId ? o : {
        ...o,
        key_results: o.key_results.map((kr) =>
          kr.id !== krId ? kr : {
            ...kr,
            linked_node_ids: add
              ? [...new Set([...(kr.linked_node_ids || []), nodeId])]
              : (kr.linked_node_ids || []).filter((id) => id !== nodeId),
          }
        ),
      }
    );
    await fetchAuthJSON(`${API}/okr-planning/${planId}`, {
      method: 'PUT',
      body: JSON.stringify({ objectives: updatedObjs }),
    });
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    qc.invalidateQueries({ queryKey: ['okr-plans-project'] });
  }

  // Commit a status change — called only after modal confirms (never on skip)
  async function commitStatusChange(ws, extras = {}) {
    setSaving(true);
    try {
      // Only send workflow_status + blocking_reason to the status endpoint
      const patchBody = { workflow_status: ws, user_id: currentUserId };
      if (extras.reason) patchBody.blocking_reason = extras.reason;
      if (extras.reviewer_ids?.length) patchBody.reviewer_ids = extras.reviewer_ids;
      await fetchAuthJSON(`${API}/kanban/tasks/${nodeId}/status`, {
        method: 'PATCH',
        body: JSON.stringify(patchBody),
      });
      // Separately create a dependency node if requested from the blocked modal
      if (extras.createDep && extras.depTitle) {
        await fetchAuthJSON(`${API}/tasks`, {
          method: 'POST',
          body: JSON.stringify({
            title: extras.depTitle,
            type: 'external',
            status: 'pending',
            owner_id: extras.depOwnerId || null,
            project_id: data?.node?.project_id || null,
            depends_on: [],
            blocking_note: extras.reason || '',
          }),
        });
      }
      await loadNode();
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      qc.invalidateQueries({ queryKey: ['kanban-board'] });
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  }

  // Intercept status changes — show the right modal for special columns
  function changeWorkflowStatus(ws) {
    setShowStatusMenu(false);
    if (ws === 'blocked') {
      setPendingStatus(ws);
      setShowBlockedModal(true);
      return;
    }
    // Done-equivalent — owner-only, silently block for non-owners (option is hidden anyway)
    if (DONE_COLS.has(ws) && !isWorkspaceOwner) return;
    // Final pre-done → show completion review modal
    if (COMPLETION_REVIEW_COLS.has(ws)) {
      setPendingStatus(ws);
      setShowCompletionReviewModal(true);
      return;
    }
    // Notify teammates (code review, ready for QA)
    if (NOTIFY_COLS[ws]) {
      // Pre-select reviewers configured in workspace setup for this column
      const defaultIds = workspaceMeta?.trigger_config?.[ws]?.notify_member_ids || [];
      const defaultMembers = members?.filter((m) => defaultIds.includes(m.id)) || [];
      setPendingNotifyDefaults(defaultMembers);
      setPendingStatus(ws);
      setShowNotifyModal(true);
      return;
    }
    commitStatusChange(ws);
  }

  async function toggleSubtask(subtaskId, isDone) {
    // subtaskId is either a checklist item id (st_xxx) or a legacy standalone node id
    if (subtaskId.startsWith('st_') || subtaskId.startsWith('st_node')) {
      // New checklist format — toggle via parent
      await fetchAuthJSON(`${API}/tasks/${nodeId}/subtasks/${subtaskId}/toggle`, {
        method: 'POST',
      });
    } else {
      // Legacy standalone node subtask — toggle via PATCH
      await fetchAuthJSON(`${API}/tasks/${subtaskId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: isDone ? 'in_progress' : 'resolved',
          workflow_status: isDone ? 'in_progress' : 'done',
        }),
      });
    }
    await loadNode();
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  async function addSubtask() {
    if (!newSubtaskTitle.trim()) return;
    const body = { title: newSubtaskTitle.trim(), user_id: currentUserId, subtask_type: newSubtaskType };
    if (newSubtaskType === 'follow_up') {
      const mentionedIds = extractMentionUserIds(newSubtaskTitle);
      if (mentionedIds.length > 0) body.tagged_user_id = mentionedIds[0];
    }
    await fetchAuthJSON(`${API}/tasks/${nodeId}/subtasks/add`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    setNewSubtaskTitle('');
    setNewSubtaskType('checklist');
    setAddingSubtask(false);
    await loadNode();
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  async function updateFollowUpStatus(subtaskId, status) {
    await fetchAuthJSON(`${API}/tasks/${nodeId}/subtasks/${subtaskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadNode();
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  async function updateNoteTitle(subtaskId, title) {
    await fetchAuthJSON(`${API}/tasks/${nodeId}/subtasks/${subtaskId}/title`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    });
    await loadNode();
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  async function fetchAiSubtaskSuggestions() {
    if (!nodeId) return;
    setAiSuggesting(true);
    setAiSubtaskError('');
    try {
      const res = await fetchAuthJSON(`${API}/tasks/${nodeId}/suggest-subtasks`, {
        method: 'POST',
        body: JSON.stringify({ user_id: currentUserId }),
      });
      const suggs = res.suggestions || [];
      setAiSuggestions(suggs);
      setAiSelected(new Set(suggs));
    } catch (e) {
      setAiSubtaskError(e?.message || 'Could not load AI suggestions.');
    } finally { setAiSuggesting(false); }
  }

  async function confirmAiSubtasks() {
    const selected_titles = [...aiSelected];
    if (!selected_titles.length) return;
    setAiConfirming(true);
    setAiSubtaskError('');
    try {
      await fetchAuthJSON(`${API}/tasks/${nodeId}/subtasks/confirm`, {
        method: 'POST',
        body: JSON.stringify({ selected_titles, user_id: currentUserId }),
      });
      setAiSuggestions(null);
      setAiSelected(new Set());
      await loadNode();
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    } catch (e) {
      setAiSubtaskError(e?.message || 'Could not add subtasks.');
    } finally { setAiConfirming(false); }
  }

  if (!nodeId) return null;

  const node = data?.node;
  const subtasks = data?.subtasks || [];
  const blockedBy = (data?.blocked_by || []).filter(
    (n) => n.status !== 'resolved' && n.status !== 'done'
  );
  const blocking = data?.blocking || [];
  const pendingReview = data?.pending_review || null;
  const isReviewer = pendingReview?.reviewer_ids?.includes(currentUserId);
  const hasApproved = pendingReview?.approved_ids?.includes(currentUserId);
  const parent = data?.parent;
  const priority = PRIORITY_CONFIG[node?.priority] || PRIORITY_CONFIG.medium;
  const ticketType = TICKET_TYPE_CONFIG[node?.ticket_type] || TICKET_TYPE_CONFIG.task;
  const owner = members?.find((m) => m.id === node?.owner_id);
  const isSalesTask = workspaceMeta?.template_id === 'sales';

  async function deleteNode() {
    if (!nodeId || deleting) return;
    setDeleting(true);
    try {
      await fetchAuthJSON(`${API}/tasks/${nodeId}`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      onClose();
    } catch (e) {
      setDeleting(false);
    }
  }

  const formatCurrency = (val, cur = 'USD') => {
    if (!val) return null;
    try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(val); }
    catch { return `${cur} ${val}`; }
  };
  // Notes are not counted — only checklist and follow_up items contribute to the count
  const countableSubtasks = subtasks.filter((s) => s.subtask_type !== 'note');
  const completedSubtasks = countableSubtasks.filter((s) => s.done ?? (s.status === 'resolved' || s.workflow_status === 'done')).length;

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-start justify-end" style={{ pointerEvents: 'none' }}>
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
        style={{ pointerEvents: 'auto' }}
        onClick={onClose}
      />

      {/* Panel */}
      <div
        className="relative flex flex-col h-full bg-dos-surface border-l border-dos-border shadow-2xl overflow-hidden"
        style={{ width: 560, maxWidth: '95vw', pointerEvents: 'auto' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-dos-border shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {node && isSalesTask && node.company_name ? (
              <div className="flex items-center gap-1.5 shrink-0">
                {node.company_logo ? (
                  <img src={node.company_logo} alt="" className="w-5 h-5 rounded object-cover" />
                ) : (
                  <div className="w-5 h-5 rounded bg-dos-accent/15 text-dos-accent flex items-center justify-center" style={{ fontSize: 8, fontWeight: 700 }}>
                    {(node.company_name || '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <span className="text-xs font-semibold text-dos-text truncate max-w-[160px]">{node.company_name}</span>
              </div>
            ) : (
              <>
                {node && (
                  <span
                    style={{ background: ticketType.bg, color: ticketType.color, borderRadius: 5, padding: '2px 7px', fontSize: 10, fontWeight: 700, letterSpacing: '0.04em', flexShrink: 0 }}
                  >
                    {ticketType.label.toUpperCase()}
                  </span>
                )}
                {node?.ticket_id && (
                  <span className="text-xs text-dos-muted font-mono shrink-0">{node.ticket_id}</span>
                )}
              </>
            )}
            {saving && <span className="text-[10px] text-dos-muted animate-pulse">Saving…</span>}
            {patchError && <span className="text-[10px] text-dos-danger truncate max-w-[200px]" title={patchError}>{patchError}</span>}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {node && (
              <button
                type="button"
                onClick={() => setShowWikiModal(true)}
                title="Wiki draft"
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-accent hover:border-dos-accent/40 text-[10px] font-medium transition-colors"
              >
                <FileText size={12} />
                Wiki
              </button>
            )}
            {isSalesTask && node && (
              <button
                type="button"
                onClick={deleteNode}
                disabled={deleting}
                title="Delete opportunity"
                className="p-1.5 rounded-lg hover:bg-dos-danger/10 text-dos-muted hover:text-dos-danger transition-colors disabled:opacity-50"
              >
                <Trash2 size={13} />
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted hover:text-dos-text transition-colors">
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Pending review banner */}
        {pendingReview && !loading && (
          <div className="px-5 py-2.5 border-b border-dos-border bg-dos-warning/5 flex items-center gap-2.5">
            <span className="text-dos-warning text-sm">⏳</span>
            <div className="flex-1 min-w-0">
              <span className="text-xs text-dos-warning font-medium">
                Awaiting review — {pendingReview.approved_ids.length}/{pendingReview.reviewer_ids.length} approved
              </span>
            </div>
            {isReviewer && !hasApproved && (
              <button
                type="button"
                className="shrink-0 px-3 py-1 text-xs font-medium bg-dos-accent text-white rounded-lg hover:bg-dos-accent/90 transition-colors"
                onClick={async () => {
                  await fetchAuthJSON(`${API}/kanban/tasks/${nodeId}/review-approve`, {
                    method: 'POST',
                    body: JSON.stringify({ user_id: currentUserId }),
                  });
                  await loadNode();
                  qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
                }}
              >
                Approve
              </button>
            )}
            {isReviewer && hasApproved && (
              <span className="shrink-0 text-xs text-dos-success font-medium">✓ Approved</span>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-xs text-dos-muted animate-pulse">Loading…</div>
          </div>
        ) : loadError ? (
          <div className="flex-1 flex items-center justify-center px-6">
            <div className="text-xs text-dos-danger text-center">{loadError}</div>
          </div>
        ) : !node ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-xs text-dos-muted">{TC} not found</div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            {/* Title */}
            <div className="px-5 pt-4 pb-3">
              <EditableField
                label="Title"
                value={node.title}
                onChange={(v) => patch({ title: v })}
                placeholder={`${TC} title`}
              />
            </div>

            {/* Status + Priority row */}
            <div className="flex items-center gap-2 px-5 pb-3 flex-wrap">
              {/* Workflow status */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowStatusMenu((v) => !v)}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-dos-surface2 border border-dos-border hover:border-dos-accent/50 transition-colors text-xs"
                >
                  <WorkflowBadge wf={node.workflow_status || 'todo'} columns={activeColumns} />
                  <ChevronDown size={10} className="text-dos-muted" />
                </button>
                {showStatusMenu && (
                  <div className="absolute top-full mt-1 left-0 z-50 bg-dos-surface border border-dos-border rounded-xl shadow-xl py-1 min-w-44">
                    {activeColumns.filter((col) => isWorkspaceOwner || !DONE_COLS.has(col.id)).map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => changeWorkflowStatus(col.id)}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-dos-surface2 transition-colors text-left"
                      >
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: col.color, flexShrink: 0 }} />
                        {col.label}
                        {node.workflow_status === col.id && <Check size={11} className="ml-auto text-dos-accent" />}
                      </button>
                    ))}
                    {!isWorkspaceOwner && (
                      <div className="px-3 py-2 text-[10px] text-dos-muted border-t border-dos-border/50 mt-1">
                        Done requires workspace owner approval
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Status inference indicator */}
              {statusInference && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowInferencePopover((v) => !v)}
                    title="Meeting AI inferred a status change"
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-dos-warning/10 border border-dos-warning/30 text-dos-warning text-[10px] font-medium hover:bg-dos-warning/20 transition-colors"
                  >
                    <Info size={11} /> Status update inferred
                  </button>
                  {showInferencePopover && (
                    <div className="absolute top-full mt-1 left-0 z-50 w-72 bg-dos-surface border border-dos-border rounded-xl shadow-xl p-3 space-y-2">
                      <p className="text-[10px] text-dos-muted uppercase tracking-wider font-bold">AI inferred from meeting</p>
                      <p className="text-xs text-dos-text leading-snug">{statusInference.reason}</p>
                      <p className="text-xs text-dos-warning font-medium">Suggested: <span className="font-bold">{statusInference.suggested_status}</span></p>
                      <div className="flex items-center gap-2 pt-1 border-t border-dos-border">
                        <button
                          type="button"
                          disabled={confirmingInference}
                          onClick={async () => {
                            setConfirmingInference(true);
                            try {
                              await fetchAuthJSON(`${API}/tasks/${nodeId}/status-inference/confirm`, {
                                method: 'POST',
                                body: JSON.stringify({ inference_id: statusInference.id }),
                              });
                              setStatusInference(null);
                              setShowInferencePopover(false);
                              await loadNode();
                              qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
                            } finally { setConfirmingInference(false); }
                          }}
                          className="flex-1 px-3 py-1.5 bg-dos-warning/20 text-dos-warning rounded-lg text-xs font-medium hover:bg-dos-warning/30 disabled:opacity-50"
                        >
                          {confirmingInference ? 'Applying…' : 'Apply change'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await fetchAuthJSON(`${API}/tasks/${nodeId}/status-inference/dismiss`, {
                              method: 'POST',
                              body: JSON.stringify({ inference_id: statusInference.id }),
                            });
                            setStatusInference(null);
                            setShowInferencePopover(false);
                          }}
                          className="px-3 py-1.5 text-xs text-dos-muted hover:text-dos-text"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Priority — hidden for sales */}
              {!isSalesTask && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowPriorityMenu((v) => !v)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${priority.color} ${priority.bg} border-current/20 hover:opacity-80 transition-opacity`}
                  >
                    <Flag size={10} />
                    {priority.label}
                    <ChevronDown size={10} />
                  </button>
                  {showPriorityMenu && (
                    <div className="absolute top-full mt-1 left-0 z-50 bg-dos-surface border border-dos-border rounded-xl shadow-xl py-1 min-w-36">
                      {Object.entries(PRIORITY_CONFIG).map(([key, cfg]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => { setShowPriorityMenu(false); patch({ priority: key }); }}
                          className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-dos-surface2 transition-colors text-left"
                        >
                          <span className={`text-sm ${cfg.color}`}>{cfg.icon}</span>
                          {cfg.label}
                          {node.priority === key && <Check size={11} className="ml-auto text-dos-accent" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Story points — hidden for sales */}
              {!isSalesTask && node.story_points && (
                <span className="px-2 py-0.5 rounded-md bg-dos-surface2 border border-dos-border text-xs text-dos-muted font-mono">
                  {node.story_points} pts
                </span>
              )}

              {/* Deal value badge — sales only */}
              {isSalesTask && node.deal_value > 0 && (
                <span className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs font-semibold text-emerald-600">
                  <DollarSign size={10} />
                  {formatCurrency(node.deal_value, node.deal_currency)}
                </span>
              )}
            </div>

            {/* Meta grid */}
            <div className="px-5 pb-4 space-y-2.5">
              {/* Assignee */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                  <User size={12} />
                  <span className="text-[11px]">Assignee</span>
                </div>
                {owner ? (
                  <div className="flex items-center gap-2">
                    <UserAvatar userId={owner.id} name={owner.name} size={18} />
                    <span className="text-xs text-dos-text">{owner.name}</span>
                    <span className="text-[11px] text-dos-muted">· {owner.job_title}</span>
                  </div>
                ) : (
                  <span className="text-xs text-dos-muted italic">Unassigned</span>
                )}
              </div>

              {/* Due date */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                  <Calendar size={12} />
                  <span className="text-[11px]">Due date</span>
                </div>
                {node.due_date ? (
                  <span className={`text-xs ${new Date(node.due_date) < new Date() && node.status !== 'resolved' ? 'text-dos-danger font-medium' : 'text-dos-text'}`}>
                    {new Date(node.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </span>
                ) : (
                  <span className="text-xs text-dos-muted italic">No due date</span>
                )}
              </div>

              {/* Sales-specific fields */}
              {isSalesTask && (
                <>
                  {node.contact_name && (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                        <User size={12} />
                        <span className="text-[11px]">Contact</span>
                      </div>
                      <span className="text-xs text-dos-text">{node.contact_name}</span>
                    </div>
                  )}
                  {node.contact_email && (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                        <Mail size={12} />
                        <span className="text-[11px]">Email</span>
                      </div>
                      <a href={`mailto:${node.contact_email}`} className="text-xs text-dos-accent hover:underline">{node.contact_email}</a>
                    </div>
                  )}
                  {node.contact_phone && (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                        <Phone size={12} />
                        <span className="text-[11px]">Phone</span>
                      </div>
                      <span className="text-xs text-dos-text">{node.contact_phone}</span>
                    </div>
                  )}
                  {node.product_sold && (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                        <Zap size={12} />
                        <span className="text-[11px]">Product</span>
                      </div>
                      <span className="text-xs text-dos-text">{node.product_sold}</span>
                    </div>
                  )}
                  {node.expected_close_date && (
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                        <Calendar size={12} />
                        <span className="text-[11px]">Expected Close</span>
                      </div>
                      <span className="text-xs text-dos-text">
                        {new Date(node.expected_close_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                  )}
                </>
              )}

              {/* Labels / Category */}
              {isSalesTask ? (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                    <Tag size={12} />
                    <span className="text-[11px]">Category</span>
                  </div>
                  {node.company_category ? (() => {
                    const cat = CATEGORY_CONFIG[node.company_category] || { label: node.company_category, color: '#6B7280' };
                    return (
                      <span style={{ background: `${cat.color}18`, color: cat.color, borderRadius: 4, padding: '1px 7px', fontSize: 10, fontWeight: 600 }}>
                        {cat.label}
                      </span>
                    );
                  })() : <span className="text-xs text-dos-muted italic">—</span>}
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0 mt-0.5">
                    <Tag size={12} />
                    <span className="text-[11px]">Labels</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(node.labels || []).length > 0 ? (
                      node.labels.map((label) => (
                        <span key={label} style={{ background: `${labelColor(label)}20`, color: labelColor(label), border: `1px solid ${labelColor(label)}40`, borderRadius: 4, padding: '1px 7px', fontSize: 11, fontWeight: 500 }}>
                          {label}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-dos-muted italic">None</span>
                    )}
                  </div>
                </div>
              )}

              {/* Parent */}
              {parent && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                    <Layers size={12} />
                    <span className="text-[11px]">Parent</span>
                  </div>
                  <span className="text-xs text-dos-accent">
                    {parent.ticket_id && <span className="font-mono mr-1">{parent.ticket_id}</span>}
                    {parent.title}
                  </span>
                </div>
              )}

              {/* Dependencies */}
              {(blockedBy.length > 0 || blocking.length > 0) && (
                <div className="flex items-start gap-3">
                  <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0 mt-0.5">
                    <Link2 size={12} />
                    <span className="text-[11px]">Dependencies</span>
                  </div>
                  <div className="space-y-1">
                    {blockedBy.map((n) => (
                      <div key={n.id} className="flex items-center gap-1.5 text-xs text-dos-muted">
                        <span className="text-dos-danger">↑</span>
                        <span>Blocked by <span className="text-dos-text">{n.title}</span></span>
                        <NudgeEscalateButton blockerNodeId={n.id} blockerOwnerId={n.owner_id} currentUserId={currentUserId} />
                      </div>
                    ))}
                    {blocking.map((n) => (
                      <div key={n.id} className="flex items-center gap-1.5 text-xs text-dos-muted">
                        <span className="text-dos-warning">↓</span>
                        <span>Blocks <span className="text-dos-text">{n.title}</span></span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Git branch placeholder */}
              {node.dev_branch && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 text-dos-muted w-28 shrink-0">
                    <GitBranch size={12} />
                    <span className="text-[11px]">Branch</span>
                  </div>
                  <span className="text-xs font-mono text-dos-accent">{node.dev_branch}</span>
                </div>
              )}

            </div>

            {/* Tab bar */}
            <div className="flex border-b border-dos-border px-5 shrink-0">
              {[
                { id: 'details', label: 'Details' },
                { id: 'subtasks', label: `Subtasks${countableSubtasks.length ? ` (${completedSubtasks}/${countableSubtasks.length})` : ''}` },
                { id: 'comments', label: `Comments${comments.length ? ` (${comments.length})` : ''}` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2.5 text-xs font-medium border-b-2 transition-colors ${activeTab === tab.id ? 'border-dos-accent text-dos-accent' : 'border-transparent text-dos-muted hover:text-dos-text'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="px-5 py-4 space-y-5">
              {activeTab === 'details' && (
                <>
                  {/* Description */}
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-1.5">Description</div>
                    <EditableField
                      label="description"
                      value={node.description}
                      onChange={(v) => patch({ description: v })}
                      multiline
                      placeholder="Add a description…"
                    />
                  </div>

                  {/* Acceptance criteria */}
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-1.5">Acceptance Criteria</div>
                    <EditableField
                      label="acceptance criteria"
                      value={node.acceptance_criteria}
                      onChange={(v) => patch({ acceptance_criteria: v })}
                      multiline
                      placeholder={`Define when this ${T} is done…`}
                    />
                  </div>

                  {/* Technical notes */}
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-1.5">Technical Notes</div>
                    <EditableField
                      label="technical notes"
                      value={node.technical_notes}
                      onChange={(v) => patch({ technical_notes: v })}
                      multiline
                      placeholder="Implementation notes, links, context…"
                    />
                  </div>

                  {hasWikiContent(node.wiki_content) && (
                    <button
                      type="button"
                      onClick={() => setShowWikiModal(true)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border cursor-pointer hover:border-dos-accent/40 transition-colors group text-left"
                    >
                      <FileText size={12} className="text-dos-accent shrink-0" />
                      <span className="text-xs text-dos-text flex-1">Wiki draft available</span>
                      <span className="text-[10px] text-dos-muted group-hover:text-dos-accent transition-colors">View →</span>
                    </button>
                  )}

                  {/* Blocking reason (if blocked) */}
                  {node.status === 'blocked' && (
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-dos-danger font-semibold mb-1.5 flex items-center gap-1.5">
                        <AlertTriangle size={10} /> Blocking Reason
                      </div>
                      <EditableField
                        label="blocking reason"
                        value={node.blocking_reason}
                        onChange={(v) => patch({ blocking_reason: v })}
                        placeholder={`What is blocking this ${T}?`}
                      />
                    </div>
                  )}

                  {/* Linked KRs — hidden for follow-up nodes created from sales subtasks */}
                  {!node.follow_up_parent_id && (
                    <LinkedKeyResultsBlock
                      nodeId={nodeId}
                      node={node}
                      okrPlans={okrPlans}
                      members={members}
                      currentUserId={currentUserId}
                      readOnly={false}
                      patchNode={patch}
                      syncKRLink={syncKRLink}
                    />
                  )}

                  {/* Attachments */}
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-2 flex items-center gap-1.5">
                      <Paperclip size={10} />
                      Attachments
                      {attachments.length > 0 && (
                        <span className="normal-case text-dos-accent font-semibold">{attachments.length}/{MAX_ATTACHMENTS}</span>
                      )}
                    </div>

                    {/* Upload list */}
                    {attachments.length > 0 && (
                      <div className="space-y-1.5 mb-2">
                        {attachments.map((a, i) => (
                          <div key={i} className="flex items-center gap-2 bg-dos-surface2 border border-dos-border rounded-lg px-2 py-1.5 group">
                            {/* Clickable image preview */}
                            <button
                              type="button"
                              onClick={() => { setLightboxIdx(i); setLightboxZoom(1); }}
                              className="w-8 h-8 rounded shrink-0 overflow-hidden border border-dos-border bg-dos-surface hover:ring-2 hover:ring-dos-accent/50 transition-all"
                              title="Click to expand"
                            >
                              <img src={a.dataUrl} alt={a.name} className="w-full h-full object-cover" />
                            </button>
                            <div className="flex-1 min-w-0">
                              <div className="text-[11px] font-medium text-dos-text truncate">{a.name}</div>
                              <div className="text-[10px] text-dos-muted">{formatBytes(a.size)} · {formatUploadTime(a.uploadedAt)}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeAttachment(i)}
                              className="opacity-0 group-hover:opacity-100 text-dos-muted hover:text-dos-danger transition-all shrink-0"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Upload button */}
                    {attachments.length < MAX_ATTACHMENTS ? (
                      <>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={handleFileChange}
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-text border border-dashed border-dos-border hover:border-dos-accent/50 rounded-lg px-3 py-2 w-full justify-center transition-colors"
                        >
                          <Upload size={11} />
                          {attachments.length === 0 ? 'Upload images' : 'Add more'}{' '}
                          <span className="text-dos-muted/60">({MAX_ATTACHMENTS - attachments.length} remaining)</span>
                        </button>
                      </>
                    ) : (
                      <p className="text-[10px] text-dos-muted italic">Maximum 5 images reached.</p>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'subtasks' && (
                <div>
                  {countableSubtasks.length > 0 && (
                    <div className="w-full bg-dos-surface2 rounded-full h-1.5 mb-3">
                      <div
                        className="bg-dos-success h-1.5 rounded-full transition-all"
                        style={{ width: `${(completedSubtasks / countableSubtasks.length) * 100}%` }}
                      />
                    </div>
                  )}

                  {aiSubtaskError && (
                    <div className="mb-2 text-[11px] text-dos-danger bg-dos-danger/10 border border-dos-danger/25 rounded-lg px-2.5 py-1.5">
                      {aiSubtaskError}
                    </div>
                  )}

                  {/* AI Suggest button */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] text-dos-muted uppercase tracking-wider">
                      {countableSubtasks.length > 0 ? `${completedSubtasks}/${countableSubtasks.length} completed` : 'No subtasks yet'}
                    </span>
                    <button
                      type="button"
                      onClick={fetchAiSubtaskSuggestions}
                      disabled={aiSuggesting}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-dos-accent/10 text-dos-accent border border-dos-accent/20 hover:bg-dos-accent/20 transition-colors text-[10px] font-semibold disabled:opacity-50"
                    >
                      <Sparkles size={9} />
                      {aiSuggesting ? 'Thinking…' : 'AI suggest'}
                    </button>
                  </div>

                  {/* AI suggestions panel */}
                  {aiSuggestions && (
                    <div className="mb-3 border border-dos-accent/30 rounded-lg overflow-hidden">
                      <div className="bg-dos-accent/5 px-3 py-2 text-[10px] text-dos-accent font-semibold uppercase tracking-wider">
                        AI-suggested subtasks
                      </div>
                      <div className="divide-y divide-dos-border">
                        {aiSuggestions.map((title) => (
                          <label key={title} className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-dos-surface2">
                            <input
                              type="checkbox"
                              checked={aiSelected.has(title)}
                              onChange={() => setAiSelected((prev) => { const next = new Set(prev); next.has(title) ? next.delete(title) : next.add(title); return next; })}
                              className="accent-dos-accent shrink-0"
                            />
                            <span className="text-xs text-dos-text">{title}</span>
                          </label>
                        ))}
                      </div>
                      <div className="px-3 py-2 flex items-center gap-2 border-t border-dos-border">
                        <button
                          type="button"
                          onClick={confirmAiSubtasks}
                          disabled={aiConfirming || aiSelected.size === 0}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/80 disabled:opacity-50"
                        >
                          <Check size={11} /> Add {aiSelected.size} subtask{aiSelected.size !== 1 ? 's' : ''}
                        </button>
                        <button type="button" onClick={() => setAiSuggestions(null)} className="text-xs text-dos-muted hover:text-dos-text">
                          Dismiss
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-0.5 mb-3">
                    {subtasks.map((s) => (
                      <SubtaskRow key={s.id} subtask={s} members={members} onToggle={toggleSubtask} onUpdateFollowUpStatus={updateFollowUpStatus} onUpdateNote={updateNoteTitle} currentUserId={currentUserId} />
                    ))}
                    {subtasks.length === 0 && !addingSubtask && (
                      <div className="text-xs text-dos-muted italic py-2">No subtasks yet.</div>
                    )}
                  </div>

                  {addingSubtask ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 relative">
                        <SubtaskTypeDropdown value={newSubtaskType} onChange={setNewSubtaskType} />
                        {newSubtaskType === 'follow_up' ? (
                          <MentionTextarea
                            value={newSubtaskTitle}
                            onChange={setNewSubtaskTitle}
                            candidates={mentionCandidates}
                            rows={1}
                            placeholder="Follow-up title… use @ to assign"
                            aria-label="Follow-up title"
                            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addSubtask(); } if (e.key === 'Escape') setAddingSubtask(false); }}
                          />
                        ) : (
                          <input
                            autoFocus
                            className="flex-1 bg-dos-surface2 border border-dos-accent/50 rounded-lg px-3 py-1.5 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                            placeholder={newSubtaskType === 'note' ? 'Note text…' : 'Subtask title…'}
                            value={newSubtaskTitle}
                            onChange={(e) => setNewSubtaskTitle(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') addSubtask(); if (e.key === 'Escape') setAddingSubtask(false); }}
                          />
                        )}
                        <button type="button" onClick={addSubtask} className="p-1.5 rounded-lg bg-dos-accent/10 text-dos-accent hover:bg-dos-accent/20">
                          <Check size={12} />
                        </button>
                        <button type="button" onClick={() => setAddingSubtask(false)} className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted">
                          <X size={12} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingSubtask(true)}
                      className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors"
                    >
                      <Plus size={12} /> Add subtask
                    </button>
                  )}
                </div>
              )}

              {activeTab === 'comments' && (
                <div className="space-y-4">
                  {comments.length === 0 && (
                    <div className="text-xs text-dos-muted italic py-2">No comments yet. Be the first to comment.</div>
                  )}
                  <div className="space-y-3">
                    {comments.map((c) => {
                      const author = members.find((m) => m.id === c.author_id);
                      const rt = c.reply_to && typeof c.reply_to === 'object' ? c.reply_to : null;
                      const replyAuthorName =
                        rt?.author_name ||
                        members.find((m) => m.id === rt?.author_id)?.name ||
                        'Unknown';
                      return (
                        <div key={c.id} className="flex items-start gap-2.5">
                          <UserAvatar userId={author?.id} name={author?.name} size={24} />
                          <div className="flex-1 min-w-0 bg-dos-surface2 border border-dos-border rounded-xl px-3 py-2">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[11px] font-semibold text-dos-text">{author?.name || 'Unknown'}</span>
                              <span className="text-[10px] text-dos-muted">
                                {new Date(c.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · {new Date(c.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                              </span>
                              <button
                                type="button"
                                title="Reply"
                                aria-label={`Reply to ${author?.name || 'comment'}`}
                                onClick={() =>
                                  setReplyingTo({
                                    comment_id: c.id,
                                    author_id: c.author_id,
                                    author_name: author?.name || 'Unknown',
                                    preview: plainTextPreviewForComment(c.text, 120),
                                  })
                                }
                                className="ml-auto shrink-0 p-1 rounded-md text-dos-muted hover:bg-dos-accent/10 hover:text-dos-accent transition-all"
                              >
                                <Reply size={14} strokeWidth={2} />
                              </button>
                            </div>
                            {rt && (rt.preview_text || replyAuthorName) && (
                              <div className="mb-2 pl-2 border-l-2 border-blue-500/50 rounded-sm">
                                <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                                  {replyAuthorName}
                                </div>
                                <div className="text-[10px] text-dos-muted line-clamp-2">
                                  {rt.preview_text || '…'}
                                </div>
                              </div>
                            )}
                            <CommentRichText
                              text={c.text}
                              className="text-xs text-dos-text leading-relaxed whitespace-pre-wrap"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {replyingTo && (
                    <div className="flex items-start gap-2 rounded-xl border border-dos-accent/25 bg-dos-accent/5 px-3 py-2 text-left">
                      <CornerDownLeft size={16} className="text-dos-accent shrink-0 mt-0.5" aria-hidden />
                      <div className="flex-1 min-w-0">
                        <div className="text-[10px] font-semibold text-dos-text">
                          Replying to {replyingTo.author_name}
                        </div>
                        <div className="text-[10px] text-dos-muted line-clamp-2">{replyingTo.preview}</div>
                      </div>
                      <button
                        type="button"
                        aria-label="Cancel reply"
                        onClick={() => setReplyingTo(null)}
                        className="p-1 rounded-md text-dos-muted hover:bg-dos-surface2 hover:text-dos-text shrink-0"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  )}
                  {/* Comment input */}
                  <div className="flex items-end gap-2 pt-1">
                    <MentionTextarea
                      value={newComment}
                      onChange={setNewComment}
                      candidates={mentionCandidates}
                      rows={4}
                      placeholder="Add a comment… (⌘↵ to send)"
                      aria-label="Comment"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submitComment();
                      }}
                    />
                    <button
                      type="button"
                      onClick={submitComment}
                      disabled={!newComment.trim() || submittingComment}
                      className="p-2 rounded-xl bg-dos-accent text-white hover:bg-dos-accent/80 disabled:opacity-40 transition-all shrink-0"
                    >
                      <Send size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer: timestamps */}
            <div className="px-5 py-3 border-t border-dos-border mt-auto">
              <div className="flex items-center gap-4 text-[10px] text-dos-muted">
                <span>Created {new Date(node.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                {node.updated_at && (
                  <span>Updated {new Date(node.updated_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>

    {/* Image lightbox */}
    {lightboxIdx !== null && attachments[lightboxIdx] && (
      <div
        className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-black/85"
        onClick={() => setLightboxIdx(null)}
      >
        {/* Toolbar */}
        <div className="absolute top-4 right-4 flex items-center gap-2 z-10" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => setLightboxZoom((z) => Math.min(z + 0.25, 3))}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
          <button
            onClick={() => setLightboxZoom((z) => Math.max(z - 0.25, 0.5))}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <span className="text-white/60 text-xs font-mono w-10 text-center">{Math.round(lightboxZoom * 100)}%</span>
          <button
            onClick={() => setLightboxIdx(null)}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            title="Close"
          >
            <X size={14} />
          </button>
        </div>
        {/* Navigation arrows */}
        {attachments.length > 1 && (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); setLightboxIdx((i) => (i - 1 + attachments.length) % attachments.length); setLightboxZoom(1); }}
              className="absolute left-4 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            >‹</button>
            <button
              onClick={(e) => { e.stopPropagation(); setLightboxIdx((i) => (i + 1) % attachments.length); setLightboxZoom(1); }}
              className="absolute right-16 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            >›</button>
          </>
        )}
        {/* Image */}
        <div className="overflow-auto max-w-[90vw] max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
          <img
            src={attachments[lightboxIdx].dataUrl}
            alt={attachments[lightboxIdx].name}
            style={{ transform: `scale(${lightboxZoom})`, transformOrigin: 'center', transition: 'transform 0.15s ease' }}
            className="max-w-[80vw] max-h-[80vh] object-contain rounded-lg shadow-2xl"
          />
        </div>
        <div className="absolute bottom-4 text-white/50 text-xs">{attachments[lightboxIdx].name} · {lightboxIdx + 1}/{attachments.length}</div>
      </div>
    )}

    {/* Blocked modal — triggered from status dropdown */}
    {showBlockedModal && (
      <BlockedSuggestionModal
        card={data?.node}
        members={members}
        onConfirm={({ reason, createDep, depTitle, depOwnerId }) => {
          setShowBlockedModal(false);
          setPendingStatus(null);
          commitStatusChange('blocked', { reason, createDep, depTitle, depOwnerId });
        }}
        onSkip={() => {
          // User dismissed — keep current status, do not commit
          setShowBlockedModal(false);
          setPendingStatus(null);
        }}
      />
    )}

    {/* Notify modal — triggered for Code Review / Ready for QA */}
    {showNotifyModal && (
      <NotifyTransitionModal
        columnLabel={NOTIFY_COLS[pendingStatus] || pendingStatus}
        cardTitle={data?.node?.title || ''}
        members={members}
        defaultRecipients={pendingNotifyDefaults}
        onConfirm={(selectedIds) => {
          const ws = pendingStatus;
          setShowNotifyModal(false);
          setPendingStatus(null);
          setPendingNotifyDefaults([]);
          commitStatusChange(ws, { reviewer_ids: selectedIds });
        }}
        onSkip={() => {
          const ws = pendingStatus;
          setShowNotifyModal(false);
          setPendingStatus(null);
          setPendingNotifyDefaults([]);
          commitStatusChange(ws);
        }}
      />
    )}

    {/* Completion review modal — triggered for final pre-done stage */}
    {showCompletionReviewModal && (
      <CompletionReviewModal
        columnLabel={(pendingStatus || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
        cardTitle={data?.node?.title || ''}
        onCancel={() => { setShowCompletionReviewModal(false); setPendingStatus(null); }}
        onConfirm={() => {
          const ws = pendingStatus;
          setShowCompletionReviewModal(false);
          setPendingStatus(null);
          commitStatusChange(ws);
        }}
      />
    )}

    {showWikiModal && node && (
      <WikiDraftModal
        node={node}
        meetings={meetings}
        onClose={() => setShowWikiModal(false)}
        onSaved={() => { loadNode(); }}
      />
    )}
    </>
  );
}
