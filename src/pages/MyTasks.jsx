// ============================================================================
// MyTasks — Action-only inbox for the logged-in user
//
// ROLE MODEL:
//   approval_gate, owner_id === currentUserId → you are the APPROVER → show
//   approval_gate, owner_id !== currentUserId → you are the REQUESTER → do NOT show
//   all other node types, owner_id === currentUserId → show
//
// GROUPING:
//   Priority-sorted flat list:
//     1. Approval gates pending action (approver view only)
//     2. Blocked items
//     3. Overdue items
//     4. Everything else, sorted by due date ascending
//
// NO swim lanes: no overdue/today/week/blocked/later time-bucket model.
// ============================================================================
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';

import {
  CheckCircle, Shield, Target,
  Plus, Lock, ArrowRight, ThumbsUp, ThumbsDown, HelpCircle, GitBranch,
  Filter, Calendar, Video, Users, BarChart2, Network, ChevronDown,
} from 'lucide-react';
import { useWorkspaceData, useHealthCheck, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/SharedComponents';
import ClockWidget from '../components/ClockWidget';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { useQueryClient } from '@tanstack/react-query';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { WORKSPACE_ROLE, hasOrgWideScope } from '../lib/workspaceRole';
import AssistantFab from '../components/AssistantFab';
import UserAvatar from '../components/UserAvatar';

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

// ── PRIORITY CONFIG ────────────────────────────────────────────────────────────
const PRIORITY_CONFIG = {
  urgent:   { label: 'Urgent', color: '#EF4444', order: 0 },
  critical: { label: 'Critical', color: '#EF4444', order: 0 },
  high:     { label: 'High',   color: '#F97316', order: 1 },
  medium:   { label: 'Medium', color: '#F59E0B', order: 2 },
  low:      { label: 'Low',    color: '#6B7280', order: 3 },
};

function priorityOrder(node) {
  return PRIORITY_CONFIG[node.priority]?.order ?? 2;
}

// ── PRIORITY SORT ──────────────────────────────────────────────────────────────
function sortPriority(node) {
  if (node.type === 'approval_gate') return 0;
  if (node.status === 'blocked') return 1;
  const due = node.due_date ? new Date(node.due_date) : null;
  if (due && due < TODAY && node.status !== 'resolved') return 2;
  return 3;
}

function dueDateMs(node) {
  return node.due_date ? new Date(node.due_date).getTime() : Infinity;
}

function daysFromNow(node) {
  if (!node.due_date) return null;
  return Math.ceil((new Date(node.due_date) - TODAY) / (1000 * 60 * 60 * 24));
}

// ── WORKFLOW COLUMNS — covers all template column IDs across all workspace types ──
// Used as a fallback when no per-project workflow config is available.
const WORKFLOW_COLUMNS = [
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

// Frontend fallback: map core status → workflow_status when node has no workflow_status
const CORE_TO_WF = {
  pending:          'todo',
  in_progress:      'in_progress',
  blocked:          'blocked',
  resolved:         'done',
  approved:         'done',
  rejected:         'done',
  pending_approval: 'ready_for_qa',
};

function StatusPopover({ current, onSelect, onClose }) {
  const ref = useRef(null);
  const [blockingReason, setBlockingReason] = useState('');
  const [step, setStep] = useState('pick'); // 'pick' | 'blocker' | 'confirm_resolve'

  useEffect(() => {
    function handler(e) { if (!ref.current?.contains(e.target)) onClose(); }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  if (step === 'blocker') return (
    <div ref={ref} className="absolute top-full right-0 mt-1 w-64 bg-dos-surface border border-dos-border rounded-xl shadow-xl z-50 p-3 space-y-2">
      <div className="text-xs font-medium text-dos-danger">What's blocking you?</div>
      <textarea
        autoFocus
        value={blockingReason}
        onChange={e => setBlockingReason(e.target.value)}
        placeholder="Describe the blocker or link to another task…"
        className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-dos-text placeholder-dos-muted/50 outline-none resize-none"
        rows={3}
      />
      <div className="flex gap-1.5">
        <button onClick={() => onSelect('blocked', blockingReason)}
          className="flex-1 text-xs bg-dos-danger/20 text-dos-danger border border-dos-danger/30 rounded-lg py-1.5 hover:bg-dos-danger/30 transition-colors">
          Set Blocked
        </button>
        <button onClick={() => setStep('pick')}
          className="px-3 text-xs bg-dos-surface2 border border-dos-border text-dos-muted rounded-lg py-1.5 hover:text-dos-text transition-colors">
          Back
        </button>
      </div>
    </div>
  );

  if (step === 'confirm_resolve') return (
    <div ref={ref} className="absolute top-full right-0 mt-1 w-56 bg-dos-surface border border-dos-success/30 rounded-xl shadow-xl z-50 p-3 space-y-2">
      <div className="text-xs font-medium text-dos-success">Mark this task as done?</div>
      <div className="flex gap-1.5">
        <button onClick={() => onSelect('done')}
          className="flex-1 text-xs bg-dos-success/20 text-dos-success border border-dos-success/30 rounded-lg py-1.5 hover:bg-dos-success/30 transition-colors">
          Yes, done
        </button>
        <button onClick={onClose}
          className="flex-1 text-xs bg-dos-surface2 border border-dos-border text-dos-muted rounded-lg py-1.5 hover:text-dos-text transition-colors">
          Not yet
        </button>
      </div>
    </div>
  );

  return (
    <div ref={ref} className="absolute top-full right-0 mt-1 w-48 bg-dos-surface border border-dos-border rounded-xl shadow-xl z-50 py-1 overflow-hidden">
      {WORKFLOW_COLUMNS.map(col => (
        <button key={col.id}
          onClick={() => {
            if (col.id === 'blocked') { setStep('blocker'); return; }
            if (col.id === 'done') { setStep('confirm_resolve'); return; }
            onSelect(col.id);
          }}
          className="w-full text-left px-3 py-2 text-xs hover:bg-dos-surface2 transition-colors flex items-center gap-2"
        >
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: col.color }} />
          <span style={{ color: col.id === current ? col.color : undefined }}
            className={col.id === current ? 'font-semibold' : 'text-dos-muted'}>
            {col.id === current && '✓ '}{col.label}
          </span>
        </button>
      ))}
    </div>
  );
}

// ── TYPE + STATUS CONFIG ───────────────────────────────────────────────────────
const TYPE_COLORS = {
  internal:      { label: 'Task',     color: 'text-blue-400',       bg: 'bg-blue-500/10',      border: 'border-blue-500/20' },
  external:      { icon: Users,       color: 'text-dos-warning',    bg: 'bg-dos-warning/10',   border: 'border-dos-warning/20' },
  approval_gate: { label: 'Approval', color: 'text-amber-400',      bg: 'bg-amber-500/10',     border: 'border-amber-500/20' },
  personal:      { label: 'Personal', color: 'text-violet-400',     bg: 'bg-violet-500/10',    border: 'border-violet-500/20' },
};


// ── URGENCY INDICATOR ─────────────────────────────────────────────────────────
function UrgencyChip({ node }) {
  const days = daysFromNow(node);
  if (node.status === 'blocked') {
    return null; // workflow badge already shows red Blocked indicator
  }
  if (days !== null && days < 0) {
    return (
      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md border text-dos-danger border-dos-danger/30 bg-dos-danger/10">
        {Math.abs(days)}d overdue
      </span>
    );
  }
  if (days !== null && days === 0) {
    return (
      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md border text-dos-warning border-dos-warning/30 bg-dos-warning/10">
        Due today
      </span>
    );
  }
  if (days !== null && days <= 3) {
    return (
      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md border text-dos-warning border-dos-warning/30 bg-dos-warning/10">
        {days}d left
      </span>
    );
  }
  return null;
}

// ── PERSONAL STATUS OPTIONS ────────────────────────────────────────────────────
const PERSONAL_STATUSES = [
  { id: 'todo',        label: 'To Do',      color: '#6B7280' },
  { id: 'in_progress', label: 'In Progress', color: '#3B82F6' },
  { id: 'blocked',     label: 'Blocked',     color: '#EF4444' },
  { id: 'done',        label: 'Done',        color: '#22C55E' },
];

function PersonalStatusDropdown({ current, onSelect }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handler(e) { if (!ref.current?.contains(e.target)) setOpen(false); }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const currentCfg = PERSONAL_STATUSES.find(s => s.id === current) || PERSONAL_STATUSES[0];

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(v => !v); }}
        style={{ background: `${currentCfg.color}1a`, color: currentCfg.color, border: `1px solid ${currentCfg.color}40` }}
        className="text-[10px] font-medium px-2 py-0.5 rounded-md flex items-center gap-1 hover:opacity-80 transition-opacity"
      >
        <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: currentCfg.color }} />
        {currentCfg.label}
        <ChevronDown size={8} />
      </button>
      {open && (
        <div className="absolute top-full right-0 mt-1 w-36 bg-dos-surface border border-dos-border rounded-xl shadow-xl z-50 py-1 overflow-hidden">
          {PERSONAL_STATUSES.map(s => (
            <button key={s.id}
              onClick={(e) => { e.stopPropagation(); setOpen(false); onSelect(s.id); }}
              className="w-full text-left px-3 py-2 text-xs hover:bg-dos-surface2 transition-colors flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
              <span style={{ color: s.id === current ? s.color : undefined }}
                className={s.id === current ? 'font-semibold' : 'text-dos-muted'}>
                {s.id === current && '✓ '}{s.label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── REGULAR TASK CARD ─────────────────────────────────────────────────────────
function TaskCard({ node, members, onOpen, onStatusChange, allNodes, okrLink, getNodeProjectId, useDependOnMeIcon = false, projectWorkflowColumns }) {
  const navigate = useNavigate();
  const typeCfg = TYPE_COLORS[node.task_origin === 'personal' ? 'personal' : node.type] || TYPE_COLORS.internal;
  const effectiveWf = node.workflow_status || CORE_TO_WF[node.status] || 'todo';
  // Prefer per-project column config (correct label/color for custom renames),
  // then fall back to the global list covering all template column IDs.
  const wfCfg = (projectWorkflowColumns?.find((c) => c.id === effectiveWf))
    || WORKFLOW_COLUMNS.find((c) => c.id === effectiveWf)
    || WORKFLOW_COLUMNS[0];
  const owner = members.find(m => m.id === node.owner_id);
  const days = daysFromNow(node);
  const priorityCfg = PRIORITY_CONFIG[node.priority] || null;

  const blockedByNodes = node.status === 'blocked'
    ? (node.depends_on || []).map(id => allNodes.find(n => n.id === id)).filter(Boolean)
    : [];

  function handleTitleClick() {
    const projectId = getNodeProjectId ? getNodeProjectId(node) : null;
    // Follow-up tasks originated from a sales subtask → open the parent opportunity card
    if (node.follow_up_parent_id && projectId) {
      navigate(`/execution/kanban?project_id=${projectId}&task=${node.follow_up_parent_id}&tab=subtasks`);
      return;
    }
    if (projectId) {
      navigate(`/execution/kanban?project_id=${projectId}&task=${node.id}`);
    } else {
      onOpen(node.id);
    }
  }

  return (
    <div className="group bg-dos-surface border border-dos-border rounded-xl p-3.5 hover:border-dos-border/80 hover:bg-dos-surface2/30 transition-all">
      <div className="flex items-start gap-2 mb-2">
        {priorityCfg && (
          <div
            className="w-2 h-2 rounded-full shrink-0 mt-1"
            style={{ backgroundColor: priorityCfg.color }}
            title={`Priority: ${priorityCfg.label}`}
          />
        )}
        <span className={`flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0 ${typeCfg.color} ${typeCfg.bg} ${typeCfg.border}`}>
          {typeCfg.icon ? <typeCfg.icon size={10} /> : typeCfg.label}
        </span>
        <button onClick={handleTitleClick}
          className="flex-1 min-w-0 text-left text-xs font-medium text-dos-text hover:text-dos-accent transition-colors leading-snug">
          {node.title}
        </button>
        <UrgencyChip node={node} />
      </div>

      {/* OKR KR context — shows which key result this task contributes to */}
      {okrLink && (
        <div className="flex items-center gap-1 mb-1.5 text-[10px] text-dos-accent/80">
          <Target size={9} className="shrink-0" />
          <span className="truncate">{okrLink.kr.title}</span>
        </div>
      )}

      {blockedByNodes.length > 0 && (
        <div className="flex items-center gap-1.5 mb-2 text-[10px] text-dos-muted">
          <Lock size={9} className="shrink-0" />
          Blocked by: {blockedByNodes.slice(0, 2).map(n => {
            const bl = members.find(m => m.id === n.owner_id);
            return `${n.title} (${bl?.name?.split(' ')[0] || '?'})`;
          }).join(', ')}
        </div>
      )}

      <div className="flex items-center gap-2 mt-1">
        {owner && (
          useDependOnMeIcon ? (
            <div className="w-5 h-5 rounded-full bg-dos-surface2 border border-dos-border flex items-center justify-center shrink-0" title={owner.name}>
              <Users size={10} className="text-dos-muted" />
            </div>
          ) : (
            <UserAvatar userId={owner.id} name={owner.name} size={20} />
          )
        )}
        {node.due_date && (
          <span className={`text-[10px] flex items-center gap-1 ${
            days !== null && days < 0 ? 'text-dos-danger' :
            days === 0 ? 'text-dos-warning' : 'text-dos-muted'
          }`}>
            <Calendar size={9} />
            {days !== null && days < 0 ? `${Math.abs(days)}d overdue` :
             days === 0 ? 'Due today' : node.due_date?.slice(0, 10)}
          </span>
        )}
        {node.source_meeting_id && (
          <span className="text-[10px] text-dos-muted flex items-center gap-1">
            <Video size={9} /> Meeting
          </span>
        )}
        <div className="flex-1" />
        {node.task_origin === 'personal' ? (
          <PersonalStatusDropdown
            current={effectiveWf}
            onSelect={(s) => onStatusChange?.(node.id, s)}
          />
        ) : (
          <span
            style={{ background: `${wfCfg.color}1a`, color: wfCfg.color, border: `1px solid ${wfCfg.color}40` }}
            className="text-[10px] font-medium px-2 py-0.5 rounded-md flex items-center gap-1 shrink-0"
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: wfCfg.color }} />
            {wfCfg.label}
          </span>
        )}
        {getNodeProjectId && (
          <button
            onClick={() => {
              const projectId = getNodeProjectId(node);
              const path = projectId
                ? `/execution/map?project_id=${projectId}&task=${node.id}`
                : `/execution/map?task=${node.id}`;
              navigate(path);
            }}
            title="View in graph"
            className="text-[10px] text-dos-muted hover:text-dos-text flex items-center gap-0.5 transition-colors shrink-0"
          >
            <Network size={9} />
          </button>
        )}
        <button
          onClick={handleTitleClick}
          title="Open in Workspace"
          className="text-[10px] text-dos-accent hover:text-dos-accent/80 font-medium flex items-center gap-0.5 transition-colors shrink-0"
        >
          Open <ArrowRight size={9} />
        </button>
      </div>

      {node.task_origin === 'personal' && (
        <div className="mt-2 pt-2 border-t border-dos-border">
          <button className="text-[10px] text-dos-accent hover:underline flex items-center gap-1">
            <GitBranch size={9} />
            Add to project map
          </button>
        </div>
      )}
    </div>
  );
}

// ── APPROVAL TASK CARD — APPROVER VIEW ────────────────────────────────────────
function ApprovalApproverCard({ node, members, onOpen, currentUserId, onDecision }) {
  const navigate = useNavigate();
  const days = daysFromNow(node);
  const slaFraction = node.sla_days && days !== null
    ? Math.max(0, Math.min(1, days / node.sla_days))
    : null;
  const slaUrgent = days !== null && days <= 2;
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  async function handleQuickReject() {
    if (!rejectReason.trim()) return;
    setRejecting(true);
    try {
      await fetchAuthJSON(`${API}/approvals/${node.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ actor_id: currentUserId, reason: rejectReason }),
      });
      localStorage.setItem('dos_okr_stale', '1');
      setRejectOpen(false);
      setRejectReason('');
      onDecision?.();
    } finally {
      setRejecting(false);
    }
  }

  return (
    <div className={`group bg-dos-surface border rounded-xl p-3.5 transition-all ${
      slaUrgent ? 'border-dos-danger/40 hover:border-dos-danger/60' : 'border-amber-500/30 hover:border-amber-500/50'
    }`}>
      <div className="flex items-center gap-1.5 mb-2">
        <Shield size={11} className="text-amber-400 shrink-0" />
        {days !== null && days < 0 && (
          <span className="text-[9px] text-dos-danger bg-dos-danger/10 border border-dos-danger/20 px-1.5 py-0.5 rounded-md font-bold ml-auto">
            {Math.abs(days)}d overdue
          </span>
        )}
        {days !== null && days >= 0 && days <= 2 && (
          <span className="text-[9px] text-dos-warning bg-dos-warning/10 border border-dos-warning/20 px-1.5 py-0.5 rounded-md font-bold ml-auto">
            {days}d left
          </span>
        )}
      </div>

      <button onClick={() => onOpen(node.id)}
        className="text-xs font-semibold text-dos-text hover:text-dos-accent transition-colors text-left leading-snug mb-2 block w-full">
        {node.title}
      </button>

      <div className="text-[10px] text-dos-muted mb-2 flex items-center gap-2">
        {node.due_date && <span>Due {node.due_date.slice(0, 10)}</span>}
      </div>

      {slaFraction !== null && (
        <div className="mb-3">
          <div className="flex items-center justify-between text-[10px] mb-1">
            <span className={slaUrgent ? 'text-dos-danger font-medium' : 'text-dos-muted'}>
              SLA: {days >= 0
                ? `${days} day${days !== 1 ? 's' : ''} remaining`
                : `${Math.abs(days)} day${Math.abs(days) !== 1 ? 's' : ''} overdue`}
            </span>
          </div>
          <div className="h-1 bg-dos-surface2 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all ${
              slaUrgent ? 'bg-dos-danger' : slaFraction < 0.4 ? 'bg-dos-warning' : 'bg-dos-success'
            }`} style={{ width: `${Math.round(slaFraction * 100)}%` }} />
          </div>
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => navigate('/workflow/approvals')}
          className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-lg bg-dos-success/20 text-dos-success border border-dos-success/30 hover:bg-dos-success/30 transition-colors font-medium">
          <ThumbsUp size={11} /> Approve
        </button>
        <button onClick={() => onOpen(node.id)}
          className="flex items-center justify-center gap-1.5 text-xs py-1.5 px-3 rounded-lg bg-dos-surface2 text-dos-muted border border-dos-border hover:text-dos-text transition-colors">
          <HelpCircle size={11} /> Details
        </button>
        <button
          onClick={() => setRejectOpen(v => !v)}
          className="flex items-center justify-center gap-1.5 text-xs py-1.5 px-3 rounded-lg bg-dos-danger/10 text-dos-danger border border-dos-danger/20 hover:bg-dos-danger/20 transition-colors">
          <ThumbsDown size={11} /> Reject
        </button>
      </div>

      {rejectOpen && (
        <div className="mt-3 pt-3 border-t border-dos-border space-y-2">
          <div className="text-xs font-medium text-dos-danger">Reason for rejection</div>
          <textarea
            autoFocus
            value={rejectReason}
            onChange={e => setRejectReason(e.target.value)}
            placeholder="Explain why this is being rejected…"
            className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-dos-text placeholder-dos-muted/50 outline-none resize-none focus:border-dos-danger/40 transition-colors"
            rows={2}
          />
          <div className="flex gap-1.5">
            <button
              onClick={handleQuickReject}
              disabled={!rejectReason.trim() || rejecting}
              className="flex-1 text-xs bg-dos-danger/20 text-dos-danger border border-dos-danger/30 rounded-lg py-1.5 hover:bg-dos-danger/30 disabled:opacity-40 transition-colors font-medium"
            >
              {rejecting ? 'Rejecting…' : 'Confirm Reject'}
            </button>
            <button
              onClick={() => { setRejectOpen(false); setRejectReason(''); }}
              className="px-3 text-xs bg-dos-surface2 border border-dos-border text-dos-muted rounded-lg py-1.5 hover:text-dos-text transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── WAITING ON APPROVAL CARD — kept for potential future use but not rendered in main view
function WaitingOnCard({ node, members, onOpen }) {
  const approver = members.find(m => m.id === node.owner_id);
  const days = daysFromNow(node);
  const isOverdue = days !== null && days < 0;

  const stageLabel = {
    requested: 'Awaiting review',
    docs_required: 'Documents required',
    submitted_for_review: 'Under review',
    changes_requested: 'Changes requested',
    pending: 'Awaiting review',
  }[node.workflow_stage || node.status] || 'Awaiting approval';

  const stageColor = node.workflow_stage === 'changes_requested' || node.status === 'blocked'
    ? 'text-dos-danger' : 'text-dos-warning';

  return (
    <div className="group bg-dos-surface border border-dos-border rounded-xl p-3.5 hover:border-dos-border/80 transition-all">
      <div className="flex items-center gap-1.5 mb-2">
        <Shield size={11} className="text-dos-blue shrink-0" />
        <span className="text-[9px] font-bold uppercase tracking-wider text-dos-blue bg-dos-blue/10 border border-dos-blue/20 px-1.5 py-0.5 rounded-md">
          Awaiting Approval
        </span>
        {isOverdue && (
          <span className="text-[9px] text-dos-danger bg-dos-danger/10 border border-dos-danger/20 px-1.5 py-0.5 rounded-md font-bold ml-auto">
            {Math.abs(days)}d overdue
          </span>
        )}
      </div>
      <button onClick={() => onOpen(node.id)}
        className="text-xs font-semibold text-dos-text hover:text-dos-accent transition-colors text-left leading-snug mb-2 block w-full">
        {node.title}
      </button>
      <div className="flex items-center gap-3 text-[10px] text-dos-muted">
        {approver && (
          <span className="flex items-center gap-1">
            <div className="w-4 h-4 rounded-full bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-[7px] font-bold text-amber-400">
              {approver.name.split(' ').map(p => p[0]).join('').slice(0, 2)}
            </div>
            Approver: {approver.name}
          </span>
        )}
        <span className={`font-medium ${stageColor}`}>{stageLabel}</span>
        {node.due_date && <span className="flex items-center gap-1"><Calendar size={9} />{node.due_date.slice(0, 10)}</span>}
      </div>
    </div>
  );
}

// ── OTHERS DEPENDING ON ME CARD ───────────────────────────────────────────────
function DependsOnMeCard({ myNode, dependents, members, onOpen }) {
  return (
    <div className="group bg-dos-surface border border-dos-border rounded-xl p-3.5 hover:border-dos-border/80 transition-all">
      <div className="flex items-center gap-1.5 mb-2">
        <Users size={11} className="text-violet-400 shrink-0" />
        <span className="text-[9px] font-bold uppercase tracking-wider text-violet-400 bg-violet-500/10 border border-violet-500/20 px-1.5 py-0.5 rounded-md">
          Others Waiting On You
        </span>
        <span className="text-[9px] text-dos-muted ml-auto">{dependents.length} blocked</span>
      </div>
      <button onClick={() => onOpen(myNode.id)}
        className="text-xs font-semibold text-dos-text hover:text-dos-accent transition-colors text-left leading-snug mb-2 block w-full">
        {myNode.title}
      </button>
      <div className="space-y-1 mt-2 pt-2 border-t border-dos-border">
        {dependents.slice(0, 3).map(dep => {
          const owner = members.find(m => m.id === dep.owner_id);
          return (
            <button key={dep.id} onClick={() => onOpen(dep.id)}
              className="w-full flex items-center gap-2 text-[10px] text-dos-muted hover:text-dos-text transition-colors text-left py-0.5">
              <ArrowRight size={9} className="shrink-0 text-dos-muted/50" />
              <span className="flex-1 truncate">{dep.title}</span>
              {owner && (
                <span className="shrink-0 text-[9px] px-1.5 py-0.5 rounded bg-dos-surface2 border border-dos-border">
                  {owner.name.split(' ')[0]}
                </span>
              )}
            </button>
          );
        })}
        {dependents.length > 3 && (
          <div className="text-[10px] text-dos-muted pl-3">+{dependents.length - 3} more</div>
        )}
      </div>
    </div>
  );
}

// ── SMART CARD ROUTER ─────────────────────────────────────────────────────────
function SmartCard({ node, members, onOpen, onStatusChange, allNodes, currentUserId, onDecision, okrLink, getNodeProjectId, useDependOnMeIcon = false, projectWorkflowColumns }) {
  if (node.type === 'approval_gate' && node.owner_id === currentUserId) {
    return <ApprovalApproverCard node={node} members={members} onOpen={onOpen} currentUserId={currentUserId} onDecision={onDecision} />;
  }
  return (
    <TaskCard
      node={node}
      members={members}
      onOpen={onOpen}
      onStatusChange={onStatusChange}
      allNodes={allNodes}
      okrLink={okrLink}
      getNodeProjectId={getNodeProjectId}
      useDependOnMeIcon={useDependOnMeIcon}
      projectWorkflowColumns={projectWorkflowColumns}
    />
  );
}

// ── ADD TASK FORM ─────────────────────────────────────────────────────────────
function AddTaskForm({ onSave, onCancel, projects, currentUserId }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [type, setType] = useState('personal');
  const [saving, setSaving] = useState(false);

  async function handleSave(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    const taskData = {
      title: title.trim(),
      description: description.trim() || undefined,
      type: 'internal',
      task_origin: type === 'dependency' && projectId ? 'graph' : 'personal',
      status: 'pending',
      due_date: dueDate || null,
      project_id: projectId || null,
      owner_id: currentUserId,
    };
    try {
      // Persist to backend so it appears in workspace and maps
      const res = await fetchAuthJSON(`${API}/tasks`, {
        method: 'POST',
        body: JSON.stringify(taskData),
      });
      onSave(res.task || res.node || { id: `personal_${Date.now()}`, ...taskData });
    } catch {
      // Fallback to local-only if backend unavailable
      onSave({ id: `personal_${Date.now()}`, ...taskData });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSave} className="bg-dos-surface border border-dos-accent/30 rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-2 mb-1">
        <Plus size={12} className="text-dos-accent" />
        <span className="text-xs font-semibold text-dos-accent">New Task</span>
      </div>
      <input
        autoFocus
        value={title}
        onChange={e => setTitle(e.target.value)}
        placeholder="Task title…"
        className="w-full text-sm bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-dos-text placeholder-dos-muted/50 outline-none focus:border-dos-accent/50 transition-colors"
      />
      <textarea
        value={description}
        onChange={e => setDescription(e.target.value)}
        placeholder="Description (optional)…"
        rows={2}
        className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-dos-text placeholder-dos-muted/50 outline-none focus:border-dos-accent/50 transition-colors resize-none"
      />
      <div className="grid grid-cols-2 gap-2">
        <select value={type} onChange={e => setType(e.target.value)}
          className="text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2 py-2 text-dos-text outline-none focus:border-dos-accent/50">
          <option value="personal">Personal Task</option>
          <option value="dependency">Project task</option>
        </select>
        <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)}
          className="text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2 py-2 text-dos-text outline-none focus:border-dos-accent/50" />
      </div>
      {type === 'dependency' && (
        <select value={projectId} onChange={e => setProjectId(e.target.value)}
          className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2 py-2 text-dos-text outline-none focus:border-dos-accent/50">
          <option value="">Select project (required for dependency tasks)</option>
          {(projects || []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={!title.trim() || saving}
          className="flex-1 text-xs bg-dos-accent text-white rounded-lg py-2 font-medium hover:bg-dos-accent/80 disabled:opacity-40 transition-all">
          {saving ? 'Saving…' : 'Save Task'}
        </button>
        <button type="button" onClick={onCancel}
          className="px-4 text-xs bg-dos-surface2 border border-dos-border text-dos-muted rounded-lg py-2 hover:text-dos-text transition-colors">
          Cancel
        </button>
      </div>
    </form>
  );
}

// ── SECTION HEADER ─────────────────────────────────────────────────────────────
function SectionHeader({ label, count, color = 'text-dos-muted' }) {
  return (
    <div className="flex items-center gap-2 px-1 py-1">
      <span className={`text-[10px] font-bold uppercase tracking-wider ${color}`}>{label}</span>
      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${color} bg-current/10`}>{count}</span>
      <div className="flex-1 h-px bg-dos-border/50" />
    </div>
  );
}

// ── MAIN PAGE ─────────────────────────────────────────────────────────────────
export default function MyTasks() {
  const { data, refetch } = useWorkspaceData();
  const queryClient = useQueryClient();
  const { workspaceRole } = useWorkspacePersona();
  const canApprove =
    hasOrgWideScope(workspaceRole) ||
    workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT ||
    workspaceRole === WORKSPACE_ROLE.PROJECT_MANAGER ||
    workspaceRole === WORKSPACE_ROLE.LEAD;
  const { data: health } = useHealthCheck();
  const { currentUserId, openDrawer } = useApp();
  const [searchParams] = useSearchParams();
  const [typeFilter, setTypeFilter] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [personalTasks, setPersonalTasks] = useState([]);
  const [localStatuses, setLocalStatuses] = useState({});

  const [projectFilter, setProjectFilter] = useState('all');

  // Reset filters when user switches
  useEffect(() => {
    setTypeFilter('all');
    setProjectFilter('all');
  }, [currentUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  const members  = data?.team_members || [];
  const projects = data?.projects || [];
  const okrPlans = data?.okr_plans || [];
  const currentUser = members.find(m => m.id === currentUserId);

  // Find which OKR key result a given node contributes to.
  // Returns null for follow-up nodes — linked KRs are only shown inside the opportunity card.
  function findKRForNode(nodeId) {
    const node = allNodes.find((n) => n.id === nodeId);
    if (node?.follow_up_parent_id) return null;
    for (const plan of okrPlans) {
      for (const obj of (plan.objectives || [])) {
        for (const kr of (obj.key_results || [])) {
          if ((kr.linked_node_ids || []).includes(nodeId)) return { kr, obj, plan };
        }
      }
    }
    return null;
  }

  // Build a node → project lookup from both project.node_ids and node.project_id
  const nodeProjectMap = useMemo(() => {
    const map = {};
    projects.forEach(p => (p.node_ids || []).forEach(nid => { map[nid] = p.id; }));
    return map;
  }, [projects]);

  const getNodeProjectId = (node) => node.project_id || nodeProjectMap[node.id] || null;

  // Build a projectId → workspace workflow columns map so TaskCard can show the
  // correct column label/color for any template (not just engineering).
  const projectWorkflowMap = useMemo(() => {
    const map = {};
    projects.forEach(p => {
      if (p.workspace_workflow_columns) map[p.id] = p.workspace_workflow_columns;
    });
    return map;
  }, [projects]);

  // Scope nodes to the current user's visible projects.
  // A node is visible if it has no project association OR it belongs to a visible project.
  const visibleProjectIds = useMemo(() => new Set(projects.map(p => p.id)), [projects]);
  const nodes = useMemo(() => {
    const all = data?.tasks || [];
    return all.filter(n => {
      const pid = getNodeProjectId(n);
      return !pid || visibleProjectIds.has(pid);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.tasks, visibleProjectIds]);

  // Handle URL param: ?taskId=xxx
  useEffect(() => {
    const targetTaskId = searchParams.get('taskId');
    if (targetTaskId) openDrawer(targetTaskId);
  }, [searchParams, openDrawer]);

  // Merge nodes with personal tasks and apply local status overrides (API nodes take precedence)
  const allNodes = useMemo(() => {
    const seen = new Set();
    return [
      ...nodes.map(n => ({ ...n, status: localStatuses[n.id] || n.status })),
      ...personalTasks,
    ].filter(n => {
      if (seen.has(n.id)) return false;
      seen.add(n.id);
      return true;
    });
  }, [nodes, personalTasks, localStatuses]);

  // ── ACTION INBOX — all my unresolved work ───────────────────────────────────
  // approval_gate: only shows when I'm the APPROVER (owner_id). Requester view not shown here.
  const myActionItems = allNodes.filter(n => {
    if (n.status === 'resolved') return false;
    if (n.parent_node_id) return false; // subtask-nodes belong inside parent ticket, not My Tasks
    return n.owner_id === currentUserId;
  });

  // ── DEPENDENCY SPLIT — who is actively waiting downstream on my work? ────────
  // Use the full task list (not just visible-project nodes) so cross-project
  // downstream tasks (e.g. in projects Ebuka can't see) are still detected.
  const othersDependOn = new Set();
  (data?.tasks || []).forEach(n => {
    if (n.owner_id === currentUserId) return; // skip my own nodes
    if (n.status === 'resolved') return;       // skip resolved others
    (n.depends_on || []).forEach(id => othersDependOn.add(id));
  });

  // Approval items (my approver role — must act)
  const approvalItems = myActionItems.filter(n => n.type === 'approval_gate');

  // Regular work items (non-approval)
  const myWorkItems = myActionItems.filter(n => n.type !== 'approval_gate');

  // Tasks: my work that NOBODY is actively waiting downstream on
  const taskItems = myWorkItems.filter(n => !othersDependOn.has(n.id));

  // Others Depend on Me: my work that IS actively blocking someone else's unresolved next step
  const othersDependOnMeItems = myWorkItems.filter(n => othersDependOn.has(n.id));

  // ── APPLY FILTER TAB ────────────────────────────────────────────────────────
  const typeFiltered = typeFilter === 'approvals'
    ? approvalItems
    : typeFilter === 'tasks'
    ? taskItems
    : typeFilter === 'others_depend'
    ? othersDependOnMeItems
    : myActionItems; // 'all'

  // ── APPLY PROJECT FILTER ─────────────────────────────────────────────────────
  const activeWorkItems = projectFilter === 'all'
    ? typeFiltered
    : typeFiltered.filter(n => getNodeProjectId(n) === projectFilter);

  // Projects that have at least one of the user's action items — for dropdown
  const projectsWithTasks = useMemo(() => {
    const ids = new Set(myActionItems.map(n => getNodeProjectId(n)).filter(Boolean));
    return projects.filter(p => ids.has(p.id));
  }, [myActionItems, projects]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── SORT: section bucket → priority → due date ──────────────────────────────
  const sorted = [...activeWorkItems].sort((a, b) => {
    const pa = sortPriority(a), pb = sortPriority(b);
    if (pa !== pb) return pa - pb;
    const pra = priorityOrder(a), prb = priorityOrder(b);
    if (pra !== prb) return pra - prb;
    return dueDateMs(a) - dueDateMs(b);
  });

  // Section groupings within the current view
  const visibleApprovals   = sorted.filter(n => n.type === 'approval_gate');
  const visibleBlocked     = sorted.filter(n => n.type !== 'approval_gate' && n.status === 'blocked');
  const visibleRemaining   = sorted.filter(n => n.type !== 'approval_gate' && n.status !== 'blocked');

  function refreshAfterMutation() {
    void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
  }

  async function handleStatusChange(nodeId, newWfStatus, blockingReason) {
    // newWfStatus is a workflow_status ID (e.g. 'todo', 'in_progress', 'done')
    // If user lacks approve permission, redirect 'done' → 'ready_for_qa' (pending_approval)
    const effectiveWfStatus = !canApprove && newWfStatus === 'done' ? 'ready_for_qa' : newWfStatus;

    const isPersonal = personalTasks.some((n) => n.id === nodeId);
    if (isPersonal) {
      const WF_TO_CORE_FE = { todo: 'pending', in_progress: 'in_progress', blocked: 'blocked', code_review: 'in_progress', ready_for_qa: 'pending_approval', ready_for_deployment: 'pending_approval', done: 'resolved' };
      setPersonalTasks((prev) =>
        prev.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                workflow_status: effectiveWfStatus,
                status: WF_TO_CORE_FE[effectiveWfStatus] || 'pending',
                ...(effectiveWfStatus === 'blocked' ? { blocking_reason: blockingReason || '' } : {}),
              }
            : n,
        ),
      );
      return;
    }

    const serverNode = (data?.tasks || []).find((n) => n.id === nodeId);
    if (!serverNode) return;

    const body = { workflow_status: effectiveWfStatus, user_id: currentUserId };
    if (effectiveWfStatus === 'blocked') body.blocking_reason = blockingReason || '';

    try {
      await fetchAuthJSON(`${API}/tasks/${nodeId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setLocalStatuses((prev) => {
        const next = { ...prev };
        delete next[nodeId];
        return next;
      });
      refreshAfterMutation();
    } catch (e) {
      console.error('MyTasks status update failed', e);
    }
  }

  function handleAddTask(task) {
    setPersonalTasks(prev => [{ ...task, owner_id: currentUserId }, ...prev]);
    setShowAddForm(false);
    void refetch();
    void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  const hasAssignedApprovals = approvalItems.length > 0;
  const totalActive = myActionItems.length;

  // Workspace-backed projects the user can open in Kanban (same rules as Sidebar → Workspaces)
  const eligibleWorkspaceProjects = useMemo(
    () =>
      projects.filter((p) => {
        if (!p.has_workspace) return false;
        if (p.owner_id === currentUserId) return true;
        const ids = p.workspace_contributor_ids || [];
        return ids.length === 0 || ids.includes(currentUserId);
      }),
    [projects, currentUserId],
  );

  const kanbanProjectId = useMemo(() => {
    if (projectFilter !== 'all') {
      const sel = projects.find((p) => p.id === projectFilter);
      if (sel?.has_workspace) return sel.id;
    }
    if (eligibleWorkspaceProjects.length >= 1) return eligibleWorkspaceProjects[0].id;
    return null;
  }, [projectFilter, projects, eligibleWorkspaceProjects]);

  // Reset to 'all' if selected filter has no items
  useEffect(() => {
    if (typeFilter === 'approvals' && !hasAssignedApprovals) setTypeFilter('all');
    if (typeFilter === 'others_depend' && othersDependOnMeItems.length === 0) setTypeFilter('all');
  }, [typeFilter, hasAssignedApprovals, othersDependOnMeItems.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── COMPLETED items — all resolved tasks owned by current user ────────────
  const completedItems = useMemo(() => {
    return allNodes.filter((n) => n.owner_id === currentUserId && n.status === 'resolved');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allNodes, currentUserId]);

  const TYPE_FILTERS = [
    { key: 'all',           label: 'All' },
    ...(hasAssignedApprovals ? [{ key: 'approvals', label: 'Approvals' }] : []),
    { key: 'tasks',         label: 'Tasks' },
    ...(othersDependOnMeItems.length > 0 ? [{ key: 'others_depend', label: 'Others Depend on Me' }] : []),
    { key: 'completed',     label: `Completed${completedItems.length > 0 ? ` (${completedItems.length})` : ''}` },
  ];
  const useDependOnMeIcon = typeFilter === 'others_depend';
  const isCompletedView = typeFilter === 'completed';

  return (
    <div className="min-h-screen bg-dos-bg">
      <PageHeader
        title="My Tasks"
        subtitle={`Your personal inbox · ${totalActive} action item${totalActive !== 1 ? 's' : ''} · ${currentUser?.name || ''}`}
      >
        <div className="flex flex-wrap items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddForm(v => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-dos-accent text-white text-xs font-medium hover:bg-dos-accent/80 transition-all"
          >
            <Plus size={12} />
            Add Task
          </button>
          <ClockWidget health={health} compact />
        </div>
      </PageHeader>

      {/* Filter bar */}
      <div className="flex items-center gap-2 px-8 py-3 border-b border-dos-border overflow-x-auto">
        <Filter size={12} className="text-dos-muted shrink-0" />
        {TYPE_FILTERS.map(f => (
          <button key={f.key} onClick={() => setTypeFilter(f.key)}
            className={`shrink-0 px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
              typeFilter === f.key
                ? 'bg-dos-accent text-white'
                : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
            }`}>
            {f.label}
          </button>
        ))}

        {/* Project filter dropdown — only shown when there are project-linked tasks */}
        {projectsWithTasks.length > 0 && (
          <>
            <div className="w-px h-4 bg-dos-border shrink-0" />
            <select
              value={projectFilter}
              onChange={e => setProjectFilter(e.target.value)}
              className="shrink-0 pl-2.5 py-1 text-xs font-medium bg-dos-surface2 border border-dos-border rounded-lg text-dos-text max-w-[12rem]"
            >
              <option value="all">All projects</option>
              {projectsWithTasks.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </>
        )}

        <div className="ml-auto flex items-center gap-4 shrink-0">
          {kanbanProjectId && (
            <Link
              to={`/execution/kanban?project_id=${kanbanProjectId}`}
              className="text-xs text-dos-muted hover:text-dos-accent transition-colors flex items-center gap-1"
              title="Open workspace board for this project"
            >
              Workspace tasks <ArrowRight size={10} />
            </Link>
          )}
          <Link to="/workflow/approvals" className="text-xs text-dos-muted hover:text-dos-accent transition-colors flex items-center gap-1">
            All approvals <ArrowRight size={10} />
          </Link>
        </div>
      </div>

      {/* Project task count strip */}
      {projectsWithTasks.length > 0 && !isCompletedView && (
        <div className="flex items-center gap-2 px-8 py-2 border-b border-dos-border/50 overflow-x-auto bg-dos-surface2/30">
          <BarChart2 size={11} className="text-dos-muted shrink-0" />
          {projectsWithTasks.map((p) => {
            const projNodes = myActionItems.filter((n) => getNodeProjectId(n) === p.id);
            const done = allNodes.filter((n) => n.owner_id === currentUserId && n.status === 'resolved' && getNodeProjectId(n) === p.id).length;
            const total = projNodes.length + done;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const isActive = projectFilter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setProjectFilter(isActive ? 'all' : p.id)}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-[10px] font-medium transition-all shrink-0 ${isActive ? 'border-dos-accent/50 bg-dos-accent/10 text-dos-accent' : 'border-dos-border bg-dos-surface text-dos-muted hover:border-dos-accent/30 hover:text-dos-text'}`}
              >
                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: p.color || '#6C5CE7' }} />
                <span className="truncate max-w-[100px]">{p.name}</span>
                <span className="font-mono opacity-70">{projNodes.length} active</span>
                {total > 0 && (
                  <div className="w-12 h-1 bg-dos-surface2 rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-dos-success transition-all" style={{ width: `${pct}%` }} />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main content */}
      <div className="p-6 max-w-3xl space-y-3">
        {showAddForm && (
          <AddTaskForm
            onSave={handleAddTask}
            onCancel={() => setShowAddForm(false)}
            projects={projects}
            currentUserId={currentUserId}
          />
        )}

        {/* Completed view */}
        {isCompletedView ? (
          completedItems.length === 0 ? (
            <div className="text-center py-16 space-y-2">
              <CheckCircle size={32} className="text-dos-success mx-auto opacity-30" />
              <div className="text-sm text-dos-muted">No completed tasks yet.</div>
            </div>
          ) : (
            <div className="space-y-2">
              <SectionHeader label="Completed" count={completedItems.length} color="text-dos-success" />
              {completedItems.map((node) => {
                const projId = getNodeProjectId(node);
                const proj = projects.find((p) => p.id === projId);
                return (
                  <div key={node.id} className="bg-dos-surface border border-dos-border/50 rounded-xl p-3.5 opacity-80">
                    <div className="flex items-start gap-2 mb-1.5">
                      <CheckCircle size={13} className="text-dos-success shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-dos-text line-through opacity-70 truncate">{node.title}</p>
                        {node.description && (
                          <p className="text-[10px] text-dos-muted mt-0.5 line-clamp-2">{node.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-dos-muted pl-5">
                      {proj && <span className="flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: proj.color || '#6C5CE7' }} />{proj.name}</span>}
                      {node.due_date && <span className="flex items-center gap-1"><Calendar size={9} />{node.due_date.slice(0, 10)}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : totalActive === 0 && !showAddForm ? (
          <div className="text-center py-16 space-y-3">
            <CheckCircle size={32} className="text-dos-success mx-auto opacity-40" />
            <div className="text-sm text-dos-muted">Inbox clear — no action items.</div>
            <button onClick={() => setShowAddForm(true)} className="text-xs text-dos-accent hover:underline">
              + Add a new task
            </button>
          </div>
        ) : sorted.length === 0 && !showAddForm ? (
          <div className="text-center py-12 space-y-2">
            <div className="text-sm text-dos-muted">No items in this filter.</div>
          </div>
        ) : (
          <>
            {visibleApprovals.length > 0 && (
              <div className="space-y-2">
                <SectionHeader label="Approvals Requiring Your Decision" count={visibleApprovals.length} color="text-amber-400" />
                {visibleApprovals.map(node => (
                  <SmartCard key={node.id} node={node} members={members} onOpen={openDrawer}
                    onStatusChange={handleStatusChange} allNodes={allNodes} currentUserId={currentUserId} onDecision={refreshAfterMutation} getNodeProjectId={getNodeProjectId}
                    useDependOnMeIcon={othersDependOn.has(node.id)}
                    projectWorkflowColumns={projectWorkflowMap[getNodeProjectId(node)] || null} />
                ))}
              </div>
            )}

            {visibleBlocked.length > 0 && (
              <div className="space-y-2">
                <SectionHeader label="Blocked" count={visibleBlocked.length} color="text-dos-danger" />
                {visibleBlocked.map(node => (
                  <SmartCard key={node.id} node={node} members={members} onOpen={openDrawer}
                    onStatusChange={handleStatusChange} allNodes={allNodes} currentUserId={currentUserId}
                    okrLink={findKRForNode(node.id)} getNodeProjectId={getNodeProjectId}
                    useDependOnMeIcon={othersDependOn.has(node.id)}
                    projectWorkflowColumns={projectWorkflowMap[getNodeProjectId(node)] || null} />
                ))}
              </div>
            )}

            {visibleRemaining.length > 0 && (
              <div className="space-y-2">
                {(visibleApprovals.length > 0 || visibleBlocked.length > 0) && (
                  <SectionHeader label="Your Work" count={visibleRemaining.length} color="text-dos-muted" />
                )}
                {visibleRemaining.map(node => (
                  <SmartCard key={node.id} node={node} members={members} onOpen={openDrawer}
                    onStatusChange={handleStatusChange} allNodes={allNodes} currentUserId={currentUserId}
                    okrLink={findKRForNode(node.id)} getNodeProjectId={getNodeProjectId}
                    useDependOnMeIcon={othersDependOn.has(node.id)}
                    projectWorkflowColumns={projectWorkflowMap[getNodeProjectId(node)] || null} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <AssistantFab />
    </div>
  );
}
