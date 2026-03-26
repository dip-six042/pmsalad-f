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
import React, { useState, useRef, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle, Shield,
  Plus, Lock, ArrowRight, ThumbsUp, ThumbsDown, HelpCircle, GitBranch,
  Filter, Calendar, Video, Users,
} from 'lucide-react';
import { useDummyData, useHealthCheck } from '../data/useDummyData';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/SharedComponents';
import ClockWidget from '../components/ClockWidget';
import { fetchAuthJSON, API } from '../lib/apiClient';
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
  { key: 'pending',          label: 'Open',             color: 'text-dos-muted' },
  { key: 'in_progress',      label: 'In Progress',      color: 'text-dos-blue' },
  { key: 'blocked',          label: 'Blocked',           color: 'text-dos-danger' },
  { key: 'resolved',         label: 'Done',              color: 'text-dos-success' },
  { key: 'pending_approval', label: 'Pending Approval',  color: 'text-dos-warning' },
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
  pending:     { color: 'text-dos-muted',   bg: 'bg-dos-muted/10',   border: 'border-dos-muted/30',   label: 'Open' },
};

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
  const statusCfg = STATUS_CFG[node.status] || STATUS_CFG.pending;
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
             days === 0 ? 'Due today' : node.due_date}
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
              current={node.status}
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
        {node.due_date && <span>Due {node.due_date}</span>}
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
      status: 'pending',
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
  const { data: health } = useHealthCheck();
  const { currentUserId, openDrawer } = useApp();
  const [searchParams] = useSearchParams();
  const [typeFilter, setTypeFilter] = useState('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [personalTasks, setPersonalTasks] = useState([]);
  const [localStatuses, setLocalStatuses] = useState({});

  const nodes = data?.nodes || [];
  const members = data?.team_members || [];
  const projects = data?.projects || [];
  const currentUser = members.find(m => m.id === currentUserId);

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

  // ── ACTION INBOX QUERY ──────────────────────────────────────────────────────
  const myActionItems = allNodes.filter(n => {
    if (n.status === 'resolved') return false;
    if (n.type === 'approval_gate') {
      return n.owner_id === currentUserId;
    }
    return n.owner_id === currentUserId;
  });

  // Apply type filter
  const typeFiltered = typeFilter === 'all' ? myActionItems
    : typeFilter === 'approvals' ? myActionItems.filter(n => n.type === 'approval_gate')
    : typeFilter === 'tasks' ? myActionItems.filter(n => n.type === 'internal' || n.task_origin === 'personal')
    : myActionItems.filter(n => n.type === 'external');

  // ── SORT: priority then due date ────────────────────────────────────────────
  const sorted = [...typeFiltered].sort((a, b) => {
    const pa = sortPriority(a), pb = sortPriority(b);
    if (pa !== pb) return pa - pb;
    return dueDateMs(a) - dueDateMs(b);
  });

  const approvalItems  = sorted.filter(n => n.type === 'approval_gate');
  const blockedItems   = sorted.filter(n => n.type !== 'approval_gate' && n.status === 'blocked');
  const remainingItems = sorted.filter(n => n.type !== 'approval_gate' && n.status !== 'blocked');

  function handleStatusChange(nodeId, newStatus) {
    setLocalStatuses(prev => ({ ...prev, [nodeId]: newStatus }));
  }

  function handleAddTask(task) {
    setPersonalTasks(prev => [{ ...task, owner_id: currentUserId }, ...prev]);
    setShowAddForm(false);
  }

  const totalActive = typeFiltered.length;
  const hasAssignedApprovals = myActionItems.some(n => n.type === 'approval_gate');

  useEffect(() => {
    if (typeFilter === 'approvals' && !hasAssignedApprovals) {
      setTypeFilter('all');
    }
  }, [typeFilter, hasAssignedApprovals]);

  const TYPE_FILTERS = [
    { key: 'all',          label: 'All' },
    ...(hasAssignedApprovals ? [{ key: 'approvals', label: 'Approvals' }] : []),
    { key: 'tasks',        label: 'Tasks' },
    { key: 'dependencies', label: 'Others Depend on Me' },
  ];

  return (
    <div className="min-h-screen bg-dos-bg">
      <PageHeader
        title="My Tasks"
        subtitle={`${totalActive} action item${totalActive !== 1 ? 's' : ''} · ${currentUser?.name || ''}`}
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
        ) : (
          <>
            {approvalItems.length > 0 && (
              <div className="space-y-2">
                <SectionHeader label="Approvals Requiring Your Decision" count={approvalItems.length} color="text-amber-400" />
                {approvalItems.map(node => (
                  <SmartCard key={node.id} node={node} members={members} onOpen={openDrawer}
                    onStatusChange={handleStatusChange} allNodes={allNodes} currentUserId={currentUserId} onDecision={refetch} />
                ))}
              </div>
            )}

            {blockedItems.length > 0 && (
              <div className="space-y-2">
                <SectionHeader label="Blocked" count={blockedItems.length} color="text-dos-danger" />
                {blockedItems.map(node => (
                  <SmartCard key={node.id} node={node} members={members} onOpen={openDrawer}
                    onStatusChange={handleStatusChange} allNodes={allNodes} currentUserId={currentUserId} />
                ))}
              </div>
            )}

            {remainingItems.length > 0 && (
              <div className="space-y-2">
                {(approvalItems.length > 0 || blockedItems.length > 0) && (
                  <SectionHeader label="Your Work" count={remainingItems.length} color="text-dos-muted" />
                )}
                {remainingItems.map(node => (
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
