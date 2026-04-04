/** sessionStorage key — ExecutionMap reads this to open the node drawer */
export const OPEN_NODE_STORAGE_KEY = 'dos:open_node';

export function resolveProjectIdForNode(nodeId, nodes, projects) {
  const node = nodes?.find((n) => n.id === nodeId);
  if (node?.project_id) return node.project_id;
  const p = projects?.find((pr) => (pr.node_ids || []).includes(nodeId));
  return p?.id || null;
}

/**
 * Decide where a bootstrap notification should take the user.
 * @param {object} notification — { type, node_id, ... }
 * @param {{ nodes?: array, projects?: array }} ctx
 */
export function getNotificationTarget(notification, ctx = {}) {
  const { nodes = [], projects = [] } = ctx;
  const { type, node_id } = notification;
  const node = node_id ? nodes.find((n) => n.id === node_id) : null;
  const projectId = node_id ? resolveProjectIdForNode(node_id, nodes, projects) : null;

  if (!node_id) {
    if (type === 'approval') return { path: '/workflow/approvals' };
    if (type === 'nudge' || type === 'dependency_unblocked') return { path: '/execution/map' };
    if (type === 'meeting_review') return { path: '/' };
    return { path: '/' };
  }

  if (type === 'assignment') {
    return {
      path: '/execution/map',
      openNode: { nodeId: node_id, projectId },
      projectId,
    };
  }

  if (type === 'comment') {
    return {
      path: '/execution/map',
      openNode: { nodeId: node_id, projectId },
      projectId,
    };
  }

  if (type === 'dependency_unblocked') {
    return {
      path: '/execution/map',
      openNode: { nodeId: node_id, projectId },
      projectId,
    };
  }

  const isGateLike =
    node?.type === 'approval_gate' ||
    node?.type === 'approval_need' ||
    node?.status === 'blocked';
  const isCompletionApproval = node?.status === 'pending_approval';

  if (type === 'approval' || isGateLike || isCompletionApproval) {
    return {
      path: '/workflow/approvals',
      search: `?node=${encodeURIComponent(node_id)}`,
      projectId,
    };
  }

  return {
    path: '/execution/map',
    openNode: { nodeId: node_id, projectId },
    projectId,
  };
}
