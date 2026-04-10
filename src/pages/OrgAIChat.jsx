import React, { useState, useRef, useEffect } from 'react';
import { Plus, FileText, ChevronRight, ArrowUpRight, Hand, Search, Trash2, X } from 'lucide-react';
import { useWorkspaceData, apiPost } from '../data/useWorkspaceData';
import { usePageState } from '../data/usePageState';
import { TaskChip, AILabel } from '../components/SharedComponents';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useWorkspaceViewScope, useLeadershipCapabilities } from '../hooks/useWorkspaceScope';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';

const EXAMPLE_QUERIES = [
  'What is blocking the most people right now?',
  'Who should I escalate the DPIA to?',
  'Why is this project behind schedule?',
  'What did we decide about the Redis cache?',
  'Who is most responsible for the current delay?',
  'When will the model training start?',
];

function intentIcon(type) {
  const t = String(type || '').toLowerCase();
  if (t === 'escalate') return ArrowUpRight;
  if (t === 'nudge') return Hand;
  if (t === 'schedule') return Search;
  return Search;
}

function intentIconClass(type) {
  const t = String(type || '').toLowerCase();
  if (t === 'escalate') return 'text-dos-accent';
  if (t === 'nudge') return 'text-orange-500';
  return 'text-dos-blue';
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
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const selectedUser = currentUserId;
  const [activeSessionId, setActiveSessionId] = usePageState('chat_session', null);
  const [storedSessions, setStoredSessions] = usePageState(`aurora_sessions_${selectedUser || 'default'}`, []);
  const [sessions, setSessions] = useState(storedSessions || []);
  const [input, setInput] = useState('');
  const [sessionSearch, setSessionSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const location = useLocation();
  const newSessionParam = new URLSearchParams(location.search).get('newSession');
  const prefillText = location.state?.prefill || null;

  // Refs to prevent duplicate session creation across effect re-runs
  const seededRef = useRef(false);
  const handledNewSessionRef = useRef(null);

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
  }, [prefillText, selectedUser, setActiveSessionId]);

  // ── Seed initial sessions once, when team data is available ──────────────────
  useEffect(() => {
    if (!data?.team_members?.length) return;
    if (seededRef.current) return;
    seededRef.current = true;

    if (storedSessions && storedSessions.length) {
      // Restore persisted sessions; create a new one if FAB was clicked
      if (newSessionParam && handledNewSessionRef.current !== newSessionParam) {
        handledNewSessionRef.current = newSessionParam;
        const newId = `sess_new_${newSessionParam}`;
        // Guard against StrictMode double-invoke: only prepend if not already present
        const already = storedSessions.some(s => s.id === newId);
        if (!already) {
          const newSession = { id: newId, user_id: selectedUser, title: 'New session', lastActive: Date.now(), messages: [] };
          setSessions([newSession, ...storedSessions]);
        } else {
          setSessions(storedSessions);
        }
        setActiveSessionId(newId);
      } else {
        setSessions(storedSessions);
        // Only reset active session if current one doesn't exist in stored sessions
        if (!storedSessions.find(s => s.id === activeSessionId)) {
          setActiveSessionId(storedSessions[0]?.id ?? null);
        }
      }
      return;
    }

    const now = Date.now();
    const seedSessions = [
      {
        id: 'sess_aurora',
        user_id: selectedUser,
        title: 'Project Aurora delays',
        lastActive: now - 1000 * 60 * 7,
        messages: [
          { role: 'user', content: EXAMPLE_QUERIES[0] },
          {
            role: 'assistant',
            content: {
              response_title: 'CURRENT BLOCKERS IMPACTING PROGRESS',
              blockers: [
                {
                  title: 'VPC Peering Delay',
                  owner: 'Ibrahim Yusuf',
                  impact: 'Blocker for infrastructure and model training.',
                  status: 'Unresponsive for 11+ days',
                },
                {
                  title: "Integrate Stride's webhook for fraud report ingestion",
                  owner: 'Janet Adu',
                  impact: "Blocked by 'Integration with Korapay Payment Gateway' (task_012).",
                  status: '',
                },
                {
                  title: 'Model Retraining Pipeline',
                  owner: 'Tunde Adeyemi',
                  impact: "Blocked due to dependencies on 'Model scoring API integration'.",
                  status: '',
                },
              ],
              impact_summary:
                'These blockers are affecting several team members and tasks, including Janet Adu (task_021) and Tunde Adeyemi (task_022).',
              action_tags: [
                "Integrate Stride's webhook for fraud report ingestion",
                'Model retraining pipeline (automated monthly)',
              ],
              answer: '',
              referenced_nodes: [],
              referenced_people: [],
              suggested_action:
                'Ask leadership to escalate Ibrahim Yusuf’s responsiveness on VPC peering so infra can unblock downstream model work.',
              action_intents: [
                {
                  type: 'escalate',
                  target: 'management',
                  description: 'Resolve VPC peering delay by involving higher management.',
                },
                {
                  type: 'nudge',
                  target: 'Janet Adu',
                  description: "Prompt progress on Stride's webhook as soon as integration is ready.",
                },
                {
                  type: 'check',
                  target: 'pipeline',
                  description: 'Check if any part of the model retraining pipeline can proceed independently.',
                },
              ],
              sources: { projects: 1, dependencies: 2, tasks: 2 },
            },
          },
        ],
      },
      {
        id: 'sess_dpia',
        user_id: selectedUser,
        title: 'Who should I escalate DPIA?',
        lastActive: now - 1000 * 60 * 60 * 3,
        messages: [
          { role: 'user', content: EXAMPLE_QUERIES[1] },
          {
            role: 'assistant',
            content: {
              answer:
                'The escalation should go to the **person accountable for DPIA sign-off**, since the critical path is being held by a downstream dependency. I also see at least one approval-gate item pending that is likely blocked on documentation review.\n\nStart by escalating the approver for the DPIA, then schedule a short review meeting to reduce waiting time.',
              referenced_nodes: [],
              referenced_people: [],
              suggested_action: 'Escalate the DPIA approval gate and schedule a 30-minute review within 24 hours.',
              action_intents: [{ type: 'escalate', target: 'DPIA approver', description: 'Send escalation nudge to the DPIA accountable approver.' }],
              sources: { projects: 1, dependencies: 1, tasks: 1 },
            },
          },
        ],
      },
      {
        id: 'sess_redis',
        user_id: selectedUser,
        title: 'Redis cache decision',
        lastActive: now - 1000 * 60 * 60 * 27,
        messages: [
          { role: 'user', content: EXAMPLE_QUERIES[3] },
          {
            role: 'assistant',
            content: {
              answer:
                'The Redis cache decision should prioritize **consistency and time-to-recover**. For the current state, the risk is not the cache itself, but the dependency chain behind the data freshness validation.\n\nConfirm the ownership for the validation step, then set a short rollout window with a rollback plan.',
              referenced_nodes: [],
              referenced_people: [],
              suggested_action: 'Confirm validation ownership and plan a guarded Redis rollout with rollback.',
              action_intents: [],
              sources: { projects: 1, dependencies: 1, tasks: 1 },
            },
          },
        ],
      },
    ];

    if (newSessionParam && handledNewSessionRef.current !== newSessionParam) {
      handledNewSessionRef.current = newSessionParam;
      const newId = `sess_new_${newSessionParam}`;
      const newSession = { id: newId, user_id: selectedUser, title: 'New session', lastActive: now, messages: [] };
      // Guard against StrictMode double-invoke: only prepend if not already present
      setSessions((prev) => {
        const base = prev.length ? prev : seedSessions;
        if (base.some(s => s.id === newId)) return base;
        return [newSession, ...base];
      });
      setActiveSessionId(newId);
    } else {
      setSessions(seedSessions);
      setActiveSessionId(seedSessions[0]?.id ?? null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.team_members?.length]); // intentionally minimal — seededRef prevents re-runs

  // Persist sessions to localStorage whenever they change
  useEffect(() => {
    if (sessions.length > 0) setStoredSessions(sessions);
  }, [sessions, setStoredSessions]);

  // Handle FAB clicks after initial seed — each unique newSessionParam creates one session
  useEffect(() => {
    if (!newSessionParam) return;
    if (!seededRef.current) return; // seed hasn't run yet — seed effect handles first session
    if (handledNewSessionRef.current === newSessionParam) return; // already handled this param
    handledNewSessionRef.current = newSessionParam;

    const newId = `sess_new_${newSessionParam}`;
    const newSession = { id: newId, user_id: selectedUser, title: 'New session', lastActive: Date.now(), messages: [] };
    setSessions((prev) => {
      if (prev.some(s => s.id === newId)) return prev; // StrictMode guard
      return [newSession, ...prev];
    });
    setActiveSessionId(newId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newSessionParam]); // only fire when the FAB param itself changes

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

      updateActiveSession((s) => ({
        ...s,
        lastActive: Date.now(),
        messages: [...(s.messages || []), { role: 'assistant', content: res }],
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
    }
  };

  const handleAction = (intent) => {
    updateActiveSession((s) => ({
      ...s,
      lastActive: Date.now(),
      messages: [
        ...(s.messages || []),
        {
          role: 'assistant',
          content: {
            answer: `✅ Action executed (mock): ${intent.description}`,
            referenced_nodes: [],
            referenced_people: [],
            suggested_action: null,
            action_intents: [],
          },
        },
      ],
    }));
  };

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

            <div className="mt-3 relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-dos-muted pointer-events-none" />
              <input
                value={sessionSearch}
                onChange={(e) => setSessionSearch(e.target.value)}
                placeholder="Search sessions…"
                className="input-field w-full pl-7 pr-8 text-xs py-2"
              />
              {sessionSearch.trim() && (
                <button
                  type="button"
                  onClick={() => setSessionSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-dos-muted hover:text-dos-text hover:bg-dos-surface2"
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
                    {EXAMPLE_QUERIES.map((q) => (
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
                              const Icon = intentIcon(intent.type);
                              const ic = intentIconClass(intent.type);
                              return (
                                <button
                                  key={j}
                                  type="button"
                                  onClick={() => handleAction(intent)}
                                  className="flex items-start gap-2.5 rounded-xl border border-dos-border bg-dos-surface2/90 px-3 py-2.5 text-left text-xs transition-all hover:border-dos-accent/35 hover:bg-dos-accent/5"
                                >
                                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ic}`} aria-hidden />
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

                        <AILabel />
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
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                  placeholder="Ask Carrot a question…"
                  className="input-field flex-1"
                  disabled={loading}
                />
                <button onClick={() => sendMessage()} disabled={!input.trim() || loading} className="btn-primary">
                  Send
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
