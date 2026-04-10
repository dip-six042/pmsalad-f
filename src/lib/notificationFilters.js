/**
 * @param {unknown} n
 */
function matchesApprovals(n) {
  return String(n?.type ?? '').trim().toLowerCase() === 'approval';
}

/**
 * @param {unknown} n
 */
function matchesUrgent(n) {
  const t = String(n?.type ?? '').trim().toLowerCase();
  return t === 'nudge' || t === 'escalation_warning';
}

/**
 * @param {unknown} n
 * @param {string|null|undefined} currentUserId — only `mention` rows for this recipient appear in Mentions.
 */
function matchesMentions(n, currentUserId) {
  const t = String(n?.type ?? '').trim().toLowerCase();
  if (t === 'comment') return true;
  if (t === 'mention' || t === 'comment_reply') {
    if (!currentUserId) return true;
    return n?.user_id === currentUserId;
  }
  return false;
}

/**
 * @param {unknown} n
 * @param {string|null|undefined} currentUserId
 */
function matchesAnyPriorityTab(n, currentUserId) {
  return (
    matchesApprovals(n) ||
    matchesMentions(n, currentUserId) ||
    matchesUrgent(n)
  );
}

/**
 * Mutually exclusive tabs: General = everything not in Approvals, Mentions, or Urgent.
 * @param {unknown} n
 * @param {string} tabId
 * @param {string|null|undefined} currentUserId
 */
export function notificationMatchesTab(n, tabId, currentUserId = null) {
  switch (tabId) {
    case 'general':
      return !matchesAnyPriorityTab(n, currentUserId);
    case 'approvals':
      return matchesApprovals(n);
    case 'mentions':
      return matchesMentions(n, currentUserId);
    case 'urgent':
      return matchesUrgent(n);
    default:
      return !matchesAnyPriorityTab(n, currentUserId);
  }
}

/**
 * @param {unknown[]} notifications
 * @param {string} tabId
 * @param {string|null|undefined} currentUserId
 */
export function filterNotificationsByTab(notifications, tabId, currentUserId = null) {
  return notifications.filter((n) => notificationMatchesTab(n, tabId, currentUserId));
}

/**
 * @param {unknown[]} notifications
 * @param {string|null|undefined} currentUserId
 * @returns {Record<string, number>}
 */
export function countNotificationsByTab(notifications, currentUserId = null) {
  const list = Array.isArray(notifications) ? notifications : [];
  return {
    general: list.filter((n) => notificationMatchesTab(n, 'general', currentUserId)).length,
    urgent: list.filter((n) => notificationMatchesTab(n, 'urgent', currentUserId)).length,
    mentions: list.filter((n) => notificationMatchesTab(n, 'mentions', currentUserId)).length,
    approvals: list.filter((n) => notificationMatchesTab(n, 'approvals', currentUserId)).length,
  };
}
