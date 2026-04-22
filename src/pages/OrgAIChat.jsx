import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Plus, FileText, ChevronRight, ArrowUpRight, Hand, Search, Trash2, X, Loader2, CheckCircle, Calendar, ClipboardList, ChevronDown, ExternalLink, Save, Video } from 'lucide-react';
import { useWorkspaceData, apiPost, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { useCarrotSessionStorage } from '../data/useCarrotSessionStorage';
import { TaskChip, AILabel } from '../components/SharedComponents';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useWorkspaceViewScope, useLeadershipCapabilities } from '../hooks/useWorkspaceScope';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';
import { getEffectiveTenantSlug, fetchAuthJSON, API } from '../lib/apiClient';
import { useQueryClient } from '@tanstack/react-query';

const EXAMPLE_QUERIES = [
  'What is blocking the most people right now?',
  'Who owns the highest-risk dependency this week?',
  'Why is this project behind schedule?',
  'What decisions are still waiting on approval?',
  'Prepare me for my next meeting',
  'Schedule a 30-min sync with the team tomorrow at 10am',
];

const SALES_EXAMPLE_QUERIES = [
  'Which deals are stalling in the pipeline?',
  "What's our win rate this campaign?",
  'Who has the most deals in Negotiating?',
  "Which companies haven't been contacted in over a week?",
  "What's our total pipeline value?",
  'Log a note on the latest deal.',
];

function intentIcon(type) {
  const t = String(type || '').toLowerCase();
  if (t === 'escalate')       return ArrowUpRight;
  if (t === 'nudge')          return Hand;
  if (t === 'schedule')       return Calendar;
  if (t === 'check')          return Search;
  if (t === 'mark_complete')  return CheckCircle;
  if (t === 'create_meeting') return Calendar;
  if (t === 'create_task' || t === 'update_task') return ClipboardList;
  return ClipboardList;
}

function intentIconClass(type) {
  const t = String(type || '').toLowerCase();
  if (t === 'escalate')       return 'text-dos-accent';
  if (t === 'nudge')          return 'text-orange-500';
  if (t === 'mark_complete')  return 'text-dos-success';
  if (t === 'schedule')       return 'text-dos-blue';
  if (t === 'create_meeting') return 'text-blue-500';
  return 'text-dos-blue';
}

// ── Meeting Prep Briefing Card ─────────────────────────────────────────────────
function MeetingPrepCard({ prep, eventId, onSaveNotes }) {
  const [openSection, setOpenSection] = useState('context');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function saveNotes() {
    if (!eventId) return;
    setSaving(true);
    try {
      await fetchAuthJSON(`${API}/carrot/meeting-prep/${eventId}/save-notes`, {
        method: 'POST', body: JSON.stringify({ notes }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
      if (onSaveNotes) onSaveNotes(notes);
    } catch { /* ignore */ } finally { setSaving(false); }
  }

  const sections = [
    {
      key: 'context', title: 'Context & Background',
      render: () => <p className="text-xs text-dos-text leading-relaxed">{prep.context_background || 'No context generated.'}</p>,
    },
    {
      key: 'open_items', title: `Open Items (${prep.open_items?.length || 0})`,
      render: () => prep.open_items?.length
        ? <ul className="space-y-1">{prep.open_items.map((it, i) => <li key={i} className="text-xs text-dos-text flex gap-1.5"><span className="text-dos-accent shrink-0">→</span>{it}</li>)}</ul>
        : <p className="text-xs text-dos-muted">No open items from prior meetings.</p>,
    },
    {
      key: 'things', title: `Things You Own (${prep.things_you_own?.length || 0})`,
      render: () => prep.things_you_own?.length
        ? <ul className="space-y-1">{prep.things_you_own.map((t, i) => <li key={i} className="text-xs flex items-start gap-1.5"><span className={`shrink-0 px-1 rounded text-[9px] font-bold uppercase ${t.status === 'blocked' ? 'text-red-600 bg-red-500/10' : 'text-dos-muted bg-dos-surface2'}`}>{t.status}</span><span className="text-dos-text">{t.task}</span>{t.note && <span className="text-dos-muted">· {t.note}</span>}</li>)}</ul>
        : <p className="text-xs text-dos-muted">No tasks found.</p>,
    },
    {
      key: 'questions', title: `Questions to Ask (${prep.questions_to_ask?.length || 0})`,
      render: () => prep.questions_to_ask?.length
        ? <ul className="space-y-1">{prep.questions_to_ask.map((q, i) => <li key={i} className="text-xs text-dos-text flex gap-1.5"><span className="text-dos-muted shrink-0">{i + 1}.</span>{q}</li>)}</ul>
        : <p className="text-xs text-dos-muted">No suggested questions.</p>,
    },
    {
      key: 'docs', title: `Documents (${prep.documents_to_review?.length || 0})`,
      render: () => prep.documents_to_review?.length
        ? <ul className="space-y-1.5">{prep.documents_to_review.map((d, i) => <li key={i} className="text-xs">
            {d.url
              ? <a href={d.url} target="_blank" rel="noopener noreferrer" className="text-dos-accent hover:underline flex items-center gap-1">{d.title}<ExternalLink size={9} /></a>
              : <span className="text-dos-text font-medium">{d.title}</span>}
            {d.description && <div className="text-dos-muted">{d.description}</div>}
          </li>)}</ul>
        : <p className="text-xs text-dos-muted">No documents attached.</p>,
    },
  ];

  return (
    <div className="space-y-1.5 mt-1">
      {sections.map((s) => (
        <div key={s.key} className="rounded-lg border border-dos-border overflow-hidden">
          <button
            type="button"
            onClick={() => setOpenSection(openSection === s.key ? null : s.key)}
            className="w-full flex items-center justify-between px-3 py-2 text-left bg-dos-surface2/60 hover:bg-dos-surface2 transition-colors"
          >
            <span className="text-[11px] font-semibold text-dos-text">{s.title}</span>
            <ChevronDown size={11} className={`text-dos-muted transition-transform ${openSection === s.key ? 'rotate-180' : ''}`} />
          </button>
          {openSection === s.key && (
            <div className="px-3 py-2.5 bg-white/40">{s.render()}</div>
          )}
        </div>
      ))}

      {/* Prep notes */}
      <div className="rounded-lg border border-dos-border overflow-hidden">
        <div className="px-3 py-2 bg-dos-surface2/60 text-[11px] font-semibold text-dos-text">My Prep Notes</div>
        <div className="px-3 py-2.5 bg-white/40 space-y-2">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add your own notes before the meeting…"
            rows={3}
            className="w-full text-xs bg-transparent border border-dos-border rounded-lg p-2 text-dos-text placeholder:text-dos-muted resize-none focus:outline-none focus:border-dos-accent"
          />
          <button
            type="button"
            onClick={saveNotes}
            disabled={saving || !notes.trim()}
            className="flex items-center gap-1.5 text-[10px] text-dos-accent hover:text-dos-accent/80 disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 size={10} className="animate-spin" /> : <Save size={10} />}
            {saved ? 'Saved!' : 'Save notes'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Create Meeting Result Card ─────────────────────────────────────────────────
function CreateMeetingResultCard({ data, onPrepare }) {
  if (!data) return null;
  return (
    <div className="rounded-xl border border-blue-400/30 bg-blue-50/60 px-4 py-3 text-xs space-y-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-600">Meeting created ✓</div>
      <div className="text-dos-text font-medium">{data.title}</div>
      {data.start && (
        <div className="text-dos-muted">
          {new Date(data.start).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
          {data.end && ` – ${new Date(data.end).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`}
        </div>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        {data.meet_link && (
          <a href={data.meet_link} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1 text-[10px] text-green-700 bg-green-500/10 border border-green-500/20 rounded-lg px-2 py-1 hover:bg-green-500/20 transition-colors">
            <Video size={10} /> Join Google Meet
          </a>
        )}
        {data.event_url && (
          <a href={data.event_url} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1 text-[10px] text-blue-600 bg-blue-500/10 border border-blue-500/20 rounded-lg px-2 py-1 hover:bg-blue-500/20 transition-colors">
            <ExternalLink size={10} /> View in Calendar
          </a>
        )}
        {data.event_id && onPrepare && (
          <button type="button" onClick={() => onPrepare(data.title)}
            className="flex items-center gap-1 text-[10px] text-dos-accent bg-dos-accent/10 border border-dos-accent/20 rounded-lg px-2 py-1 hover:bg-dos-accent/20 transition-colors">
            <ClipboardList size={10} /> Prepare for this meeting
          </button>
        )}
      </div>
    </div>
  );
}

function hasStructuredLayout(c) {
  return !!(c?.response_title?.trim() || (c?.blockers?.length > 0) || c?.impact_summary?.trim());
}

function StructuredAssistantBody({ content, renderAnswer }) {
  const {
    response_title,
    blockers = [],
    impact_summary,
    action_tags = [],
    answer,
    referenced_nodes,
  } = content;

  return (
    <div className="space-y-4">
      {response_title ? (
        <h2 className="border-b border-dos-border pb-2 text-xs font-bold uppercase tracking-wide text-dos-text">
          {response_title}
        </h2>
      ) : null}

      {blockers.length > 0 ? (
        <ol className="list-decimal space-y-4 pl-4 text-sm marker:font-semibold marker:text-dos-muted">
          {blockers.map((b, i) => (
            <li key={i} className="pl-1">
              <span className="font-semibold text-dos-text">{b.title}</span>
              <div className="mt-2 space-y-1 text-xs leading-relaxed text-dos-muted">
                <div>
                  <span className="font-medium text-dos-text">Owner: </span>
                  {b.owner}
                </div>
                <div>
                  <span className="font-medium text-dos-text">Impact: </span>
                  {b.impact}
                </div>
                {b.status ? (
                  <div>
                    <span className="font-medium text-dos-text">Status: </span>
                    {b.status}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {impact_summary ? (
        <div>
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-dos-muted">Impact summary</div>
          <p className="text-sm leading-relaxed text-dos-text">{impact_summary}</p>
        </div>
      ) : null}

      {answer?.trim() ? (
        <div className="border-t border-dos-border pt-3 text-sm leading-relaxed text-dos-text">
          {renderAnswer(answer)}
        </div>
      ) : null}

      {action_tags.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {action_tags.map((tag, i) => (
            <span
              key={i}
              className="rounded-full border border-dos-blue/25 bg-dos-blue/10 px-3 py-1.5 text-xs font-medium text-dos-blue"
            >
              {tag}
            </span>
          ))}
        </div>
      ) : null}

      {referenced_nodes?.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 border-t border-dos-border pt-3">
          {referenced_nodes.map((n) => (
            <TaskChip key={n.id} id={n.id} title={n.title} status="in_progress" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function OrgAIChat() {
  const { data } = useWorkspaceData();
  const { currentUserId } = useApp();
  const qc = useQueryClient();
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const selectedUser = currentUserId;
  const tenantSlug = getEffectiveTenantSlug() || 'default';
  const workspaceReady = Boolean(data?.team_members?.length);
  const {
    sessions,
    activeSessionId,
    setSessions,
    setActiveSessionId,
  } = useCarrotSessionStorage(tenantSlug, selectedUser, workspaceReady);
  const [input, setInput] = useState('');
  const [sessionSearch, setSessionSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [activityStatus, setActivityStatus] = useState(null); // 'thinking' | 'executing' | null
  // tracks which action buttons are mid-request: Set of "msgIndex_intentIndex"
  const [actionLoadingKeys, setActionLoadingKeys] = useState(() => new Set());
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const thinkingStartRef = useRef(null);
  const location = useLocation();
  const prefillText = location.state?.prefill || null;

  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;
  const messages = activeSession?.messages || [];

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  // Handle prefill from "Ask AI" button on a task/node
  const prefillApplied = useRef(false);
  useEffect(() => {
    if (!prefillText || prefillApplied.current) return;
    prefillApplied.current = true;
    setInput(prefillText);
    // Open a new session for the task query
    const id = `sess_task_${Date.now()}`;
    const newSession = { id, user_id: selectedUser, title: 'New session', lastActive: Date.now(), messages: [] };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(id);
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [prefillText, selectedUser, setActiveSessionId, setSessions]);

  function deriveSessionTitle(q) {
    const s = String(q || '').trim().replace(/\s+/g, ' ');
    if (!s) return 'New session';
    return s.length > 28 ? `${s.slice(0, 28)}…` : s;
  }

  function renderBoldMarkdown(text) {
    const raw = String(text || '');
    const segments = raw.split('**');
    return segments.map((seg, i) =>
      i % 2 === 1 ? (
        <strong key={i} className="font-semibold">
          {seg}
        </strong>
      ) : (
        <span key={i}>{seg}</span>
      )
    );
  }

  function renderAnswer(answer) {
    const lines = String(answer || '').split('\n');
    return lines.map((line, i) => (
      <React.Fragment key={i}>
        {renderBoldMarkdown(line)}
        {i < lines.length - 1 ? <br /> : null}
      </React.Fragment>
    ));
  }

  function updateActiveSession(fn) {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== activeSessionId) return s;
        return fn(s);
      })
    );
  }

  const sendMessage = async (text) => {
    const query = (text ?? input).trim();
    if (!query || loading) return;

    const prevMessages = messages || [];
    const historyForRequest = prevMessages.slice(-6).map((m) => ({
      role: m.role,
      content: m.role === 'assistant' ? m.content?.answer || '' : m.content,
    }));

    const userMsg = { role: 'user', content: query };

    setInput('');
    setLoading(true);
    setActivityStatus('thinking');
    thinkingStartRef.current = Date.now();

    updateActiveSession((s) => ({
      ...s,
      title: s.title === 'New session' ? deriveSessionTitle(query) : s.title,
      lastActive: Date.now(),
      messages: [...(s.messages || []), userMsg],
    }));

    try {
      const res = await apiPost('/org-ai/chat', {
        query,
        user_id: selectedUser,
        conversation_history: historyForRequest,
        context_scope: canBroadenScope ? viewScope : 'personal',
      });

      const thinking_ms = thinkingStartRef.current ? Date.now() - thinkingStartRef.current : null;

      // Invalidate board + bootstrap caches so Kanban reflects Carrot's changes immediately
      if (res?.action_result?.success || res?.bulk_results?.some((r) => r.success)) {
        qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
        qc.invalidateQueries({ queryKey: ['kanban-board'] });
      }

      updateActiveSession((s) => ({
        ...s,
        lastActive: Date.now(),
        messages: [...(s.messages || []), { role: 'assistant', content: { ...res, thinking_ms } }],
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      updateActiveSession((s) => ({
        ...s,
        lastActive: Date.now(),
        messages: [
          ...(s.messages || []),
          {
            role: 'assistant',
            content: {
              answer: `Error: ${msg}. Please try again.`,
              referenced_nodes: [],
              referenced_people: [],
              suggested_action: null,
              action_intents: [],
            },
          },
        ],
      }));
    } finally {
      setLoading(false);
      setActivityStatus(null);
      thinkingStartRef.current = null;
      // Input is disabled while loading; refocus after re-enable so the next question can be typed without clicking.
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const handleAction = useCallback(async (intent, msgContext, actionKey) => {
    setActionLoadingKeys((prev) => new Set([...prev, actionKey]));
    setActivityStatus('executing');
    try {
      const result = await apiPost('/org-ai/action', {
        intent: {
          type:      intent.type,
          target:    intent.target || null,
          node_id:   intent.node_id || null,
          member_id: intent.member_id || null,
          description: intent.description || '',
          payload:   intent.payload || undefined,
        },
        user_id: selectedUser,
        context: {
          referenced_nodes:  msgContext?.referenced_nodes  || [],
          referenced_people: msgContext?.referenced_people || [],
        },
      });

      // Invalidate board caches so Kanban reflects this action immediately
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      qc.invalidateQueries({ queryKey: ['kanban-board'] });

      updateActiveSession((s) => ({
        ...s,
        lastActive: Date.now(),
        messages: [
          ...(s.messages || []),
          {
            role: 'assistant',
            content: {
              answer: result.summary || 'Action completed.',
              action_result: {
                success:     true,
                type:        result.type,
                entity_type: result.entity_type,
                entity_id:   result.entity_id,
                data:        result.data,
              },
              referenced_nodes:  [],
              referenced_people: [],
              suggested_action:  null,
              action_intents:    [],
            },
          },
        ],
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed';
      updateActiveSession((s) => ({
        ...s,
        lastActive: Date.now(),
        messages: [
          ...(s.messages || []),
          {
            role: 'assistant',
            content: {
              answer: `Could not complete that action: ${msg}`,
              referenced_nodes: [], referenced_people: [],
              suggested_action: null, action_intents: [],
            },
          },
        ],
      }));
    } finally {
      setActionLoadingKeys((prev) => {
        const next = new Set(prev);
        next.delete(actionKey);
        return next;
      });
      setActivityStatus(null);
    }
  }, [selectedUser, updateActiveSession]);

  const visibleSessions = sessions
    .filter((s) => s.user_id === selectedUser)
    .filter((s) => {
      const q = sessionSearch.trim().toLowerCase();
      if (!q) return true;
      const titleMatch = String(s.title || '').toLowerCase().includes(q);
      const firstUserMsg = (s.messages || []).find((m) => m.role === 'user')?.content || '';
      const firstUserMatch = String(firstUserMsg).toLowerCase().includes(q);
      return titleMatch || firstUserMatch;
    })
    .slice()
    .sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0));

  function deleteSession(id) {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (activeSessionId === id) {
        const remaining = next
          .filter((s) => s.user_id === selectedUser)
          .sort((a, b) => (b.lastActive || 0) - (a.lastActive || 0));
        setActiveSessionId(remaining[0]?.id ?? null);
      }
      return next;
    });
  }

  return (
    <div className="flex flex-col w-full min-w-0 h-[calc(100vh-3rem)] overflow-hidden bg-dos-bg">
      {/* Header */}
      <div className="px-6 lg:px-8 pt-7 pb-4 border-b border-dos-border w-full min-w-0">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold text-dos-text">Carrot 🥕</h1>
            <p className="text-sm text-dos-muted mt-1 max-w-xl">
              {canBroadenScope && viewScope === 'organization'
                ? 'Ask across the organization — blockers, accountability, timelines, and decisions.'
                : canBroadenScope && viewScope === 'department'
                  ? 'Ask within your department — blockers, accountability, timelines, and decisions.'
                  : 'Grounded in your work and projects — blockers, accountability, timelines, and decisions.'}
            </p>
            <div className="mt-3">
              <WorkspaceScopeToggle
                value={viewScope}
                onChange={setViewScope}
                canShow={canBroadenScope}
                broadScopeTarget={broadScopeTarget}
              />
            </div>
          </div>

          {(() => {
            const me = data?.team_members?.find((m) => m.id === currentUserId);
            return me ? (
              <div className="shrink-0 text-right lg:pt-1">
                <div className="text-xs font-medium text-dos-text">{me.name}</div>
                <div className="text-[10px] text-dos-muted">{me.job_title}</div>
              </div>
            ) : null;
          })()}
        </div>
      </div>

      {/* Main split */}
      <div className="flex-1 min-h-0 w-full px-6 lg:px-8 py-6 overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 h-full min-h-0">
          {/* Sessions */}
          <aside className="flex flex-col min-h-0">
            <button
              type="button"
              onClick={() => {
                const id = `sess_${Date.now()}`;
                const newSession = { id, user_id: selectedUser, title: 'New session', lastActive: Date.now(), messages: [] };
                setSessions((prev) => [newSession, ...prev]);
                setActiveSessionId(id);
              }}
              className="btn-primary w-full flex items-center justify-center gap-2"
            >
              <Plus size={16} />
              New session
            </button>

            <div className="mt-3 relative overflow-hidden rounded-lg">
              <Search
                size={14}
                className="absolute left-3 top-1/2 z-10 -translate-y-1/2 text-dos-muted pointer-events-none"
                aria-hidden
              />
              <input
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder="Search sessions…"
                className="input-field carrot-session-search w-full text-xs py-2"
                autoComplete="off"
              />
              {sessionSearch.trim() && (
                <button
                  type="button"
                  onClick={() => setSessionSearch('')}
                  className="absolute right-2 top-1/2 z-10 -translate-y-1/2 p-1 rounded text-dos-muted hover:text-dos-text hover:bg-dos-surface2"
                  title="Clear search"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-dos-muted mb-3">Recent sessions</div>

              {visibleSessions.length === 0 ? (
                <div className="text-sm text-dos-muted py-6 text-center">
                  {sessionSearch.trim() ? 'No sessions match your search.' : 'No sessions yet.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleSessions.map((s) => {
                    const active = s.id === activeSessionId;
                    return (
                      <div
                        key={s.id}
                        className={`group relative rounded-xl border flex items-center transition-all ${
                          active
                            ? 'bg-dos-accent/10 border-dos-accent/30'
                            : 'bg-white/40 border-transparent hover:bg-dos-surface2 hover:border-dos-border'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveSessionId(s.id)}
                          className="flex-1 text-left px-3 py-2.5 flex items-center gap-3 min-w-0"
                        >
                          <div className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${active ? 'border-dos-accent/30 text-dos-accent bg-white' : 'border-dos-border bg-white'}`}>
                            <FileText size={14} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-dos-text truncate">{s.title}</div>
                            <div className="text-[11px] text-dos-muted/90 mt-0.5 truncate">Last active: {new Date(s.lastActive).toLocaleString()}</div>
                          </div>
                          {/* Chevron fades out on hover to make room for the delete button */}
                          <ChevronRight size={15} className={`shrink-0 transition-opacity group-hover:opacity-0 ${active ? 'text-dos-accent' : 'text-dos-muted/60'}`} />
                        </button>
                        {/* Delete — replaces chevron on hover, perfectly centred in the same right slot */}
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); deleteSession(s.id); }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1.5 rounded-lg text-dos-muted hover:text-dos-danger hover:bg-dos-danger/10 transition-all"
                          title="Delete session"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>

          {/* Chat */}
          <section className="flex flex-col min-h-0 bg-white/60 border border-dos-border rounded-2xl overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 space-y-4">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full gap-6">
                  <div className="text-center">
                    <div className="text-4xl mb-3 opacity-40">◎</div>
                    <h3 className="text-sm font-semibold mb-1">Carrot 🥕</h3>
                    <p className="text-xs text-dos-muted">
                      Ask Carrot about blockers, accountability, timelines, and decisions
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 w-full max-w-xl">
                    {(data?.projects?.some((p) => p.project_type === 'campaign') ? SALES_EXAMPLE_QUERIES : EXAMPLE_QUERIES).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendMessage(q)}
                        className="text-left text-xs px-3 py-2.5 rounded-lg bg-dos-surface2 border border-dos-border hover:border-dos-accent/40 transition-all text-dos-muted hover:text-dos-text"
                      >
                        "{q}"
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Messages */}
              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`rounded-xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'max-w-[min(92%,22rem)] border border-dos-accent/20 bg-dos-accent/15 sm:max-w-md'
                        : 'w-full max-w-3xl border border-dos-border bg-dos-surface shadow-sm'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <div className="text-sm whitespace-pre-wrap">{msg.content}</div>
                    ) : (
                      <div className="space-y-3">
                        {/* Out-of-scope notice */}
                        {msg.content?.out_of_scope && (
                          <div className="flex items-start gap-2 rounded-lg border border-dos-muted/30 bg-dos-surface2 px-3 py-2.5 text-xs text-dos-muted">
                            <span className="mt-0.5 shrink-0 text-[11px]">◎</span>
                            <span>
                              <span className="font-semibold text-dos-text">Outside Carrot's scope. </span>
                              Carrot answers questions about your work — blockers, accountability, timelines, and decisions in your workspace. Try asking about a specific task, dependency, or project risk.
                            </span>
                          </div>
                        )}
                        {!msg.content?.out_of_scope && hasStructuredLayout(msg.content) ? (
                          <StructuredAssistantBody content={msg.content} renderAnswer={renderAnswer} />
                        ) : !msg.content?.out_of_scope ? (
                          <>
                            <div className="text-sm leading-relaxed whitespace-pre-wrap">
                              {renderAnswer(msg.content?.answer)}
                            </div>
                            {msg.content?.referenced_nodes?.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 border-t border-dos-border/50 pt-2">
                                {msg.content.referenced_nodes.map((n) => (
                                  <TaskChip key={n.id} id={n.id} title={n.title} status="in_progress" />
                                ))}
                              </div>
                            )}
                          </>
                        ) : null}

                        {/* Action result card */}
                        {msg.content?.action_result && msg.content.action_result.type === 'create_meeting' ? (
                          <CreateMeetingResultCard
                            data={msg.content.action_result.data}
                            onPrepare={(title) => sendMessage(`Prepare for ${title}`)}
                          />
                        ) : msg.content?.action_result && (
                          <div className={`rounded-xl border px-4 py-3 text-xs ${
                            msg.content.action_result.success
                              ? 'border-dos-success/30 bg-dos-success/10'
                              : 'border-dos-danger/30 bg-dos-danger/10'
                          }`}>
                            <div className={`mb-1 text-[11px] font-semibold uppercase tracking-wide ${
                              msg.content.action_result.success ? 'text-dos-success' : 'text-dos-danger'
                            }`}>
                              {msg.content.action_result.success ? 'Done' : 'Failed'}
                            </div>
                            {msg.content.action_result.success && msg.content.action_result.type === 'create_project' && (
                              <div className="space-y-0.5 text-dos-text">
                                <div className="font-medium">{msg.content.action_result.data?.name}</div>
                                {msg.content.action_result.data?.goal && (
                                  <div className="text-dos-muted">{msg.content.action_result.data.goal}</div>
                                )}
                                <div className="mt-1 text-[10px] text-dos-muted">
                                  Project ID: {msg.content.action_result.data?.id}
                                  {msg.content.action_result.data?.target_date && ` · Due ${msg.content.action_result.data.target_date}`}
                                </div>
                              </div>
                            )}
                            {!msg.content.action_result.success && (
                              <div className="text-dos-danger">{msg.content.action_result.error}</div>
                            )}
                          </div>
                        )}

                        {/* Phase 10.1: Meeting prep briefing */}
                        {msg.content?.meeting_prep && (
                          <MeetingPrepCard
                            prep={msg.content.meeting_prep}
                            eventId={msg.content.meeting_prep.event_id}
                          />
                        )}

                        {msg.content?.suggested_action && (
                          <div className="rounded-xl border border-dos-accent/25 bg-dos-accent/10 px-4 py-3 text-xs">
                            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-dos-accent">
                              Suggested
                            </div>
                            <p className="text-sm leading-relaxed text-dos-text">{msg.content.suggested_action}</p>
                          </div>
                        )}

                        {msg.content?.action_intents?.length > 0 && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {msg.content.action_intents.map((intent, j) => {
                              const actionKey = `${i}_${j}`;
                              const busy = actionLoadingKeys.has(actionKey);
                              const Icon = busy ? Loader2 : intentIcon(intent.type);
                              const ic = intentIconClass(intent.type);
                              return (
                                <button
                                  key={j}
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleAction(intent, msg.content, actionKey)}
                                  className={`flex items-start gap-2.5 rounded-xl border bg-dos-surface2/90 px-3 py-2.5 text-left text-xs transition-all ${
                                    busy
                                      ? 'border-dos-border opacity-60 cursor-not-allowed'
                                      : 'border-dos-border hover:border-dos-accent/35 hover:bg-dos-accent/5'
                                  }`}
                                >
                                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${busy ? 'animate-spin text-dos-muted' : ic}`} aria-hidden />
                                  <span className="leading-snug text-dos-text">{intent.description}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {msg.content?.sources && (
                          <div className="border-t border-dos-border/50 pt-2 text-[11px] text-dos-muted">
                            Sources: {msg.content.sources.projects ?? 0} projects,{' '}
                            {msg.content.sources.dependencies ?? 0} dependencies, {msg.content.sources.tasks ?? 0} tasks
                          </div>
                        )}

                        {/* Enhancement 3: Confirmation banner for destructive/impactful actions */}
                        {msg.content?.action_pending_confirm && (
                          <div className="rounded-xl border border-yellow-400/40 bg-yellow-50/70 px-4 py-3 text-xs space-y-2">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-yellow-700">Confirm action</div>
                            {msg.content.action_pending_confirm.type === 'create_meeting' ? (
                              <div className="space-y-1 text-dos-text">
                                <p className="leading-snug">Carrot wants to <strong>schedule a meeting</strong>:</p>
                                <div className="font-medium">{msg.content.action_pending_confirm.payload?.title}</div>
                                {msg.content.action_pending_confirm.payload?.start_datetime && (
                                  <div className="text-dos-muted">
                                    {new Date(msg.content.action_pending_confirm.payload.start_datetime).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                    {msg.content.action_pending_confirm.payload?.end_datetime && ` – ${new Date(msg.content.action_pending_confirm.payload.end_datetime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`}
                                  </div>
                                )}
                                {msg.content.action_pending_confirm.payload?.attendees?.length > 0 && (
                                  <div className="text-dos-muted">Attendees: {msg.content.action_pending_confirm.payload.attendees.join(', ')}</div>
                                )}
                              </div>
                            ) : (
                              <p className="text-dos-text leading-snug">
                                Carrot wants to <strong>{msg.content.action_pending_confirm.type.replace(/_/g, ' ')}</strong>
                                {msg.content.action_pending_confirm.payload?.name
                                  ? ` "${msg.content.action_pending_confirm.payload.name}"`
                                  : msg.content.action_pending_confirm.payload?.title
                                    ? ` "${msg.content.action_pending_confirm.payload.title}"`
                                    : ''}. This action is hard to undo.
                              </p>
                            )}
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => handleAction(
                                  {
                                    type: msg.content.action_pending_confirm.type,
                                    payload: msg.content.action_pending_confirm.payload,
                                    description: `${msg.content.action_pending_confirm.type.replace(/_/g, ' ')} (confirmed)`,
                                  },
                                  msg.content,
                                  `confirm_${i}`
                                )}
                                className="px-3 py-1 rounded-lg bg-yellow-500 text-white text-xs font-medium hover:bg-yellow-600 transition-colors"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => updateActiveSession((s) => ({
                                  ...s,
                                  messages: [...(s.messages || []), { role: 'assistant', content: { answer: 'Action cancelled.', referenced_nodes: [], referenced_people: [], suggested_action: null, action_intents: [] } }],
                                }))}
                                className="px-3 py-1 rounded-lg border border-dos-border text-dos-muted text-xs hover:text-dos-text transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Enhancement 5: Bulk results summary card */}
                        {msg.content?.bulk_results?.length > 0 && (
                          <div className="rounded-xl border border-dos-success/30 bg-dos-success/10 px-4 py-3 text-xs space-y-1.5">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-dos-success">
                              {msg.content.bulk_results.length + (msg.content.action_result?.success ? 1 : 0)} tasks created
                            </div>
                            {msg.content.action_result?.success && msg.content.action_result.data?.title && (
                              <div className="text-dos-text font-medium">{msg.content.action_result.data.title}
                                {msg.content.action_result.data?.ticket_id && (
                                  <span className="ml-1 text-dos-muted font-normal">· {msg.content.action_result.data.ticket_id}</span>
                                )}
                              </div>
                            )}
                            {msg.content.bulk_results.map((br, bi) => (
                              <div key={bi} className={`${br.success ? 'text-dos-text' : 'text-dos-danger'} font-medium`}>
                                {br.success
                                  ? <>{br.data?.title}{br.data?.ticket_id && <span className="ml-1 text-dos-muted font-normal">· {br.data.ticket_id}</span>}</>
                                  : `Failed: ${br.error}`}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <AILabel />
                          {msg.content?.thinking_ms > 0 && (
                            <span className="text-[10px] text-dos-muted">
                              thought for {(msg.content.thinking_ms / 1000).toFixed(1)}s
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Typing indicator */}
              {loading && (
                <div className="flex w-full justify-start">
                  <div className="flex max-w-3xl items-center gap-2 rounded-xl border border-dos-border bg-dos-surface px-4 py-3 shadow-sm">
                    <div className="flex gap-1">
                      <span className="loading-dot w-1.5 h-1.5 rounded-full bg-dos-accent" />
                      <span className="loading-dot w-1.5 h-1.5 rounded-full bg-dos-accent" />
                      <span className="loading-dot w-1.5 h-1.5 rounded-full bg-dos-accent" />
                    </div>
                    <span className="text-xs text-dos-muted">Carrot is thinking… 🥕</span>
                  </div>
                </div>
              )}

              <div ref={scrollRef} />
            </div>

            {/* Input */}
            <div className="px-6 lg:px-6 py-4 border-t border-dos-border bg-white/50">
              <div className="flex gap-2">
                <textarea
                  ref={inputRef}
                  value={input}
                  rows={1}
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${e.target.scrollHeight}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !loading) {
                      e.preventDefault();
                      sendMessage();
                      // Reset height after clearing
                      setTimeout(() => {
                        if (inputRef.current) {
                          inputRef.current.style.height = 'auto';
                          inputRef.current.style.height = '2.25rem';
                        }
                      }, 0);
                      return;
                    }
                    if (e.key === 'Tab' && e.shiftKey) {
                      e.preventDefault();
                      const el = e.target;
                      const start = el.selectionStart;
                      const end = el.selectionEnd;
                      const newVal = input.substring(0, start) + '  ' + input.substring(end);
                      setInput(newVal);
                      setTimeout(() => {
                        el.selectionStart = start + 2;
                        el.selectionEnd = start + 2;
                      }, 0);
                    }
                  }}
                  placeholder="Ask Carrot a question…"
                  className="input-field flex-1 resize-none overflow-hidden"
                  disabled={loading}
                  style={{ minHeight: '2.25rem', maxHeight: '12rem' }}
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || loading}
                  className="btn-primary"
                >
                  Send
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Enhancement 2: Lower-left activity indicator */}
      {activityStatus && (
        <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-dos-border bg-dos-surface px-3 py-2 shadow-md text-xs text-dos-muted pointer-events-none">
          <Loader2 size={12} className="animate-spin text-dos-accent" />
          {activityStatus === 'thinking' ? 'Carrot is thinking… 🥕' : 'Carrot is executing…'}
        </div>
      )}
    </div>
  );
}
