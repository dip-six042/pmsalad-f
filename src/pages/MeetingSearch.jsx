import React, { useState } from 'react';
import { useWorkspaceData, apiPost } from '../data/useWorkspaceData';
import { usePageState } from '../data/usePageState';
import { PageHeader, AILabel, TaskChip, TypeBadge } from '../components/SharedComponents';
import LoadingPhases from '../components/LoadingPhases';

const EXAMPLE_QUERIES = [
  'What was discussed on March 10?',
  'What did Legal decide about data retention?',
  'Has anyone approved the VPC request yet?',
  'What was the last thing discussed about the fraud detection model?',
  'Who committed to the Redis capacity decision?',
];

export default function MeetingSearch() {
  const { data } = useWorkspaceData();
  const [query, setQuery] = usePageState('search_query', '');
  const [dateFilter, setDateFilter] = usePageState('search_date_filter', '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = usePageState('search_result', null);
  const [error, setError] = useState(null);

  async function handleSearch(q = query) {
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await apiPost('/meeting/ask', {
        query: q,
        filters: dateFilter ? { date: dateFilter } : {},
      });
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const meetings = data?.meetings || [];
  const nodes = data?.tasks || [];

  return (
    <div className="min-h-screen bg-dos-bg text-dos-text w-full min-w-0">
      <PageHeader
        title="Ask AI About Meetings"
        subtitle="Natural language search across all meeting transcripts and summaries"
      >
        <AILabel />
      </PageHeader>

      <div className="p-6 lg:p-8 w-full max-w-none min-w-0">
        {/* Search bar */}
        <div className="card mb-6">
          <div className="flex gap-3 mb-4">
            <input
              className="input-field flex-1"
              placeholder="Ask anything about past meetings..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            />
            <select
              className="input-field w-40"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            >
              <option value="">All dates</option>
              {meetings.map((m) => (
                <option key={m.meeting_id} value={m.date}>
                  {m.date}
                </option>
              ))}
            </select>
            <button className="btn-primary whitespace-nowrap" onClick={() => handleSearch()} disabled={loading || !query.trim()}>
              Search
            </button>
          </div>

          {/* Example prompts */}
          {!result && !loading && (
            <div>
              <div className="text-xs text-dos-muted mb-2">Try asking:</div>
              <div className="flex flex-wrap gap-2">
                {EXAMPLE_QUERIES.map((eq) => (
                  <button
                    key={eq}
                    onClick={() => { setQuery(eq); handleSearch(eq); }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-accent hover:border-dos-accent/40 transition-all"
                  >
                    {eq}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Loading */}
        <LoadingPhases
          phases={['Searching meetings', 'Synthesising answer']}
          active={loading}
        />

        {/* Error */}
        {error && (
          <div className="card border-dos-danger/40 mb-6">
            <div className="text-dos-danger text-sm">{error}</div>
            <button className="btn-secondary text-xs mt-2" onClick={() => handleSearch()}>Retry</button>
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="space-y-4">
            {/* AI Answer Card */}
            <div className="card border-dos-accent/30 bg-dos-accent/5">
              <div className="flex items-center gap-2 mb-3">
                <span className="text-dos-accent text-lg">◎</span>
                <span className="text-sm font-medium text-dos-accent">AI Answer</span>
              </div>
              <p className="text-sm text-dos-text leading-relaxed">{result.answer}</p>
            </div>

            {/* Decisions Found */}
            {result.decisions?.length > 0 && (
              <div className="card">
                <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <span className="badge-decision badge">Decisions</span>
                  <span className="text-dos-muted text-xs">{result.decisions.length} found</span>
                </h3>
                <div className="space-y-2.5">
                  {result.decisions.map((d, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-dos-surface2/60">
                      <div className="w-6 h-6 rounded-full bg-dos-success/15 flex items-center justify-center shrink-0 mt-0.5">
                        <span className="text-dos-success text-xs">✓</span>
                      </div>
                      <div className="flex-1">
                        <div className="text-sm text-dos-text">{d.text}</div>
                        <div className="text-xs text-dos-muted mt-1">
                          {d.speaker && <span className="text-dos-accent">{d.speaker}</span>}
                          {d.date && <span> · {d.date}</span>}
                          {d.confidence && (
                            <span className="ml-2 text-dos-muted/60">
                              {Math.round(d.confidence * 100)}% confidence
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Impacted Nodes */}
            {result.impacted_node_ids?.length > 0 && (
              <div className="card">
                <h3 className="text-sm font-medium mb-3">Impacted Nodes</h3>
                <div className="flex flex-wrap gap-2">
                  {result.impacted_node_ids.map((nid) => {
                    const node = nodes.find((n) => n.id === nid);
                    return (
                      <TaskChip
                        key={nid}
                        id={nid}
                        title={node?.title || nid}
                        status={node?.status === 'pending' ? 'in_progress' : (node?.status || 'in_progress')}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Suggested Actions */}
            {result.suggested_actions?.length > 0 && (
              <div className="card border-dos-warning/20">
                <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <span className="text-dos-warning">⏭</span> Suggested Actions
                </h3>
                <div className="space-y-2">
                  {result.suggested_actions.map((a, i) => (
                    <div key={i} className="flex items-center gap-2.5 text-sm text-dos-text">
                      <span className="w-1.5 h-1.5 rounded-full bg-dos-warning" />
                      {a}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Source Meetings */}
            {result.source_meetings?.length > 0 && (
              <div className="card">
                <h3 className="text-xs text-dos-muted font-medium mb-3 uppercase tracking-wide">Source Meetings</h3>
                <div className="space-y-2">
                  {result.source_meetings.map((m) => (
                    <div key={m.meeting_id} className="flex items-center gap-3 p-2.5 rounded-lg bg-dos-surface2/40">
                      <span className="text-dos-accent text-sm">⎔</span>
                      <div className="flex-1">
                        <div className="text-sm font-medium">{m.title}</div>
                        <div className="text-xs text-dos-muted">{m.date} · {m.attendees?.join(', ')}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
