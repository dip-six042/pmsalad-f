import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Clock, CheckCircle, XCircle, ChevronDown, ChevronUp, FileText, RotateCcw } from 'lucide-react';
import { useDummyData, API } from '../data/useDummyData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/SharedComponents';
import ApprovalDocWorkflow from '../components/ApprovalDocWorkflow';
import { PERSONA } from '../lib/workspaceRole';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';

function deptMatches(a, b) {
  const x = String(a || '').trim().toLowerCase();
  const y = String(b || '').trim().toLowerCase();
  return x.length > 0 && y.length > 0 && x === y;
}

/** Employee "Done" sets nodes to pending_approval — surface those to HOD / super admin / submitter. */
function completionReviewQueue(nodes, members, currentUserId, persona) {
  const pending = nodes.filter((n) => n.status === 'pending_approval');
  const me = members.find((m) => m.id === currentUserId);
  if (persona === PERSONA.SUPER_ADMIN) return pending;
  if (persona === PERSONA.DEPT_HEAD) {
    return pending.filter((n) => {
      const owner = members.find((m) => m.id === n.owner_id);
      return deptMatches(me?.department, owner?.department);
    });
  }
  return pending.filter((n) => n.owner_id === currentUserId);
}

// Stage config
const STAGE_CONFIG = {
  requested:                { label: 'Requested',           color: 'text-dos-muted',   step: 0 },
  docs_required:            { label: 'Docs Required',       color: 'text-dos-warning', step: 1 },
  awaiting_submitter_update:{ label: 'Awaiting Update',     color: 'text-dos-warning', step: 2 },
  submitted_for_review:     { label: 'Under Review',        color: 'text-dos-blue',    step: 3 },
  changes_requested:        { label: 'Changes Requested',   color: 'text-dos-danger',  step: 4 },
  ready_for_signoff:        { label: 'Ready for Sign-off',  color: 'text-dos-success', step: 5 },
  approved:                 { label: 'Approved',            color: 'text-dos-success', step: 6 },
  rejected:                 { label: 'Rejected',            color: 'text-dos-danger',  step: 6 },
  expired:                  { label: 'Expired',             color: 'text-dos-muted',   step: 6 },
};

const TERMINAL_STAGES = ['approved','rejected','expired'];

// The stage progress bar — shows the 6 active stages as steps
function StageProgress({ stage }) {
  const steps = ['requested','docs_required','awaiting_submitter_update','submitted_for_review','ready_for_signoff','approved'];
  const currentStep = STAGE_CONFIG[stage]?.step ?? 0;
  const isTerminal = TERMINAL_STAGES.includes(stage);

  return (
    <div className="flex items-center gap-0.5 my-2">
      {steps.map((s, i) => {
        const active = isTerminal ? (stage === 'approved' ? i <= 5 : false) : i <= currentStep;
        const isCurrent = !isTerminal && i === currentStep;
        let barClass = 'bg-dos-surface2';
        if (stage === 'rejected') {
          barClass = i === 0 ? 'bg-dos-danger' : 'bg-dos-surface2';
        } else if (stage === 'expired') {
          barClass = 'bg-dos-muted/30';
        } else if (stage === 'approved') {
          barClass = i <= 5 ? 'bg-dos-success' : 'bg-dos-surface2';
        } else if (active) {
          barClass = isCurrent ? 'bg-violet-600' : 'bg-violet-400';
        }
        return (
          <React.Fragment key={s}>
            <div className={`h-1 flex-1 rounded-full transition-all duration-300 ${barClass}`} />
          </React.Fragment>
        );
      })}
    </div>
  );
}

function ApprovalCard({ node, members, currentUserId, persona, onDecision }) {
  const [expanded, setExpanded] = useState(false);
  const [completionBusy, setCompletionBusy] = useState('');
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: workflowData } = useQuery({
    queryKey: ['approval-workflow', node.id],
    queryFn: () => fetchAuthJSON(`${API}/approvals/${node.id}/workflow?requesting_user=${currentUserId}`),
  });

  const workflow = workflowData?.workflow;
  const documents = workflowData?.documents || [];
  const auditEvents = workflowData?.audit_events || [];

  const currentMember = members.find((m) => m.id === currentUserId);
  const requester = members.find((m) => m.id === node.owner_id);
  const approver = workflow?.approver_id ? members.find((m) => m.id === workflow.approver_id) : null;
  const isOverdue = node.status !== 'resolved' && new Date(node.due_date) < new Date();
  const stage = workflow?.stage || 'requested';
  const isTerminal = TERMINAL_STAGES.includes(stage);
  const stageCfg = STAGE_CONFIG[stage] || STAGE_CONFIG.requested;

  const isCompletionReview = node.status === 'pending_approval';
  const canActOnCompletion =
    isCompletionReview &&
    (persona === PERSONA.SUPER_ADMIN ||
      (persona === PERSONA.DEPT_HEAD && deptMatches(currentMember?.department, requester?.department)));
  const employeeAwaitingHod =
    isCompletionReview && node.owner_id === currentUserId && !canActOnCompletion;

  const isApprover = workflow?.approver_id
    ? workflow.approver_id === currentUserId
    : ['Owner', 'Admin'].includes(currentMember?.rbac_tier);

  const hasDocRequiredFromMe = workflow?.required_documents?.some((rd) => rd.required_from === currentUserId);
  const docWorkflowAction =
    (isApprover && ['submitted_for_review', 'ready_for_signoff'].includes(stage)) ||
    (!isApprover && hasDocRequiredFromMe && ['docs_required', 'awaiting_submitter_update', 'changes_requested'].includes(stage));
  const myActionNeeded = docWorkflowAction || canActOnCompletion;

  const hasDocWorkflow = workflow?.required_documents?.length > 0 || documents.length > 0;
  const completionOnly = isCompletionReview && !hasDocWorkflow;

  async function patchNodeStatus(status) {
    setCompletionBusy(status === 'resolved' ? 'approve' : 'back');
    try {
      await fetchAuthJSON(`${API}/nodes/${node.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await queryClient.refetchQueries({ queryKey: ['bootstrap'] });
      await queryClient.invalidateQueries({ queryKey: ['approval-workflow', node.id] });
      onDecision?.();
      navigate('/execution/map');
    } finally {
      setCompletionBusy('');
    }
  }

  const completionStageLabel = canActOnCompletion
    ? 'Completion review'
    : employeeAwaitingHod
      ? 'Awaiting department head'
      : 'Completion review';
  const completionStageColor = canActOnCompletion ? 'text-dos-warning' : employeeAwaitingHod ? 'text-dos-muted' : 'text-dos-warning';

  return (
    <div className={`card transition-all ${
      stage === 'approved' ? 'border-dos-success/30' :
      stage === 'rejected' || stage === 'expired' ? 'border-dos-danger/20' :
      stage === 'ready_for_signoff' ? 'border-dos-success/40' :
      stage === 'changes_requested' ? 'border-dos-danger/30' :
      canActOnCompletion ? 'border-dos-warning/40' :
      myActionNeeded ? 'border-dos-warning/40' :
      'border-dos-border'
    }`}>
      {/* Card header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            {stage === 'approved' && <CheckCircle size={13} className="text-dos-success" />}
            {stage === 'rejected' && <XCircle size={13} className="text-dos-danger" />}
            {!isTerminal && <Clock size={13} className={myActionNeeded ? 'text-dos-warning' : 'text-dos-muted'} />}
            <span className="text-xs font-semibold text-dos-text">{node.title}</span>
            {isOverdue && !isTerminal && (
              <span className="text-[9px] text-dos-danger bg-dos-danger/10 border border-dos-danger/20 px-1.5 py-0.5 rounded-md font-bold">OVERDUE</span>
            )}
            {myActionNeeded && (
              <span className="text-[9px] text-dos-warning bg-dos-warning/10 border border-dos-warning/20 px-1.5 py-0.5 rounded-md font-bold">
                {isApprover ? 'REVIEW NEEDED' : 'ACTION NEEDED'}
              </span>
            )}
            {completionOnly && (
              <span className="text-[9px] text-dos-warning bg-dos-warning/10 border border-dos-warning/25 px-1.5 py-0.5 rounded-md font-bold">
                Task completion
              </span>
            )}
            {hasDocWorkflow && !myActionNeeded && (
              <span className="text-[9px] text-dos-accent bg-dos-accent/10 border border-dos-accent/20 px-1.5 py-0.5 rounded-md flex items-center gap-0.5">
                <FileText size={8} /> Doc workflow
              </span>
            )}
          </div>

          <div className="text-xs text-dos-muted mb-2">{node.phase} · {node.type} · Due {node.due_date}</div>

          {/* Stage progress — skip generic bar for completion-only queue items */}
          {workflow && !completionOnly && <StageProgress stage={stage} />}
          {completionOnly && (
            <div className="text-[11px] text-dos-muted mb-2">
              A team member marked this task done. Confirm completion or send it back to in progress.
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-bold ${completionOnly ? completionStageColor : stageCfg.color}`}>
              {completionOnly ? completionStageLabel : stageCfg.label}
            </span>
            <div className="flex items-center gap-2 text-xs text-dos-muted">
              {requester && <span>Req: <span className="text-dos-text">{requester.name}</span></span>}
              {approver && <span>· Approver: <span className="text-dos-text">{approver.name}</span></span>}
            </div>
          </div>
        </div>

        {/* Expand toggle */}
        <button
          onClick={() => setExpanded(!expanded)}
          className={`w-7 h-7 flex items-center justify-center rounded-lg border text-dos-muted hover:text-dos-text transition-all shrink-0 ${
            myActionNeeded ? 'bg-dos-warning/10 border-dos-warning/30' : 'bg-dos-surface2 border-dos-border'
          }`}
        >
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {canActOnCompletion && (
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            onClick={() => patchNodeStatus('resolved')}
            disabled={!!completionBusy}
            className="text-xs px-3 py-2 rounded-lg bg-dos-success/15 border border-dos-success/35 text-dos-success font-medium hover:bg-dos-success/25 transition-all disabled:opacity-50 flex items-center gap-1.5"
          >
            <CheckCircle size={13} />
            {completionBusy === 'approve' ? 'Saving…' : 'Approve (mark done)'}
          </button>
          <button
            type="button"
            onClick={() => patchNodeStatus('in_progress')}
            disabled={!!completionBusy}
            className="text-xs px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-text font-medium hover:border-dos-muted transition-all disabled:opacity-50 flex items-center gap-1.5"
          >
            <RotateCcw size={13} />
            {completionBusy === 'back' ? 'Saving…' : 'Send back'}
          </button>
        </div>
      )}

      {/* Expanded document workflow */}
      {expanded && hasDocWorkflow && (
        <div className="mt-4 pt-4 border-t border-dos-border">
          <ApprovalDocWorkflow
            nodeId={node.id}
            workflow={workflow}
            documents={documents}
            auditEvents={auditEvents}
            members={members}
            currentUserId={currentUserId}
            onUpdate={() => queryClient.invalidateQueries({ queryKey: ['approval-workflow', node.id] })}
            onDecision={onDecision}
          />
        </div>
      )}
      {expanded && !hasDocWorkflow && completionOnly && (
        <div className="mt-4 pt-4 border-t border-dos-border text-xs text-dos-muted">
          No document workflow on this item — use the buttons above to approve completion or send the task back.
        </div>
      )}

      {/* Terminal decision display */}
      {isTerminal && workflow && !completionOnly && (
        <div className={`mt-3 pt-3 border-t border-dos-border text-xs ${stage === 'approved' ? 'text-dos-success' : 'text-dos-danger'}`}>
          {stage === 'approved' ? '✓ Approved' : stage === 'rejected' ? '✗ Rejected' : '⏱ Expired'}
          {workflow.decided_by && ` · ${members.find(m=>m.id===workflow.decided_by)?.name || workflow.decided_by}`}
          {workflow.decided_at && ` · ${new Date(workflow.decided_at).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' })}`}
          {workflow.decision_reason && <div className="text-dos-muted mt-0.5">{workflow.decision_reason}</div>}
        </div>
      )}
    </div>
  );
}

export default function Approvals() {
  const { data, refetch } = useDummyData();
  const { currentUserId } = useApp();
  const { persona } = useWorkspacePersona();
  const [tab, setTab] = useState('pending');

  const nodes = data?.nodes || [];
  const members = data?.team_members || [];

  const gateLikeNodes = nodes.filter((n) =>
    n.type === 'approval_gate' || n.type === 'approval_need' || n.status === 'blocked'
  );

  const myCompletionReviews = completionReviewQueue(nodes, members, currentUserId, persona);

  const mergeById = (lists) => {
    const seen = new Set();
    const out = [];
    for (const list of lists) {
      for (const n of list) {
        if (seen.has(n.id)) continue;
        seen.add(n.id);
        out.push(n);
      }
    }
    return out;
  };

  const pendingGate = gateLikeNodes.filter((n) => n.status !== 'resolved');
  const pending = mergeById([myCompletionReviews, pendingGate]);

  const decided = gateLikeNodes.filter((n) => n.status === 'resolved');

  return (
    <div className="min-h-screen bg-dos-bg w-full max-w-none min-w-0">
      <PageHeader
        title="Approvals"
        subtitle="Document workflows, gates, and employee completion reviews for your department"
      >
        <div className="flex gap-1 bg-dos-surface2 rounded-lg p-0.5">
          <button
            onClick={() => setTab('pending')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all flex items-center gap-1.5 ${tab === 'pending' ? 'bg-dos-warning/20 text-dos-warning' : 'text-dos-muted hover:text-dos-text'}`}
          >
            <Clock size={11} /> Active ({pending.length})
          </button>
          <button
            onClick={() => setTab('decided')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${tab === 'decided' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
          >
            Completed ({decided.length})
          </button>
        </div>
      </PageHeader>

      <div className="p-6 lg:p-8 w-full max-w-none min-w-0">
        {(tab === 'pending' ? pending : decided).length === 0 ? (
          <div className="card text-center py-16">
            {tab === 'pending' ? (
              <>
                <CheckCircle size={32} className="text-dos-success mx-auto mb-3 opacity-40" />
                <div className="text-sm text-dos-muted">No active approvals</div>
              </>
            ) : (
              <div className="text-sm text-dos-muted">No completed approvals yet</div>
            )}
          </div>
        ) : (
          <div className="space-y-4 w-full max-w-none min-w-0">
            {(tab === 'pending' ? pending : decided).map((node) => (
              <ApprovalCard
                key={node.id}
                node={node}
                members={members}
                currentUserId={currentUserId}
                persona={persona}
                onDecision={refetch}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
