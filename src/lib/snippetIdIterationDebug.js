/**
 * Console helpers for snippet ID collection (Capture All / fetchSnippets merge).
 * Call logSnippetIdCollectionDebug() once you have a Map of id → source label and the final id list,
 * immediately before injecting /templates/snippet/:id/locations URLs or advancing the capture queue.
 */

export const SNIPPET_DEBUG_PREFIX = '[Iterable Audit] Snippets';

/** Human-readable label for the first intercepted GraphQL list page (offset 0). */
export function labelGraphqlInterceptPage1() {
  return 'GraphQL page 1 (network intercept)';
}

/** REST numbered API pages from GET /api/snippets?page=N&pageSize=… */
export function labelRestApiPage(pageNum) {
  return `REST API page ${pageNum}`;
}

/** Bulk / probe REST URLs tried before the numbered page loop. */
export function labelRestInitialEndpoints() {
  return 'REST (initial bulk endpoints)';
}

/** Apollo normalized cache scan. */
export function labelApolloCache() {
  return 'Apollo cache';
}

/**
 * @param {number} offset - GraphQL variables.pagination.offset for the replayed request
 * @param {number} limit - page size (pagination.limit)
 */
export function labelGraphqlReplay(offset, limit) {
  const lim = typeof limit === 'number' && limit > 0 ? limit : 20;
  const page = Math.floor(Number(offset) / lim) + 1;
  return `GraphQL replay page ${page} (offset ${offset})`;
}

/**
 * @param {Map<string, string>} provenance - first key wins: snippet id string → where it was first seen
 * @param {number[]} allIds - final ordered unique ids you will iterate (locations queue)
 * @param {number} [targetCount] - usually paginationInfo.count from fetchSnippets
 * @param {{ count?: number }} [pagination] - optional; used when targetCount omitted
 */
export function logSnippetIdCollectionDebug(provenance, allIds, targetCount, pagination) {
  try {
    const total = Array.isArray(allIds) ? allIds.length : 0;
    const expected =
      typeof targetCount === 'number' && targetCount > 0
        ? String(targetCount)
        : pagination && typeof pagination.count === 'number'
          ? String(pagination.count)
          : '?';

    console.info(
      `${SNIPPET_DEBUG_PREFIX} Will iterate ${total} snippet id(s) for Capture All (paginationInfo.count=${expected}).`
    );

    const byLabel = new Map();
    for (const id of allIds || []) {
      const k = String(id);
      const label = provenance instanceof Map && provenance.has(k) ? provenance.get(k) : 'unknown';
      if (!byLabel.has(label)) byLabel.set(label, []);
      byLabel.get(label).push(id);
    }

    const sorted = [...byLabel.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    for (const [label, ids] of sorted) {
      const sample = ids
        .map((n) => String(n))
        .slice(0, 50)
        .join(', ');
      const more = ids.length > 50 ? ` … (+${ids.length - 50} more)` : '';
      console.info(`${SNIPPET_DEBUG_PREFIX}   ${label}: ${ids.length} id(s) — ${sample}${more}`);
    }
  } catch (_) {
    /* ignore */
  }
}

/** Expose helpers on window in dev so you can call from the console without importing. */
export function installSnippetIdDebugGlobals() {
  if (typeof window === 'undefined') return;
  if (!import.meta.env?.DEV) return;
  window.__PMSALAD_SNIPPET_DEBUG = {
    SNIPPET_DEBUG_PREFIX,
    logSnippetIdCollectionDebug,
    labelGraphqlInterceptPage1,
    labelRestApiPage,
    labelRestInitialEndpoints,
    labelApolloCache,
    labelGraphqlReplay,
  };
}
