/**
 * App-wide entry for snippet capture helpers (dev console).
 *
 * From your fetchSnippets merge (before injecting /templates/snippet/:id/locations), call:
 *   logSnippetIdCollectionDebug(provenanceMap, allIds, targetCount, pagination)
 * Build `provenance` as Map<idString, label> with first-source-wins labels, e.g.:
 *   labelGraphqlInterceptPage1(), labelRestApiPage(2), labelGraphqlReplay(offset, limit), …
 */
import { installSnippetIdDebugGlobals } from './lib/snippetIdIterationDebug.js';

installSnippetIdDebugGlobals();

export {
  SNIPPET_DEBUG_PREFIX,
  logSnippetIdCollectionDebug,
  labelGraphqlInterceptPage1,
  labelRestApiPage,
  labelRestInitialEndpoints,
  labelApolloCache,
  labelGraphqlReplay,
} from './lib/snippetIdIterationDebug.js';
