import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useWorkspaceData, apiPost } from '../data/useWorkspaceData';
import { usePageState } from '../data/usePageState';
import { useApp } from '../context/AppContext';
import { PageHeader, AILabel, TaskChip } from '../components/SharedComponents';
import LoadingPhases from '../components/LoadingPhases';
import { Copy, Mail, Check, Send, Loader2, ExternalLink } from 'lucide-react';
import AssistantFab from '../components/AssistantFab';
import { useWorkspaceViewScope, useLeadershipCapabilities, deptMatches } from '../hooks/useWorkspaceScope';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';
import { fetchAuthJSON, API } from '../lib/apiClient';

function ActivityIndicator({ status, daysSince }) {
  const colors = {
    active: 'bg-dos-success',
    at_risk: 'bg-dos-warning',
    inactive: 'bg-dos-danger',
  };
  const labels = {
    active: 'Active',
    at_risk: 'At risk',
    inactive: 'Inactive',
  };

  return (
    <div className="flex items-center gap-2">
      <span className={`w-2 h-2 rounded-full ${colors[status]}`} />
      <span className={`text-xs ${status === 'inactive' ? 'text-dos-danger font-medium' : 'text-dos-muted'}`}>
        {labels[status]} · {daysSince}d ago
      </span>
    </div>
  );
}

export default function EscalationRouter() {
  const location = useLocation();
  const routerPrefillConsumed = useRef(null);
  const { data } = useWorkspaceData();
  const { currentUserId } = useApp();
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const [selectedTask, setSelectedTask] = usePageState('escalation_task', '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = usePageState('escalation_result', null);
  const [error, setError] = useState(null);
  const [editSubject, setEditSubject] = useState('');
  const [editMessage, setEditMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [autoComputePending, setAutoComputePending] = useState(false);
  const [sendLoading, setSendLoading] = useState(false);
  const [sendError, setSendError] = useState(null);
  const [sendSuccess, setSendSuccess] = useState(null);
  const [gmailDraftLoading, setGmailDraftLoading] = useState(false);
  const [gmailDraftUrl, setGmailDraftUrl] = useState(null);
  const [gmailDraftError, setGmailDraftError] = useState(null);

  useEffect(() => {
    if (result?.escalation_message) {
      setEditSubject(result.escalation_message.subject || '');
      setEditMessage(result.escalation_message.message || '');
    }
  }, [result]);

  // Handoff from map/drawer: router state or localStorage (dos:escalation_task; legacy dos:escalation_node).
  useEffect(() => {
    const tid = location.state?.prefill?.task_id || location.state?.prefill?.node_id;
    if (tid) {
      const key = `${location.key || ''}:${tid}`;
      if (routerPrefillConsumed.current !== key) {
        routerPrefillConsumed.current = key;
        setSelectedTask(String(tid));
        setAutoComputePending(true);
      }
    }
  }, [location.state, location.key, setSelectedTask]);

  useEffect(() => {
    const keys = ['dos:escalation_task', 'dos:escalation_node'];
    for (const k of keys) {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed) {
          setSelectedTask(String(parsed));
          setAutoComputePending(true);
        }
        localStorage.removeItem(k);
        break;
      } catch {
        try {
          localStorage.removeItem(k);
        } catch {
          /* ignore */
        }
      }
    }
  }, [setSelectedTask]);

  const blockedOrOverdueAll = useMemo(() => {
    const t = new Date();
    return (data?.tasks || []).filter(
      (n) => n.status === 'blocked' || (n.status !== 'resolved' && n.due_date && new Date(n.due_date) < t)
    );
  }, [data?.tasks]);

  const members = data?.team_members || [];

  const blockedOrOverdue = useMemo(() => {
    if (!canBroadenScope) return blockedOrOverdueAll.filter((n) => n.owner_id === currentUserId);
    if (viewScope === 'organization') return blockedOrOverdueAll;
    if (viewScope === 'department') {
      const me = members.find((m) => m.id === currentUserId);
      const d = me?.department;
      if (!d) return blockedOrOverdueAll.filter((n) => n.owner_id === currentUserId);
      return blockedOrOverdueAll.filter((n) => {
        const owner = members.find((m) => m.id === n.owner_id);
        return deptMatches(d, owner?.department);
      });
    }
    return blockedOrOverdueAll.filter((n) => n.owner_id === currentUserId);
  }, [blockedOrOverdueAll, canBroadenScope, viewScope, currentUserId, members]);

  /** Prefer skip-level manager when primary (direct manager) is flagged inactive. */
  const escalationRecipient = useMemo(() => {
    if (!result) return null;
    if (result.inactive_warning && result.alternative_target) {
      return result.alternative_target;
    }
    return result.primary_target;
  }, [result]);

  async function computeEscalation() {
    if (!selectedTask) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setSendError(null);
    setSendSuccess(null);
    setGmailDraftUrl(null);
    setGmailDraftError(null);

    try {
      const res = await apiPost('/escalation/compute', { task_id: selectedTask });
      setResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!autoComputePending || !selectedTask || loading) return;
    setAutoComputePending(false);
    computeEscalation();
  }, [autoComputePending, selectedTask, loading]);

  async function sendEscalationEmail() {
    if (!selectedTask || !escalationRecipient?.id || !editSubject.trim() || !editMessage.trim()) return;
    setSendLoading(true);
    setSendError(null);
    setSendSuccess(null);
    try {
      const res = await apiPost('/escalation/send-email', {
        task_id: selectedTask,
        target_member_id: escalationRecipient.id,
        subject: editSubject.trim(),
        message: editMessage.trim(),
        user_id: currentUserId || undefined,
      });
      setSendSuccess(`Escalation sent to ${res.sent_to || escalationRecipient.email || escalationRecipient.name}.`);
    } catch (e) {
      setSendError(e?.message || 'Could not send email');
    } finally {
      setSendLoading(false);
    }
  }

  async function openGmailDraft() {
    if (!escalationRecipient?.email || !editSubject.trim() || !editMessage.trim()) return;
    setGmailDraftLoading(true);
    setGmailDraftError(null);
    setGmailDraftUrl(null);
    try {
      const res = await fetchAuthJSON(`${API}/integrations/gmail/create-escalation-draft`, {
        method: 'POST',
        body: JSON.stringify({
          to_email:       escalationRecipient.email,
          subject:        editSubject.trim(),
          body:           editMessage.trim(),
          escalation_id:  `esc_${selectedTask}_${Date.now()}`,
        }),
      });
      setGmailDraftUrl(res.draft_url);
      window.open(res.draft_url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setGmailDraftError(e?.message || 'Could not create Gmail draft');
    } finally {
      setGmailDraftLoading(false);
    }
  }

  async function copyMessage() {
    await navigator.clipboard?.writeText(editMessage || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const summaryTask = result ? (result.task || result.node) : null;

  return (
    <div className="min-h-screen bg-dos-bg text-dos-text w-full min-w-0">
      <PageHeader
        title="Escalation Intelligence"
        subtitle={
          canBroadenScope && viewScope === 'personal'
            ? 'Tasks you own that are blocked or overdue'
            : canBroadenScope && viewScope === 'department'
              ? 'Blocked or overdue tasks owned by people in your department'
              : canBroadenScope && viewScope === 'organization'
                ? 'Blocked or overdue tasks across the organization'
                : 'Compute escalation paths using org chart, activity signals, and AI-drafted messages'
        }
      >
        <div className="flex flex-wrap items-center gap-2 justify-end">
          <WorkspaceScopeToggle
            value={viewScope}
            onChange={setViewScope}
            canShow={canBroadenScope}
            broadScopeTarget={broadScopeTarget}
          />
          <AILabel />
        </div>
      </PageHeader>

      <div className="p-6 lg:p-8 w-full max-w-none min-w-0">
        {/* Task selector */}
        <div className="card mb-6">
          <div className="text-xs text-dos-muted uppercase tracking-wider mb-2">Select blocked or overdue task</div>
          <div className="flex gap-3">
            <select
              className="input-field flex-1"
              value={selectedTask}
              onChange={(e) => setSelectedTask(e.target.value)}
            >
              <option value="">Choose a task…</option>
              {blockedOrOverdue.map((n) => (
                <option key={n.id} value={n.id}>
                  [{n.status}] {n.title}
                </option>
              ))}
            </select>
            <button className="btn-primary" onClick={computeEscalation} disabled={loading || !selectedTask}>
              Compute Path
            </button>
          </div>
          {blockedOrOverdue.length === 0 && (
            <div className="text-xs text-dos-muted mt-2 flex items-center gap-1.5">
              <span className="text-dos-warning">?</span>
              No blocked or overdue tasks found — all items are on track.
            </div>
          )}
        </div>

        <LoadingPhases
          phases={['Traversing org chart', 'Checking activity signals', 'Drafting escalation message']}
          active={loading}
        />

        {error && (
          <div className="card border-dos-danger/40 mb-6">
            <div className="text-dos-danger text-sm">{error}</div>
          </div>
        )}

        {result && (
          <div className="space-y-4">
            {/* Task summary */}
            <div className="card">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium">{summaryTask.title}</div>
                  <div className="text-xs text-dos-muted mt-1">
                    Status: <span className="text-dos-danger">{summaryTask.status}</span>
                    {summaryTask.days_overdue > 0 && (
                      <span className="text-dos-danger ml-2">· {summaryTask.days_overdue} days overdue</span>
                    )}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-dos-muted">Owner</div>
                  <div className="text-sm font-medium">{result.owner?.name}</div>
                  <div className="text-xs text-dos-muted">{result.owner?.role}</div>
                </div>
              </div>
            </div>

            {/* Inactive warning */}
            {result.inactive_warning && (
              <div className="card border-dos-danger/40 bg-dos-danger/5">
                <div className="flex items-center gap-2 text-dos-danger text-sm font-medium mb-1">
                  <span>⚠</span> Primary escalation target is inactive
                </div>
                <div className="text-xs text-dos-muted">
                  {result.primary_target?.name} has been inactive for {result.primary_target?.days_since_active} days.
                  {result.alternative_target && (
                    <span>
                      {' '}
                      The escalation email will be sent to{' '}
                      <strong className="text-dos-accent">{result.alternative_target.name}</strong>
                      {' '}({result.alternative_target.role}), matching the &quot;To&quot; line below.
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Escalation chain */}
            <div className="card">
              <div className="text-xs text-dos-muted uppercase tracking-wider mb-4">Escalation Chain</div>
              <div className="space-y-3">
                {result.escalation_chain?.map((person, i) => (
                  <div key={person.id} className="flex items-center gap-4">
                    {/* Connector line */}
                    <div className="flex flex-col items-center w-6">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        i === 0 ? 'bg-dos-accent text-white' :
                        person.activity_status === 'inactive' ? 'bg-dos-danger/20 text-dos-danger border border-dos-danger/40' :
                        'bg-dos-surface2 text-dos-muted border border-dos-border'
                      }`}>
                        {i + 1}
                      </div>
                      {i < result.escalation_chain.length - 1 && (
                        <div className="w-px h-4 bg-dos-border" />
                      )}
                    </div>
                    <div className="flex-1 flex items-center justify-between p-3 rounded-lg bg-dos-surface2/60">
                      <div>
                        <div className="text-sm font-medium">{person.name}</div>
                        <div className="text-xs text-dos-muted">{person.role} · {person.department}</div>
                      </div>
                      <ActivityIndicator status={person.activity_status} daysSince={person.days_since_active} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Downstream impact */}
            {result.downstream_impact?.length > 0 && (
              <div className="card">
                <div className="text-xs text-dos-muted uppercase tracking-wider mb-3">
                  Downstream impact ({result.downstream_impact.length} tasks affected)
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.downstream_impact.map((n) => (
                    <TaskChip key={n.id} id={n.id} title={n.title} status={n.status} />
                  ))}
                </div>
              </div>
            )}

            {/* Escalation message compose */}
            <div className="card border-dos-accent/20 space-y-3">
              <div className="flex items-center gap-2">
                <Mail size={14} className="text-dos-accent" />
                <span className="text-sm font-medium">Compose Escalation Email</span>
                <span className="text-[10px] text-dos-muted ml-auto">AI-drafted · edit before sending</span>
              </div>

              {escalationRecipient && (
                <div className="text-xs text-dos-muted">
                  To: <span className="text-dos-text font-medium">{escalationRecipient.name}</span>
                  {escalationRecipient.email ? (
                    <span className="text-dos-muted/60 ml-1">&lt;{escalationRecipient.email}&gt;</span>
                  ) : (
                    <span className="text-dos-warning ml-1">(no email on file — add in team directory)</span>
                  )}
                </div>
              )}

              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Subject</div>
                <input
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="input-field text-sm"
                  placeholder="Subject line..."
                />
              </div>

              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Message</div>
                <textarea
                  value={editMessage}
                  onChange={(e) => setEditMessage(e.target.value)}
                  rows={8}
                  className="input-field text-sm resize-none leading-relaxed"
                  placeholder="Message body..."
                />
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn-primary flex items-center gap-1.5 text-xs"
                    onClick={sendEscalationEmail}
                    disabled={
                      sendLoading ||
                      !escalationRecipient?.id ||
                      !escalationRecipient?.email ||
                      !editSubject.trim() ||
                      !editMessage.trim()
                    }
                  >
                    {sendLoading ? (
                      <Loader2 size={12} className="animate-spin" aria-hidden />
                    ) : (
                      <Send size={12} aria-hidden />
                    )}
                    Send escalation
                  </button>

                  {/* Gmail Draft button — shown when Google is connected */}
                  {data?.google_integration?.connected && (
                    <button
                      type="button"
                      className="btn-secondary flex items-center gap-1.5 text-xs"
                      onClick={openGmailDraft}
                      disabled={
                        gmailDraftLoading ||
                        !escalationRecipient?.email ||
                        !editSubject.trim() ||
                        !editMessage.trim()
                      }
                      title="Save as Gmail draft — opens in a new tab for you to review and send"
                    >
                      {gmailDraftLoading ? (
                        <Loader2 size={12} className="animate-spin" aria-hidden />
                      ) : (
                        <ExternalLink size={12} aria-hidden />
                      )}
                      {gmailDraftUrl ? 'Open draft again →' : 'Open Gmail Draft →'}
                    </button>
                  )}

                  <button
                    type="button"
                    className="btn-secondary flex items-center gap-1.5 text-xs"
                    onClick={copyMessage}
                  >
                    {copied ? <Check size={12} className="text-dos-success" /> : <Copy size={12} />}
                    {copied ? 'Copied!' : 'Copy message'}
                  </button>
                </div>

                {/* Gmail draft feedback */}
                {gmailDraftError && (
                  <div className="text-xs text-dos-danger bg-dos-danger/10 border border-dos-danger/20 rounded-lg px-2 py-1.5">
                    Gmail draft failed: {gmailDraftError}
                  </div>
                )}
                {gmailDraftUrl && !gmailDraftError && (
                  <div className="text-xs text-dos-success bg-dos-success/10 border border-dos-success/20 rounded-lg px-2 py-1.5 flex items-center gap-1.5">
                    <Check size={11} />
                    Draft saved in Gmail.{' '}
                    <a href={gmailDraftUrl} target="_blank" rel="noopener noreferrer" className="underline">
                      Open →
                    </a>
                  </div>
                )}

                {sendError && (
                  <div className="text-xs text-dos-danger bg-dos-danger/10 border border-dos-danger/20 rounded-lg px-2 py-1.5">
                    {sendError}
                  </div>
                )}
                {sendSuccess && (
                  <div className="text-xs text-dos-success bg-dos-success/10 border border-dos-success/20 rounded-lg px-2 py-1.5">
                    {sendSuccess}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <AssistantFab />
    </div>
  );
}
