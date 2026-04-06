/** sessionStorage key — ExecutionMap reads this to open the task drawer */
export const OPEN_TASK_STORAGE_KEY = 'dos:open_task';
/** @deprecated use OPEN_TASK_STORAGE_KEY */
export const OPEN_NODE_STORAGE_KEY = OPEN_TASK_STORAGE_KEY;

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

  if (type === 'comment') {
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
