import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Clock, CheckCircle, XCircle, ChevronDown, ChevronUp, FileText, RotateCcw, Filter, ExternalLink } from 'lucide-react';
import { useWorkspaceData, API, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/SharedComponents';
import ApprovalDocWorkflow from '../components/ApprovalDocWorkflow';
import LogoActionOverlay from '../components/LogoActionOverlay';
import { WORKSPACE_ROLE, hasOrgWideScope } from '../lib/workspaceRole';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { useWorkspaceViewScope, useLeadershipCapabilities, deptMatches } from '../hooks/useWorkspaceScope';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';

/** Task "Done" → pending_approval — surface to org roles, HoD (dept), or submitter. */
function completionReviewQueue(nodes, members, currentUserId, workspaceRole) {
  const pending = nodes.filter((n) => n.status === 'pending_approval');
  const me = members.find((m) => m.id === currentUserId);
  if (hasOrgWideScope(workspaceRole)) return pending;
  if (
    workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT ||
    workspaceRole === WORKSPACE_ROLE.PROJECT_MANAGER ||
    workspaceRole === WORKSPACE_ROLE.LEAD
  ) {
    return pending.filter((n) => {
      const owner = members.find((m) => m.id === n.owner_id);
      return deptMatches(me?.department, owner?.department);
    });
  }
  return pending.filter((n) => n.owner_id === currentUserId);
}

function completionReviewQueueDepartmentOnly(nodes, members, currentUserId) {
  const me = members.find((m) => m.id === currentUserId);
  return nodes
    .filter((n) => n.status === 'pending_approval')
    .filter((n) => {
      const owner = members.find((m) => m.id === n.owner_id);
      return deptMatches(me?.department, owner?.department);
    });
}

function gatesInDepartment(gateLikeNodes, members, currentUserId) {
  const me = members.find((m) => m.id === currentUserId);
  return gateLikeNodes.filter((n) => {
    const owner = members.find((m) => m.id === n.owner_id);
    return deptMatches(me?.department, owner?.department);
  });
}

/** Broad (department / org) queues: hide gates where *you* are the named approver — those stay under My workspace only. */
function excludeGatesWhereIAmApprover(gateNodes, currentUserId) {
  return gateNodes.filter((n) => n.owner_id !== currentUserId);
}

function isDeptLeaderWorkspaceRole(workspaceRole) {
  return (
    workspaceRole === WORKSPACE_ROLE.HEAD_OF_DEPARTMENT ||
    workspaceRole === WORKSPACE_ROLE.PROJECT_MANAGER ||
    workspaceRole === WORKSPACE_ROLE.LEAD
  );
}

/** My workspace: gates you must approve or you requested — not “every gate in my department”. */
function gateMatchesPersonalInbox(node, currentUserId, workspaceRole) {
  if (node.owner_id === currentUserId || node.requester_id === currentUserId) return true;
  if (hasOrgWideScope(workspaceRole)) return false;
  return false;
}

function mergeById(lists) {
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
}

function completionMatchesPersonalMyWorkspace(n, members, currentUserId, workspaceRole, effectiveWorkspaceRole) {
  if (n.status !== 'pending_approval') return false;
  if (hasOrgWideScope(workspaceRole) && effectiveWorkspaceRole === WORKSPACE_ROLE.CONTRIBUTOR) {
    return n.owner_id === currentUserId;
  }
  if (isDeptLeaderWorkspaceRole(workspaceRole)) {
    return n.owner_id === currentUserId;
  }
  return completionReviewQueue([n], members, currentUserId, effectiveWorkspaceRole).length > 0;
}

/** Narrow lists to “my workspace” for leaders: own completion wait + personal gate inbox only. */
function filterApprovalsToPersonalScope(list, members, currentUserId, workspaceRole, effectiveWorkspaceRole) {
  return list.filter((n) => {
    if (completionMatchesPersonalMyWorkspace(n, members, currentUserId, workspaceRole, effectiveWorkspaceRole)) return true;
    if (n.type === 'approval_gate' || n.type === 'approval_need' || n.status === 'blocked') {
      return gateMatchesPersonalInbox(n, currentUserId, workspaceRole);
    }
    return n.owner_id === currentUserId;
  });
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

function ApprovalCard({ node, members, currentUserId, workspaceRole, onDecision, expandFromNav, getNodeProjectId }) {
  const [expanded, setExpanded] = useState(false);
  const [completionBusy, setCompletionBusy] = useState('');
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const isGateLike =
    node.type === 'approval_gate' || node.type === 'approval_need' || node.status === 'blocked';

  const { data: workflowData, isPending: workflowPending } = useQuery({
    queryKey: ['approval-workflow', node.id],
    queryFn: () => fetchAuthJSON(`${API}/approvals/${node.id}/workflow?requesting_user=${currentUserId}`),
  });

  const workflow = workflowData?.workflow;
  const documents = workflowData?.documents || [];
  const auditEvents = workflowData?.audit_events || [];

  const currentMember = members.find((m) => m.id === currentUserId);
  const requester = members.find((m) => m.id === node.owner_id);
  const displayRequester = isGateLike
    ? members.find((m) => m.id === (node.requester_id || node.owner_id)) || requester
    : requester;
  const effectiveApproverId = workflow?.approver_id ?? (isGateLike ? node.owner_id : null);
  const approver = effectiveApproverId ? members.find((m) => m.id === effectiveApproverId) : null;
  const isOverdue = node.status !== 'resolved' && new Date(node.due_date) < new Date();
  const stage = workflow?.stage || 'requested';
  const isTerminal = TERMINAL_STAGES.includes(stage);
  const stageCfg = STAGE_CONFIG[stage] || STAGE_CONFIG.requested;

  const isCompletionReview = node.status === 'pending_approval';
  // Only workspace owners (and org-wide admins/CEO) can approve completion and mark Done
  const canActOnCompletion =
    isCompletionReview &&
    (workspaceRole === WORKSPACE_ROLE.OWNER || hasOrgWideScope(workspaceRole));
  const employeeAwaitingHod =
    isCompletionReview && node.owner_id === currentUserId && !canActOnCompletion;

  const isApprover =
    hasOrgWideScope(workspaceRole) ||
    (effectiveApproverId
      ? effectiveApproverId === currentUserId
      : ['Owner', 'Admin'].includes(currentMember?.rbac_tier));

  const hasDocRequiredFromMe = workflow?.required_documents?.some((rd) => rd.required_from === currentUserId);
  const docWorkflowAction =
    (isApprover && ['submitted_for_review', 'ready_for_signoff', 'requested'].includes(stage)) ||
    (!isApprover && hasDocRequiredFromMe && ['docs_required', 'awaiting_submitter_update', 'changes_requested'].includes(stage));
  const myActionNeeded = docWorkflowAction || canActOnCompletion;

  const hasDocWorkflow =
    (workflow?.required_documents?.length > 0 || documents.length > 0) ||
    (isGateLike && !!workflow);
  const completionOnly = isCompletionReview && !hasDocWorkflow;

  const canQuickApproveGate =
    isGateLike &&
    isApprover &&
    node.status !== 'resolved' &&
    workflow &&
    !isTerminal &&
    stage === 'requested' &&
    !(workflow.required_documents?.length) &&
    documents.length === 0;

  const [gateQuickBusy, setGateQuickBusy] = useState(false);
  const [brandedWait, setBrandedWait] = useState(null);

  useEffect(() => {
    if (myActionNeeded && hasDocWorkflow) setExpanded(true);
  }, [myActionNeeded, hasDocWorkflow, node.id]);

  useEffect(() => {
    if (isGateLike && workflowPending) setExpanded(true);
  }, [isGateLike, workflowPending, node.id]);

  useEffect(() => {
    if (expandFromNav) setExpanded(true);
  }, [expandFromNav, node.id]);

  async function patchNodeStatus(status) {
    setBrandedWait(status === 'resolved' ? 'Approving completion…' : 'Updating task…');
    setCompletionBusy(status === 'resolved' ? 'approve' : 'back');
    try {
      await fetchAuthJSON(`${API}/tasks/${node.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, user_id: currentUserId }),
      });
      void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: ['approval-workflow', node.id] });
      onDecision?.();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBrandedWait(null);
      setCompletionBusy('');
    }
  }

  async function quickApproveGate() {
    const name = currentMember?.name?.trim();
    if (!name) {
      alert('Your profile name is required to confirm approval (typed as registered).');
      return;
    }
    setBrandedWait('Approving…');
    setGateQuickBusy(true);
    try {
      await fetchAuthJSON(`${API}/approvals/${node.id}/quick-approve`, {
        method: 'POST',
        body: JSON.stringify({ actor_id: currentUserId, confirm_name: name }),
      });
      void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: ['approval-workflow', node.id] });
      onDecision?.();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Approval failed');
    } finally {
      setBrandedWait(null);
      setGateQuickBusy(false);
    }
  }

  async function refreshAfterWorkflowChange() {
    void queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    void queryClient.invalidateQueries({ queryKey: ['approval-workflow', node.id] });
    onDecision?.();
  }

  const completionStageLabel = canActOnCompletion
    ? 'Completion review'
    : employeeAwaitingHod
      ? 'Awaiting owner review'
      : 'Completion review';
  const completionStageColor = canActOnCompletion ? 'text-dos-warning' : employeeAwaitingHod ? 'text-dos-muted' : 'text-dos-warning';

  return (
    <div
      id={`approval-card-${node.id}`}
      className={`card transition-all relative ${
      stage === 'approved' ? 'border-dos-success/30' :
      stage === 'rejected' || stage === 'expired' ? 'border-dos-danger/20' :
      stage === 'ready_for_signoff' ? 'border-dos-success/40' :
      stage === 'changes_requested' ? 'border-dos-danger/30' :
      canActOnCompletion ? 'border-dos-warning/40' :
      myActionNeeded ? 'border-dos-warning/40' :
      'border-dos-border'
    }`}>
      <LogoActionOverlay open={!!brandedWait} message={brandedWait || ''} />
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
            {workflowPending && isGateLike && (
              <span className="text-[9px] text-dos-muted">Loading workflow…</span>
            )}
          </div>

          <div className="text-xs text-dos-muted mb-2">{node.phase} · {node.type} · Due {node.due_date?.slice(0, 10)}</div>

          {/* Stage progress — skip generic bar for completion-only queue items */}
          {workflow && !completionOnly && <StageProgress stage={stage} />}
          {completionOnly && (
            <div className="text-[11px] text-dos-muted mb-2">
              A team member submitted this task for completion review. Review it, then approve (mark Done) or send it back.
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className={`text-[10px] font-bold ${completionOnly ? completionStageColor : stageCfg.color}`}>
              {completionOnly ? completionStageLabel : stageCfg.label}
            </span>
            <div className="flex items-center gap-2 text-xs text-dos-muted">
              {displayRequester && <span>Req: <span className="text-dos-text">{displayRequester.name}</span></span>}
              {approver && <span>· Approver: <span className="text-dos-text">{approver.name}</span></span>}
            </div>
          </div>
        </div>

        {/* Expand toggle */}
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse approval details' : 'Expand approval details'}
          onClick={() => setExpanded(!expanded)}
          className={`w-7 h-7 flex items-center justify-center rounded-lg border text-dos-muted hover:text-dos-text transition-all shrink-0 ${
            myActionNeeded ? 'bg-dos-warning/10 border-dos-warning/30' : 'bg-dos-surface2 border-dos-border'
          }`}
        >
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {expanded && isGateLike && workflowPending && !workflow && (
        <div className="mt-4 pt-4 border-t border-dos-border text-xs text-dos-muted">
          Loading approval workflow…
        </div>
      )}

      {canQuickApproveGate && (
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <button
            type="button"
            onClick={quickApproveGate}
            disabled={!!gateQuickBusy}
            className="text-xs px-3 py-2 rounded-lg bg-dos-success/15 border border-dos-success/35 text-dos-success font-bold hover:bg-dos-success/25 transition-all disabled:opacity-50 flex items-center gap-1.5"
          >
            <CheckCircle size={13} />
            {gateQuickBusy ? 'Saving…' : 'Approve'}
          </button>
          <span className="text-[10px] text-dos-muted">
            Uses your profile name as confirmation. Expand for document workflow if needed.
          </span>
        </div>
      )}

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
            onClick={() => {
              const projectId = getNodeProjectId(node);
              const path = projectId
                ? `/execution/kanban?project_id=${projectId}&task=${node.id}`
                : `/execution/kanban?task=${node.id}`;
              navigate(path);
            }}
            className="text-xs px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-text font-medium hover:border-dos-accent/50 transition-all flex items-center gap-1.5"
          >
            <ExternalLink size={13} />
            Review →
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

      {/* Document workflow — expanded by default when you need to act or while workflow loads */}
      {expanded && hasDocWorkflow && (
        <div className="mt-4 pt-4 border-t border-dos-border">
          <ApprovalDocWorkflow
            nodeId={node.id}
            workflow={workflow}
            documents={documents}
            auditEvents={auditEvents}
            members={members}
            currentUserId={currentUserId}
            gateOwnerId={isGateLike ? node.owner_id : undefined}
            canOverrideApprove={hasOrgWideScope(workspaceRole)}
            onUpdate={refreshAfterWorkflowChange}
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
  const { data, refetch } = useWorkspaceData();
  const { currentUserId } = useApp();
  const { workspaceRole } = useWorkspacePersona();
  const [searchParams] = useSearchParams();
  const focusNodeId = searchParams.get('task') || searchParams.get('node');
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const [tab, setTab] = useState('pending');
  const [projectFilter, setProjectFilter] = useState('all');
  const deepLinkAppliedRef = useRef(null);

  // Reset filter when user switches
  useEffect(() => { setProjectFilter('all'); }, [currentUserId]);

  const members = data?.team_members || [];
  const projects = data?.projects || [];

  // Node → project lookup
  const nodeProjectMap = useMemo(() => {
    const map = {};
    projects.forEach(p => (p.node_ids || []).forEach(nid => { map[nid] = p.id; }));
    return map;
  }, [projects]);
  const getNodeProjectId = (node) => node.project_id || nodeProjectMap[node.id] || null;

  // Scope nodes to the current user's visible projects
  const visibleProjectIds = useMemo(() => new Set(projects.map((p) => p.id)), [projects]);
  const nodes = useMemo(() => {
    const all = data?.tasks || [];
    return all.filter((n) => {
      const pid = getNodeProjectId(n);
      return pid && visibleProjectIds.has(pid);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.tasks, visibleProjectIds, nodeProjectMap]);

  const gateLikeNodes = useMemo(
    () =>
      nodes.filter(
        (n) =>
          n.type === 'approval_gate' || n.type === 'approval_need' || n.status === 'blocked',
      ),
    [nodes],
  );

  const effectiveWorkspaceRole =
    canBroadenScope && viewScope === 'personal' && hasOrgWideScope(workspaceRole)
      ? WORKSPACE_ROLE.CONTRIBUTOR
      : workspaceRole;

  const { personalPendingCount, broadPendingCount } = useMemo(() => {
    if (!canBroadenScope) {
      const myCompletionReviews = completionReviewQueue(nodes, members, currentUserId, workspaceRole);
      const pendingGate = gateLikeNodes.filter((n) => n.status !== 'resolved');
      const pendingAll = mergeById([myCompletionReviews, pendingGate]);
      return { personalPendingCount: pendingAll.length, broadPendingCount: 0 };
    }

    let pendingBroad;
    if (broadScopeTarget === 'organization') {
      const reviews = completionReviewQueue(nodes, members, currentUserId, workspaceRole);
      const pendingGate = excludeGatesWhereIAmApprover(
        gateLikeNodes.filter((n) => n.status !== 'resolved'),
        currentUserId,
      );
      pendingBroad = mergeById([reviews, pendingGate]);
    } else {
      const reviews = completionReviewQueueDepartmentOnly(nodes, members, currentUserId);
      const gateDept = excludeGatesWhereIAmApprover(
        gatesInDepartment(gateLikeNodes, members, currentUserId),
        currentUserId,
      );
      const pendingGate = gateDept.filter((n) => n.status !== 'resolved');
      pendingBroad = mergeById([reviews, pendingGate]);
    }

    const effectiveForPersonal =
      canBroadenScope && hasOrgWideScope(workspaceRole)
        ? WORKSPACE_ROLE.CONTRIBUTOR
        : workspaceRole;
    let myCompletionPersonal;
    if (hasOrgWideScope(workspaceRole) && effectiveForPersonal === WORKSPACE_ROLE.CONTRIBUTOR) {
      myCompletionPersonal = completionReviewQueue(nodes, members, currentUserId, effectiveForPersonal);
    } else if (isDeptLeaderWorkspaceRole(workspaceRole)) {
      myCompletionPersonal = nodes.filter(
        (n) => n.status === 'pending_approval' && n.owner_id === currentUserId,
      );
    } else {
      myCompletionPersonal = completionReviewQueue(nodes, members, currentUserId, effectiveForPersonal);
    }
    const pendingGateAll = gateLikeNodes.filter((n) => n.status !== 'resolved');
    let pendingPersonal = mergeById([myCompletionPersonal, pendingGateAll]);
    pendingPersonal = filterApprovalsToPersonalScope(
      pendingPersonal,
      members,
      currentUserId,
      workspaceRole,
      effectiveForPersonal,
    );

    return {
      broadPendingCount: pendingBroad.length,
      personalPendingCount: pendingPersonal.length,
    };
  }, [
    canBroadenScope,
    broadScopeTarget,
    nodes,
    members,
    currentUserId,
    workspaceRole,
    gateLikeNodes,
  ]);

  let pendingAll;
  let decidedAll;

  if (canBroadenScope && viewScope === 'organization') {
    const reviews = completionReviewQueue(nodes, members, currentUserId, workspaceRole);
    const pendingGate = excludeGatesWhereIAmApprover(
      gateLikeNodes.filter((n) => n.status !== 'resolved'),
      currentUserId,
    );
    pendingAll = mergeById([reviews, pendingGate]);
    decidedAll = excludeGatesWhereIAmApprover(
      gateLikeNodes.filter((n) => n.status === 'resolved'),
      currentUserId,
    );
  } else if (canBroadenScope && viewScope === 'department') {
    const reviews = completionReviewQueueDepartmentOnly(nodes, members, currentUserId);
    const gateDept = excludeGatesWhereIAmApprover(
      gatesInDepartment(gateLikeNodes, members, currentUserId),
      currentUserId,
    );
    const pendingGate = gateDept.filter((n) => n.status !== 'resolved');
    pendingAll = mergeById([reviews, pendingGate]);
    decidedAll = gateDept.filter((n) => n.status === 'resolved');
  } else {
    let myCompletionReviews;
    if (hasOrgWideScope(workspaceRole) && effectiveWorkspaceRole === WORKSPACE_ROLE.CONTRIBUTOR) {
      myCompletionReviews = completionReviewQueue(nodes, members, currentUserId, effectiveWorkspaceRole);
    } else if (isDeptLeaderWorkspaceRole(workspaceRole)) {
      myCompletionReviews = nodes.filter(
        (n) => n.status === 'pending_approval' && n.owner_id === currentUserId,
      );
    } else {
      myCompletionReviews = completionReviewQueue(nodes, members, currentUserId, effectiveWorkspaceRole);
    }
    const pendingGate = gateLikeNodes.filter((n) => n.status !== 'resolved');
    pendingAll = mergeById([myCompletionReviews, pendingGate]);
    decidedAll = gateLikeNodes.filter((n) => n.status === 'resolved');
    if (canBroadenScope && viewScope === 'personal') {
      pendingAll = filterApprovalsToPersonalScope(pendingAll, members, currentUserId, workspaceRole, effectiveWorkspaceRole);
      decidedAll = filterApprovalsToPersonalScope(decidedAll, members, currentUserId, workspaceRole, effectiveWorkspaceRole);
    }
  }

  // Apply project filter
  const pending = projectFilter === 'all' ? pendingAll : pendingAll.filter(n => getNodeProjectId(n) === projectFilter);
  const decided = projectFilter === 'all' ? decidedAll : decidedAll.filter(n => getNodeProjectId(n) === projectFilter);

  // Deep-link ?task= (or legacy ?node=) from notifications
  useEffect(() => {
    if (!focusNodeId) {
      deepLinkAppliedRef.current = null;
      return;
    }
    if (deepLinkAppliedRef.current === focusNodeId) return;
    const inPending = pendingAll.some((n) => n.id === focusNodeId);
    const inDecided = decidedAll.some((n) => n.id === focusNodeId);
    if (!inPending && !inDecided) return;
    deepLinkAppliedRef.current = focusNodeId;
    if (inDecided && !inPending) setTab('decided');
    else if (inPending) setTab('pending');
    const targetNode = pendingAll.concat(decidedAll).find((n) => n.id === focusNodeId);
    const pid = targetNode ? getNodeProjectId(targetNode) : null;
    if (pid) setProjectFilter(pid);
  }, [focusNodeId, pendingAll, decidedAll]);

  useEffect(() => {
    if (!focusNodeId) return;
    const list = tab === 'pending' ? pending : decided;
    if (!list.some((n) => n.id === focusNodeId)) return;
    const id = requestAnimationFrame(() => {
      document.getElementById(`approval-card-${focusNodeId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return () => cancelAnimationFrame(id);
  }, [focusNodeId, tab, pending, decided]);

  // Projects that appear in either list — for dropdown
  const projectsWithApprovals = useMemo(() => {
    const ids = new Set([...pendingAll, ...decidedAll].map(n => getNodeProjectId(n)).filter(Boolean));
    return projects.filter(p => ids.has(p.id));
  }, [pendingAll, decidedAll, projects]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="min-h-screen bg-dos-bg w-full max-w-none min-w-0">
      <PageHeader
        title="Approvals"
        subtitle={
          canBroadenScope && viewScope === 'personal'
            ? 'Your workspace — tasks you submitted for approval, and gates where you approve or requested'
            : canBroadenScope && viewScope === 'department'
              ? 'Department queue — team completion reviews and gates (excluding approvals assigned to you personally)'
              : 'Organization queue — completion reviews and gates (excluding approvals assigned to you personally)'
        }
      >
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <WorkspaceScopeToggle
            value={viewScope}
            onChange={setViewScope}
            canShow={canBroadenScope}
            broadScopeTarget={broadScopeTarget}
            personalPendingCount={personalPendingCount}
            broadPendingCount={broadPendingCount}
          />
          {/* Project filter */}
          {projectsWithApprovals.length > 0 && (
            <div className="flex items-center gap-1.5">
              <Filter size={11} className="text-dos-muted" />
              <select
                value={projectFilter}
                onChange={e => setProjectFilter(e.target.value)}
                className="pl-2.5 py-1.5 text-xs font-medium bg-dos-surface2 border border-dos-border rounded-lg text-dos-text max-w-[14rem]"
              >
                <option value="all">All projects</option>
                {projectsWithApprovals.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          )}
          {/* Tab switcher */}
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
        </div>
      </PageHeader>

      <div className="p-6 lg:p-8 w-full max-w-none min-w-0">
        {projects.length === 0 ? (
          <div className="card text-center py-16">
            <div className="text-sm text-dos-text font-medium mb-1">No visible projects</div>
            <div className="text-xs text-dos-muted max-w-md mx-auto">
              You are not a stakeholder on any project yet. Approval queues are scoped to projects you can access.
            </div>
          </div>
        ) : (tab === 'pending' ? pending : decided).length === 0 ? (
          <div className="card text-center py-16">
            {tab === 'pending' ? (
              <>
                <CheckCircle size={32} className="text-dos-success mx-auto mb-3 opacity-40" />
                <div className="text-sm text-dos-muted">No active approvals in your visible projects</div>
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
                workspaceRole={workspaceRole}
                onDecision={refetch}
                expandFromNav={focusNodeId === node.id}
                getNodeProjectId={getNodeProjectId}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
