// ============================================================================
// NodeSuggestionsPanel — "i" suggestions for a single task.
// Sources: meeting pushes (duplicate_merge), host meeting edits (status_update,
// description_update, subtask_add, priority_update). Owner can Accept or Ignore.
// ============================================================================
import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, X, Info } from 'lucide-react';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { BOOTSTRAP_QUERY_KEY } from '../lib/queryConstants';

const TYPE_LABEL = {
  duplicate_merge:     'Possible duplicate from meeting',
  status_update:       'Status update suggestion',
  description_update:  'Description update suggestion',
  subtask_add:         'New subtask suggested',
  priority_update:     'Priority change suggestion',
};

function summarize(suggestion) {
  const p = suggestion.payload || {};
  switch (suggestion.type) {
    case 'duplicate_merge':
      return p.draft_title
        ? `Meeting mentioned "${p.draft_title}" — looks like the same work.`
        : 'A meeting item looks like the same work.';
    case 'status_update':
      return p.status ? `Set status to "${p.status}".` : 'Status change.';
    case 'priority_update':
      return p.priority ? `Set priority to "${p.priority}".` : 'Priority change.';
    case 'description_update':
      return p.description ? p.description.slice(0, 140) : 'Description update.';
    case 'subtask_add':
      return p.title ? `Add subtask: "${p.title}".` : 'New subtask.';
    default:
      return suggestion.type;
  }
}

export default function NodeSuggestionsPanel({ nodeId, currentUserId, canAct = true }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['node-suggestions', nodeId],
    queryFn: () => fetchAuthJSON(`${API}/tasks/${nodeId}/suggestions`),
    enabled: !!nodeId,
  });

  const suggestions = data?.suggestions || [];

  const act = useMutation({
    mutationFn: ({ sugId, action }) =>
      fetchAuthJSON(`${API}/tasks/${nodeId}/suggestions/${sugId}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ user_id: currentUserId }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['node-suggestions', nodeId] });
      queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    },
  });

  if (isLoading) return null;
  if (!suggestions.length) return null;

  return (
    <div className="px-3 py-3 bg-dos-accent/5 border border-dos-accent/25 rounded-xl">
      <div className="flex items-center gap-1.5 mb-2">
        <Info size={12} className="text-dos-accent" />
        <div className="text-[10px] text-dos-accent font-bold uppercase tracking-wider">
          AI Suggestions ({suggestions.length})
        </div>
      </div>
      <div className="space-y-2">
        {suggestions.map((s) => (
          <div
            key={s.id}
            className="rounded-lg border border-dos-border bg-dos-surface2 px-3 py-2"
          >
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-0.5">
              {TYPE_LABEL[s.type] || s.type}
            </div>
            <div className="text-xs text-dos-text mb-2">{summarize(s)}</div>
            {s.source_meeting_id && (
              <div className="text-[10px] text-dos-muted mb-2">
                Source meeting: {s.source_meeting_id}
              </div>
            )}
            {canAct && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => act.mutate({ sugId: s.id, action: 'accept' })}
                  disabled={act.isPending}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-dos-success/15 text-dos-success border border-dos-success/30 hover:bg-dos-success/25 disabled:opacity-50 flex items-center gap-1"
                >
                  <Check size={11} /> Accept
                </button>
                <button
                  onClick={() => act.mutate({ sugId: s.id, action: 'ignore' })}
                  disabled={act.isPending}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-dos-surface text-dos-muted border border-dos-border hover:text-dos-text hover:bg-dos-surface2 disabled:opacity-50 flex items-center gap-1"
                >
                  <X size={11} /> Ignore
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
