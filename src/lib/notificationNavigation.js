/** sessionStorage key — ExecutionMap reads this to open the task drawer */
export const OPEN_TASK_STORAGE_KEY = 'dos:open_task';
/** @deprecated use OPEN_TASK_STORAGE_KEY */
export const OPEN_NODE_STORAGE_KEY = OPEN_TASK_STORAGE_KEY;

const TYPE_SOURCE_LABELS = {
  approval: 'Approval',
  comment: 'Comment',
  comment_reply: 'Reply',
  mention: 'Mention',
  nudge: 'Nudge',
  escalation_warning: 'Escalation',
  assignment: 'Assignment',
  meeting_review: 'Meeting',
  meeting_status_inference: 'Meeting',
  dependency_unblocked: 'Dependency',
  submitter_note: 'Submitter note',
  workspace_added: 'Workspace',
  workspace_invite: 'Workspace',
  deal_stage_change: 'Deal',
  deal_won: 'Deal Won',
  deal_lost: 'Deal Lost',
};

/**
 * Secondary line for notification list: kind · workspace · actor
 * @param {object} notification
 * @param {{ team_members?: array, projects?: array }} ctx
 */
export function formatNotificationSource(notification, ctx = {}) {
  const team_members = ctx.team_members ?? [];
  const projects = ctx.projects ?? [];
  const type = String(notification?.type ?? '').trim().toLowerCase();
  const kind =
    TYPE_SOURCE_LABELS[type] ||
    (type ? type.replace(/_/g, ' ') : 'Notification');
  const bits = [kind];

  const pid = notification?.project_id;
  if (pid) {
    const wsName = notification?.workspace_name;
    if (wsName) bits.push(wsName);
    else {
      const pr = projects.find((p) => p.id === pid);
      const metaName = pr?.workspace_meta?.name || pr?.workspace?.name;
      if (metaName) bits.push(metaName);
      else if (pr?.name) bits.push(pr.name);
    }
  }

  const fromId = notification?.from_user_id;
  if (fromId) {
    const m = team_members.find((t) => t.id === fromId);
    if (m?.name) bits.push(m.name);
  }

  return bits.join(' · ');
}

export function resolveProjectIdForTask(taskId, tasks, projects) {
  const t = tasks?.find((n) => n.id === taskId);
  if (t?.project_id) return t.project_id;
  const p = projects?.find((pr) => (pr.node_ids || []).includes(taskId));
  return p?.id || null;
}

/** @deprecated use resolveProjectIdForTask */
export const resolveProjectIdForNode = resolveProjectIdForTask;

/**
 * Decide where a bootstrap notification should take the user.
 * @param {object} notification — { type, node_id, ... }
 * @param {{ tasks?: array, projects?: array }} ctx
 */
export function getNotificationTarget(notification, ctx = {}) {
  const tasks = ctx.tasks ?? ctx.nodes ?? [];
  const { projects = [] } = ctx;
  const { type, node_id } = notification;
  const task = node_id ? tasks.find((n) => n.id === node_id) : null;
  const projectId = node_id ? resolveProjectIdForTask(node_id, tasks, projects) : null;

  if (type === 'deal_stage_change' || type === 'deal_won' || type === 'deal_lost') {
    const pid = notification.project_id;
    if (pid) {
      return {
        path: '/execution/kanban',
        search: node_id
          ? `?project_id=${encodeURIComponent(pid)}&task=${encodeURIComponent(node_id)}`
          : `?project_id=${encodeURIComponent(pid)}`,
        projectId: pid,
      };
    }
    return { path: '/execution/kanban', projectId: null };
  }

  if (type === 'workspace_added' || type === 'workspace_invite') {
    const pid = notification.project_id;
    if (pid) {
      return {
        path: '/execution/kanban',
        search: `?project_id=${encodeURIComponent(pid)}`,
        projectId: pid,
      };
    }
    return { path: '/execution/kanban', projectId: null };
  }

  if (!node_id) {
    if (type === 'approval') return { path: '/workflow/approvals' };
    if (type === 'nudge' || type === 'dependency_unblocked') return { path: '/execution/map' };
    if (type === 'meeting_review') return { path: '/' };
    return { path: '/' };
  }

  if (type === 'assignment') {
    return {
      path: '/execution/map',
      openTask: { taskId: node_id, projectId },
      openNode: { nodeId: node_id, projectId },
      projectId,
    };
  }

  if (type === 'comment' || type === 'mention' || type === 'comment_reply') {
    return {
      path: '/execution/map',
      openTask: { taskId: node_id, projectId },
      openNode: { nodeId: node_id, projectId },
      projectId,
    };
  }

  if (type === 'meeting_status_inference') {
    return {
      path: '/execution/map',
      openTask: { taskId: node_id, projectId },
      openNode: { nodeId: node_id, projectId },
      projectId,
    };
  }

  if (type === 'dependency_unblocked') {
    return {
      path: '/execution/map',
      openTask: { taskId: node_id, projectId },
      openNode: { nodeId: node_id, projectId },
      projectId,
    };
  }

  const isGateLike =
    task?.type === 'approval_gate' ||
    task?.type === 'approval_need' ||
    task?.status === 'blocked';
  const isCompletionApproval = task?.status === 'pending_approval';

  if (type === 'approval' || isGateLike || isCompletionApproval) {
    return {
      path: '/workflow/approvals',
      search: `?task=${encodeURIComponent(node_id)}`,
      projectId,
    };
  }

  return {
    path: '/execution/map',
    openTask: { taskId: node_id, projectId },
    openNode: { nodeId: node_id, projectId },
    projectId,
  };
}
