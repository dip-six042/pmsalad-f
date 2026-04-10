/** Stable mention token in comment text: @[Display Name](userId) */
export const MENTION_TOKEN_RE = /@\[([^\]]+)\]\(([^)]+)\)/g;

/**
 * @param {string} text
 * @returns {string[]}
 */
export function extractMentionUserIds(text) {
  if (!text || typeof text !== 'string') return [];
  const ids = [];
  const re = new RegExp(MENTION_TOKEN_RE.source, 'g');
  let m;
  while ((m = re.exec(text)) !== null) {
    ids.push(m[2]);
  }
  return [...new Set(ids)];
}

/**
 * Split comment text into plain segments and mentions for rendering.
 * @param {string} text
 * @returns {{ type: 'text' | 'mention', text?: string, label?: string, userId?: string }[]}
 */
export function parseCommentTextToParts(text) {
  if (!text) return [{ type: 'text', text: '' }];
  const parts = [];
  const re = /@\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push({ type: 'text', text: text.slice(last, m.index) });
    parts.push({ type: 'mention', label: m[1], userId: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ type: 'text', text: text.slice(last) });
  if (parts.length === 0) parts.push({ type: 'text', text });
  return parts;
}

/**
 * Flatten comment body to readable plain text for reply previews (mentions as @Name).
 * @param {string} text
 * @param {number} max
 */
export function plainTextPreviewForComment(text, max = 140) {
  const parts = parseCommentTextToParts(text || '');
  let s = '';
  for (const p of parts) {
    if (p.type === 'text') s += p.text || '';
    else s += `@${p.label || 'user'}`;
  }
  s = s.replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}
