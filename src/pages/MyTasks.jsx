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
  CheckCircle, Shield,
  Plus, Lock, ArrowRight, ThumbsUp, ThumbsDown, HelpCircle, GitBranch,
  Filter, Calendar, Video, Users, ChevronDown,
} from 'lucide-react';
import { useDummyData, useHealthCheck } from '../data/useDummyData';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/SharedComponents';
import ClockWidget from '../components/ClockWidget';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { useQueryClient } from '@tanstack/react-query';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { WORKSPACE_ROLE, hasOrgWideScope } from '../lib/workspaceRole';
import AssistantFab from '../components/AssistantFab';

const TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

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

// ── STATUS CHANGE POPOVER ─────────────────────────────────────────────────────
const STATUSES = [
  { key: 'in_progress', label: 'In Progress', color: 'text-dos-blue' },
  { key: 'blocked',     label: 'Blocked',     color: 'text-dos-danger' },
  { key: 'resolved',    label: 'Done',        color: 'text-dos-success' },
];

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
        placeholder="Describe the blocker or link to another node…"
        className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-dos-text placeholder-dos-muted/50 outline-none resize-none"
        rows={3}
      />
      <div className="flex gap-1.5">
        <button onClick={() => onSelect('blocked', blockingReason)}
          className="flex-1 text-xs bg-dos-danger/20 text-dos-danger border border-dos-danger/30 rounded-lg py-1.5 hover:bg-dos-danger/30 transition-colors">
          Mark Blocked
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
      <div className="text-xs font-medium text-dos-success">Mark this as resolved?</div>
      <div className="flex gap-1.5">
        <button onClick={() => onSelect('resolved')}
          className="flex-1 text-xs bg-dos-success/20 text-dos-success border border-dos-success/30 rounded-lg py-1.5 hover:bg-dos-success/30 transition-colors">
          Yes, resolved
        </button>
        <button onClick={onClose}
          className="flex-1 text-xs bg-dos-surface2 border border-dos-border text-dos-muted rounded-lg py-1.5 hover:text-dos-text transition-colors">
          Not yet
        </button>
      </div>
    </div>
  );

  return (
    <div ref={ref} className="absolute top-full right-0 mt-1 w-44 bg-dos-surface border border-dos-border rounded-xl shadow-xl z-50 py-1 overflow-hidden">
      {STATUSES.map(s => (
        <button key={s.key}
          onClick={() => {
            if (s.key === 'blocked') { setStep('blocker'); return; }
            if (s.key === 'resolved') { setStep('confirm_resolve'); return; }
            onSelect(s.key);
          }}
          className={`w-full text-left px-3 py-2 text-xs hover:bg-dos-surface2 transition-colors ${
            s.key === current ? 'font-semibold ' + s.color : 'text-dos-muted'
          }`}
        >
          {s.key === current && '✓ '}{s.label}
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

const STATUS_CFG = {
  blocked:     { color: 'text-dos-danger',  bg: 'bg-dos-danger/10',  border: 'border-dos-danger/30',  label: 'Blocked' },
  in_progress: { color: 'text-dos-blue',    bg: 'bg-dos-blue/10',    border: 'border-dos-blue/30',    label: 'In Progress' },
  resolved:         { color: 'text-dos-success', bg: 'bg-dos-success/10',  border: 'border-dos-success/30',  label: 'Done' },
  pending_approval: { color: 'text-dos-warning', bg: 'bg-dos-warning/10',  border: 'border-dos-warning/30',  label: 'Pending Approval' },
};

function taskStatusKey(status) {
  return status === 'pending' ? 'in_progress' : status;
}

// ── URGENCY INDICATOR ─────────────────────────────────────────────────────────
function UrgencyChip({ node }) {
  const days = daysFromNow(node);
  if (node.status === 'blocked') {
    return (
      <span className="flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-md border text-dos-muted border-dos-muted/30 bg-dos-muted/10">
        <Lock size={8} /> Blocked
      </span>
    );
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

// ── REGULAR TASK CARD ─────────────────────────────────────────────────────────
function TaskCard({ node, members, onOpen, onStatusChange, allNodes }) {
  const [statusOpen, setStatusOpen] = useState(false);
  const statusRef = useRef(null);
  const typeCfg = TYPE_COLORS[node.task_origin === 'personal' ? 'personal' : node.type] || TYPE_COLORS.internal;
  const statusCfg = STATUS_CFG[taskStatusKey(node.status)] || STATUS_CFG.in_progress;
  const owner = members.find(m => m.id === node.owner_id);
  const days = daysFromNow(node);

  const blockedByNodes = node.status === 'blocked'
    ? (node.depends_on || []).map(id => allNodes.find(n => n.id === id)).filter(Boolean)
    : [];

  return (
    <div className="group bg-dos-surface border border-dos-border rounded-xl p-3.5 hover:border-dos-border/80 hover:bg-dos-surface2/30 transition-all">
      <div className="flex items-start gap-2 mb-2">
        <span className={`flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0 ${typeCfg.color} ${typeCfg.bg} ${typeCfg.border}`}>
          {typeCfg.icon ? <typeCfg.icon size={10} /> : typeCfg.label}
        </span>
        <button onClick={() => onOpen(node.id)}
          className="flex-1 min-w-0 text-left text-xs font-medium text-dos-text hover:text-dos-accent transition-colors leading-snug">
          {node.title}
        </button>
        <UrgencyChip node={node} />
      </div>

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
          <div className="w-5 h-5 rounded-full bg-dos-accent/20 border border-dos-accent/30 flex items-center justify-center text-[8px] font-bold text-dos-accent shrink-0">
            {owner.name.split(' ').map(p => p[0]).join('').slice(0, 2)}
          </div>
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
        <div className="relative" ref={statusRef}>
          <button
            onClick={e => { e.stopPropagation(); setStatusOpen(v => !v); }}
            className={`text-[10px] font-medium px-2 py-0.5 rounded-md border transition-all hover:brightness-110 ${statusCfg.color} ${statusCfg.bg} ${statusCfg.border}`}
          >
            {statusCfg.label}
          </button>
          {statusOpen && (
            <StatusPopover
              current={taskStatusKey(node.status)}
              onSelect={(s, reason) => { onStatusChange(node.id, s, reason); setStatusOpen(false); }}
              onClose={() => setStatusOpen(false)}
            />
          )}
        </div>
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
        <span className="text-[9px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded-md">
          Approval Required From You
        </span>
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
        <GitBranch size={11} className="text-violet-400 shrink-0" />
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
function SmartCard({ node, members, onOpen, onStatusChange, allNodes, currentUserId, onDecision }) {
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
    />
  );
}

// ── ADD TASK FORM ─────────────────────────────────────────────────────────────
function AddTaskForm({ onSave, onCancel, projects }) {
  const [title, setTitle] = useState('');
  const [projectId, setProjectId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [type, setType] = useState('personal');

  function handleSave(e) {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({
      id: `personal_${Date.now()}`,
      title: title.trim(),
      type: 'internal',
      task_origin: type === 'dependency' && projectId ? 'graph' : 'personal',
      status: 'in_progress',
      due_date: dueDate || null,
      project_id: projectId || null,
    });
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
          <option value="">Select project (required for dependency nodes)</option>
          {(projects || []).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={!title.trim()}
          className="flex-1 text-xs bg-dos-accent text-white rounded-lg py-2 font-medium hover:bg-dos-accent/80 disabled:opacity-40 transition-all">
          Save Task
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
  const { data, refetch } = useDummyData();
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

  const members = data?.team_members || [];
  const projects = data?.projects || [];
  const currentUser = members.find(m => m.id === currentUserId);

  // Build a node → project lookup from both project.node_ids and node.project_id
  const nodeProjectMap = useMemo(() => {
    const map = {};
    projects.forEach(p => (p.node_ids || []).forEach(nid => { map[nid] = p.id; }));
    return map;
  }, [projects]);

  const getNodeProjectId = (node) => node.project_id || nodeProjectMap[node.id] || null;

  // Scope nodes to the current user's visible projects.
  // A node is visible if it has no project association OR it belongs to a visible project.
  const visibleProjectIds = useMemo(() => new Set(projects.map(p => p.id)), [projects]);
  const nodes = useMemo(() => {
    const all = data?.nodes || [];
    return all.filter(n => {
      const pid = getNodeProjectId(n);
      return !pid || visibleProjectIds.has(pid);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.nodes, visibleProjectIds]);

  // Handle URL param: ?taskId=xxx
  useEffect(() => {
    const targetTaskId = searchParams.get('taskId');
    if (targetTaskId) openDrawer(targetTaskId);
  }, [searchParams, openDrawer]);

  // Merge nodes with personal tasks and apply local status overrides
  const allNodes = [
    ...nodes.map(n => ({ ...n, status: localStatuses[n.id] || n.status })),
    ...personalTasks,
  ];

  // ── ACTION INBOX — all my unresolved work ───────────────────────────────────
  // approval_gate: only shows when I'm the APPROVER (owner_id). Requester view not shown here.
  const myActionItems = allNodes.filter(n => {
    if (n.status === 'resolved') return false;
    return n.owner_id === currentUserId;
  });

  // ── DEPENDENCY SPLIT — who is actively waiting downstream on my work? ────────
  // Build set of node IDs that other people's unresolved nodes depend_on
  const othersDependOn = new Set();
  allNodes.forEach(n => {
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

  // ── SORT: priority then due date ────────────────────────────────────────────
  const sorted = [...activeWorkItems].sort((a, b) => {
    const pa = sortPriority(a), pb = sortPriority(b);
    if (pa !== pb) return pa - pb;
    return dueDateMs(a) - dueDateMs(b);
  });

  // Section groupings within the current view
  const visibleApprovals   = sorted.filter(n => n.type === 'approval_gate');
  const visibleBlocked     = sorted.filter(n => n.type !== 'approval_gate' && n.status === 'blocked');
  const visibleRemaining   = sorted.filter(n => n.type !== 'approval_gate' && n.status !== 'blocked');

  async function handleStatusChange(nodeId, newStatus, blockingReason) {
    const isPersonal = personalTasks.some((n) => n.id === nodeId);
    if (isPersonal) {
      const effective =
        !canApprove && newStatus === 'resolved' ? 'pending_approval' : newStatus;
      setPersonalTasks((prev) =>
        prev.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                status: effective,
                ...(newStatus === 'blocked' ? { blocking_reason: blockingReason || '' } : {}),
              }
            : n,
        ),
      );
      return;
    }

    const serverNode = (data?.nodes || []).find((n) => n.id === nodeId);
    if (!serverNode) return;

    const effectiveStatus =
      !canApprove && newStatus === 'resolved' ? 'pending_approval' : newStatus;
    const body = { status: effectiveStatus, user_id: currentUserId };
    if (newStatus === 'blocked') body.blocking_reason = blockingReason || '';

    try {
      await fetchAuthJSON(`${API}/nodes/${nodeId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      setLocalStatuses((prev) => {
        const next = { ...prev };
        delete next[nodeId];
        return next;
      });
      await queryClient.refetchQueries({ queryKey: ['bootstrap'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    } catch (e) {
      console.error('MyTasks status update failed', e);
    }
  }

  function handleAddTask(task) {
    setPersonalTasks(prev => [{ ...task, owner_id: currentUserId }, ...prev]);
    setShowAddForm(false);
  }

  const hasAssignedApprovals = approvalItems.length > 0;
  const totalActive = myActionItems.length;

  // Reset to 'all' if selected filter has no items
  useEffect(() => {
    if (typeFilter === 'approvals' && !hasAssignedApprovals) setTypeFilter('all');
    if (typeFilter === 'others_depend' && othersDependOnMeItems.length === 0) setTypeFilter('all');
  }, [typeFilter, hasAssignedApprovals, othersDependOnMeItems.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const TYPE_FILTERS = [
    { key: 'all',           label: 'All' },
    ...(hasAssignedApprovals ? [{ key: 'approvals', label: 'Approvals' }] : []),
    { key: 'tasks',         label: 'Tasks' },
    ...(othersDependOnMeItems.length > 0 ? [{ key: 'others_depend', label: 'Others Depend on Me' }] : []),
  ];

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
            <div className="relative shrink-0">
              <select
                value={projectFilter}
                onChange={e => setProjectFilter(e.target.value)}
                className="appearance-none pl-2.5 pr-7 py-1 text-xs font-medium bg-dos-surface2 border border-dos-border rounded-lg text-dos-text focus:outline-none focus:border-dos-accent hover:border-dos-muted transition-all cursor-pointer"
              >
                <option value="all">All projects</option>
                {projectsWithTasks.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <ChevronDown size={10} className="absolute right-2 top-1/2 -translate-y-1/2 text-dos-muted pointer-events-none" />
            </div>
          </>
        )}

        <div className="ml-auto shrink-0">
          <Link to="/workflow/approvals" className="text-xs text-dos-muted hover:text-dos-accent transition-colors flex items-center gap-1">
            All approvals <ArrowRight size={10} />
          </Link>
        </div>
      </div>

      {/* Main content */}
      <div className="p-6 max-w-3xl space-y-3">
        {showAddForm && (
          <AddTaskForm
            onSave={handleAddTask}
            onCancel={() => setShowAddForm(false)}
            projects={projects}
          />
        )}

        {totalActive === 0 && !showAddForm ? (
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
                    onStatusChange={handleStatusChange} allNodes={allNodes} currentUserId={currentUserId} onDecision={refetch} />
                ))}
              </div>
            )}

            {visibleBlocked.length > 0 && (
              <div className="space-y-2">
                <SectionHeader label="Blocked" count={visibleBlocked.length} color="text-dos-danger" />
                {visibleBlocked.map(node => (
                  <SmartCard key={node.id} node={node} members={members} onOpen={openDrawer}
                    onStatusChange={handleStatusChange} allNodes={allNodes} currentUserId={currentUserId} />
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
                    onStatusChange={handleStatusChange} allNodes={allNodes} currentUserId={currentUserId} />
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
