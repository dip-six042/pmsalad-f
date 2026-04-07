import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle, Layers } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceData, useMeetingTranscript, apiPost, API } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { usePageState } from '../data/usePageState';
import { useApp } from '../context/AppContext';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { MEETINGS_AI_MANAGERS_ROLES, readStoredAuthUser } from '../lib/workspaceRole';
import { useTerminology } from '../hooks/useTerminology';
import LoadingPhases from '../components/LoadingPhases';
import LogoActionOverlay from '../components/LogoActionOverlay';
import SmartCommitModal from '../components/SmartCommitModal';
import { ConfidenceBadge, AILabel, TypeBadge, PageHeader } from '../components/SharedComponents';
import AssistantFab from '../components/AssistantFab';

// ── Post-commit ownership confirmation ───────────────────────────────────────
function OwnershipConfirmation({ ownership, onDone }) {
  const { Ts } = useTerminology();
  const [accepted, setAccepted] = useState(new Set());

  const toggle = (id) => {
    setAccepted((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const NodeRow = ({ node, yours }) => {
    const isAccepted = accepted.has(node.id);
    const typeColors = {
      internal:      'bg-blue-500/15 text-blue-400 border-blue-500/25',
      external:      'bg-teal-500/15 text-teal-400 border-teal-500/25',
      approval_gate: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
    };
    const typeLabel = { internal: 'Task', external: 'Dependency', approval_gate: 'Approval Gate' };

    return (
      <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border transition-all ${
        yours && isAccepted
          ? 'border-dos-success/40 bg-dos-success/5'
          : 'border-dos-border bg-dos-surface2'
      }`}>
        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${typeColors[node.type] || typeColors.internal}`}>
          {typeLabel[node.type] || 'Task'}
        </span>
        <span className="text-sm font-medium text-dos-text flex-1 min-w-0 truncate">{node.title}</span>
        {yours ? (
          <button
            onClick={() => toggle(node.id)}
            className={`text-xs px-3 py-1.5 rounded-lg font-medium transition-all shrink-0 ${
              isAccepted
                ? 'bg-dos-success text-white'
                : 'bg-dos-success/10 text-dos-success border border-dos-success/30 hover:bg-dos-success/20'
            }`}
          >
            {isAccepted ? '✓ Accepted' : 'Accept Ownership'}
          </button>
        ) : (
          <span className="text-xs text-dos-muted shrink-0">{node.owner_name || 'Unassigned'}</span>
        )}
      </div>
    );
  };

  return (
    <div className="card border-dos-success/30 space-y-5">
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-dos-success/15 flex items-center justify-center text-dos-success shrink-0">
          <CheckCircle size={18} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-dos-success">
            {(ownership.assigned_to_you?.length || 0) + (ownership.others?.length || 0)} {Ts} committed to project
          </h3>
          <p className="text-xs text-dos-muted mt-0.5">
            Review ownership and confirm {Ts} assigned to you.
          </p>
        </div>
      </div>

      {/* Assigned to you */}
      {ownership.assigned_to_you?.length > 0 && (
        <div>
          <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-2">
            Assigned to You ({ownership.assigned_to_you.length})
          </div>
          <div className="space-y-2">
            {ownership.assigned_to_you.map((n) => (
              <NodeRow key={n.id} node={n} yours />
            ))}
          </div>
        </div>
      )}

      {/* Others */}
      {ownership.others?.length > 0 && (
        <div>
          <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-2">
            Others ({ownership.others.length})
          </div>
          <div className="space-y-2">
            {ownership.others.map((n) => (
              <NodeRow key={n.id} node={n} yours={false} />
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center gap-3 pt-2 border-t border-dos-border">
        <Link
          to="/execution/map"
          className="flex items-center gap-1.5 text-xs text-dos-accent hover:text-dos-accent/80 font-medium transition-colors"
        >
          View in Execution Map
          <ArrowRight size={12} />
        </Link>
        <button onClick={onDone} className="btn-secondary text-xs px-4 py-2 ml-auto">
          Done
        </button>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
// ── Project selector ──────────────────────────────────────────────────────────
function ProjectSelector({ value, onChange }) {
  const { data: projectsData } = useQuery({
    queryKey: ['projects'],
    queryFn: () => fetchAuthJSON(`${API}/projects`),
  });
  const projects = projectsData?.projects || [];

  return (
    <div className="flex items-center gap-2">
      <Layers size={13} className="text-dos-accent shrink-0" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 w-full min-w-0 input-field text-sm"
      >
        <option value="">Select project context…</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} {p.status !== 'active' ? `(${p.status})` : ''}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function MeetingExtract() {
  const { workspaceRole } = useWorkspacePersona();
  const canAccessMeetingsAI = MEETINGS_AI_MANAGERS_ROLES.includes(workspaceRole);
  const { data } = useWorkspaceData();
  const { currentUserId, selectedProjectId, setSelectedProjectId } = useApp();
  const authUser = readStoredAuthUser();
  const actorUserId = currentUserId || authUser?.teamMemberId || authUser?.id || null;
  const [selectedMeeting, setSelectedMeeting] = usePageState('extract_meeting', '');
  const [customTranscript, setCustomTranscript] = usePageState('extract_transcript', '');
  const [useCustom, setUseCustom] = usePageState('extract_use_custom', false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [approvedItems, setApprovedItems] = useState(new Set());
  const [showCommitModal, setShowCommitModal] = useState(false);
  const [commitResult, setCommitResult] = useState(null);
  const [commitLoading, setCommitLoading] = useState(false);
  const [error, setError] = useState(null);

  const { data: meetingData } = useMeetingTranscript(selectedMeeting);

  // selectedProjectId from AppContext — shared with ExecutionMap so they stay in sync
  // Falls back to first available project if none explicitly selected
  const projectId = selectedProjectId || (data?.projects?.[0]?.id) || null;

  const handleExtract = async () => {
    const transcript = useCustom ? customTranscript : meetingData?.raw_transcript_text;
    if (!transcript) return;
    if (!actorUserId) {
      setError('Sign in to run meeting extraction.');
      return;
    }

    setLoading(true);
    setResult(null);
    setError(null);
    setApprovedItems(new Set());
    setCommitResult(null);

    try {
      const res = await apiPost('/meeting/extract', {
        transcript,
        project_id: projectId,
        user_id: actorUserId,
      });

      if (res.duplicate && res.processing) {
        setError(res.message);
      } else if (res.duplicate && res.existing_result) {
        setResult({ extraction: res.existing_result, sensitivity: { sensitive: false }, fingerprint: 'cached' });
      } else {
        setResult(res);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleApproval = (idx) => {
    setApprovedItems((prev) => {
      const next = new Set(prev);
      next.has(idx) ? next.delete(idx) : next.add(idx);
      return next;
    });
  };

  // Re-index intelligence arrays to match approved-only items
  const getApprovedData = () => {
    const items = result?.extraction?.items || [];
    const approvedIndices = [...approvedItems].sort((a, b) => a - b);
    const approvedItemsList = approvedIndices.map((i) => items[i]);

    const reindex = (origIdx) => approvedIndices.indexOf(origIdx);

    const workflowOrder = (result?.workflow_order || [])
      .filter((i) => approvedItems.has(i))
      .map(reindex);

    const connections = (result?.connections || [])
      .filter((c) => approvedItems.has(c.from_idx) && approvedItems.has(c.to_idx))
      .map((c) => ({ ...c, from_idx: reindex(c.from_idx), to_idx: reindex(c.to_idx) }));

    const attachSuggestions = (result?.attach_suggestions || [])
      .filter((a) => approvedItems.has(a.item_idx))
      .map((a) => ({ ...a, item_idx: reindex(a.item_idx) }));

    const peopleMatches = (result?.people_matches || [])
      .map((p) => ({
        ...p,
        item_indices: (p.item_indices || []).filter((i) => approvedItems.has(i)).map(reindex),
      }))
      .filter((p) => p.item_indices.length > 0);

    return { approvedItemsList, workflowOrder, connections, attachSuggestions, peopleMatches };
  };

  const handleCommit = async (payload) => {
    if (!actorUserId) {
      setError('Sign in to commit meeting items.');
      return;
    }
    setCommitLoading(true);
    try {
      // Apply accepted existing-task updates first (PATCH each node individually)
      for (const upd of (payload.accepted_task_updates || [])) {
        const changes = upd.changes || {};
        const patchBody = {};
        if (changes.status) patchBody.status = changes.status === 'done' ? 'resolved' : changes.status;
        if (changes.description) patchBody.description = changes.description;
        if (changes.priority) patchBody.priority = changes.priority;
        if (Object.keys(patchBody).length > 0) {
          await fetchAuthJSON(`${API}/tasks/${upd.node_id}`, {
            method: 'PATCH',
            body: JSON.stringify({ ...patchBody, user_id: actorUserId }),
          }).catch(() => {});
        }
        // Add subtask as a new task linked to the parent
        if (changes.new_subtask) {
          const parent = (data?.tasks || []).find((n) => n.id === upd.node_id);
          await fetchAuthJSON(`${API}/tasks`, {
            method: 'POST',
            body: JSON.stringify({
              title: changes.new_subtask,
              parent_node_id: upd.node_id,
              project_id: parent?.project_id || null,
              user_id: actorUserId,
            }),
          }).catch(() => {});
        }
      }

      const res = await apiPost('/meeting/commit', {
        approved_items: payload.approved_items,
        meeting_id: selectedMeeting || 'custom',
        committed_by: actorUserId,
        people_resolutions: payload.people_resolutions,
        new_people: payload.new_people || {},
        connections: payload.connections,
        attach_suggestions: payload.attach_suggestions,
        fingerprint: payload.fingerprint,
        project_overrides: payload.project_overrides || {},
      });
      setCommitResult(res);
      setShowCommitModal(false);
    } catch (err) {
      setError(err.message);
      setShowCommitModal(false);
    } finally {
      setCommitLoading(false);
    }
  };

  const approvedData = showCommitModal ? getApprovedData() : null;
  const extraction = result?.extraction;
  const sensitivity = result?.sensitivity;
  const selectedProject = (data?.projects || []).find((p) => p.id === projectId);
  const projectName = selectedProject?.name || (data?.projects?.[0]?.name) || 'Selected Project';
  const existingNodes = (data?.tasks || [])
    .filter((n) => n.status !== 'resolved')
    .map((n) => ({ id: n.id, title: n.title, phase: n.phase, status: n.status }));

  const brandedMessage = commitLoading
    ? 'Committing items to your project…'
    : loading
      ? 'Analyzing transcript with AI…'
      : '';

  if (!canAccessMeetingsAI) {
    return (
      <div className="flex flex-col min-h-full w-full min-w-0">
        <PageHeader title="Meetings AI" subtitle="Transcript extraction" />
        <div className="flex-1 p-8 text-center">
          <p className="text-sm text-dos-muted max-w-md mx-auto">
            You don&apos;t have access to Meetings AI. If you need it, ask your manager.
          </p>
          <Link to="/" className="inline-block mt-4 text-xs text-dos-accent hover:underline">
            Back to Home
          </Link>
        </div>
        <AssistantFab />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-full w-full min-w-0">
      <LogoActionOverlay open={loading || commitLoading} message={brandedMessage} />
      <PageHeader
        title="Meeting Transcript Extraction"
        subtitle="Extract structured tasks, decisions, and risks from meeting transcripts"
      />

      <div className="flex-1 overflow-y-auto p-6 lg:p-8 w-full min-w-0 space-y-4">

        {/* Input */}
        {!commitResult && (
          <div className="card">
            {/* Project context selector — always visible */}
            <div className="mb-4 pb-4 border-b border-dos-border">
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2">Project Context</div>
              <ProjectSelector value={selectedProjectId || ''} onChange={setSelectedProjectId} />
              {selectedProjectId && (
                <div className="text-[10px] text-dos-muted mt-1.5">
                  The AI will use this project’s tasks, goal, and constraints to extract and classify meeting items.
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 mb-4">
              <button
                onClick={() => setUseCustom(false)}
                className={`text-xs px-3 py-1.5 rounded-md transition-all ${!useCustom ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
              >
                Pre-loaded Transcript
              </button>
              <button
                onClick={() => setUseCustom(true)}
                className={`text-xs px-3 py-1.5 rounded-md transition-all ${useCustom ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
              >
                Paste Custom
              </button>
            </div>

            {!useCustom ? (
              <select
                value={selectedMeeting}
                onChange={(e) => setSelectedMeeting(e.target.value)}
                className="input-field mb-3"
              >
                <option value="">Select a meeting transcript…</option>
                {data?.meetings?.map((m) => (
                  <option key={m.meeting_id} value={m.meeting_id}>
                    {m.title} — {m.date}
                  </option>
                ))}
              </select>
            ) : (
              <textarea
                value={customTranscript}
                onChange={(e) => setCustomTranscript(e.target.value)}
                placeholder="Paste your meeting transcript here…"
                rows={6}
                className="input-field mb-3 resize-y"
              />
            )}

            {meetingData && !useCustom && (
              <div className="bg-dos-surface2 rounded-lg p-4 mb-3 max-h-48 overflow-y-auto">
                <div className="text-xs text-dos-muted mb-2 font-medium">Transcript Preview</div>
                <pre className="text-xs text-dos-text/80 whitespace-pre-wrap font-sans leading-relaxed">
                  {meetingData.raw_transcript_text.slice(0, 800)}…
                </pre>
              </div>
            )}

            <button
              onClick={handleExtract}
              disabled={loading || (!selectedMeeting && !useCustom) || (useCustom && !customTranscript.trim())}
              className="btn-primary"
            >
              Extract Items
            </button>
          </div>
        )}

        {/* Loading */}
        <LoadingPhases
          active={loading}
          phases={[
            'Reading transcript…',
            'Scanning for sensitive content…',
            'Identifying tasks, decisions & risks…',
            'Matching owners against org roster…',
            'Generating workflow order & connections…',
          ]}
        />

        {/* Error */}
        {error && (
          <div className="card border-dos-danger/40">
            <div className="text-sm text-dos-danger">{error}</div>
          </div>
        )}

        {/* Ownership confirmation (post-commit) */}
        {commitResult?.success && commitResult?.ownership && (
          <OwnershipConfirmation
            ownership={commitResult.ownership}
            onDone={() => { setCommitResult(null); setResult(null); setApprovedItems(new Set()); }}
          />
        )}

        {/* Extraction results */}
        {extraction && !commitResult && (
          <div className="space-y-4">
            <AILabel />

            {/* Sensitivity */}
            {sensitivity?.sensitive && (
              <div className="card border-dos-warning/40 bg-dos-warning/5">
                <div className="text-sm font-semibold text-dos-warning mb-1">⚠ Sensitive Content Detected</div>
                <div className="text-xs text-dos-muted">
                  Signals: {sensitivity.signals?.join(', ')} · Severity: {sensitivity.severity}
                </div>
              </div>
            )}

            {/* Decisions */}
            {extraction.decisions?.length > 0 && (
              <div className="card border-l-2 border-l-dos-blue">
                <h3 className="text-sm font-semibold text-dos-blue mb-3">
                  Key Decisions ({extraction.decisions.length})
                </h3>
                {extraction.decisions.map((d, i) => (
                  <div key={i} className="flex items-start gap-3 py-2 border-b border-dos-border/50 last:border-0">
                    <span className="text-dos-blue mt-0.5">◆</span>
                    <div className="flex-1">
                      <div className="text-sm">{d.text}</div>
                      <div className="text-xs text-dos-muted mt-1">By: {d.made_by}</div>
                    </div>
                    <ConfidenceBadge score={d.confidence} />
                  </div>
                ))}
              </div>
            )}

            {/* Risks */}
            {extraction.risks?.length > 0 && (
              <div className="card border-l-2 border-l-dos-danger">
                <h3 className="text-sm font-semibold text-dos-danger mb-3">
                  Risk Flags ({extraction.risks.length})
                </h3>
                {extraction.risks.map((r, i) => (
                  <div key={i} className="flex items-start gap-3 py-2 border-b border-dos-border/50 last:border-0">
                    <span className="text-dos-danger mt-0.5">▲</span>
                    <div className="flex-1">
                      <div className="text-sm">{r.text}</div>
                      {r.impacted_nodes?.length > 0 && (
                        <div className="text-xs text-dos-muted mt-1">Impacts: {r.impacted_nodes.join(', ')}</div>
                      )}
                    </div>
                    <span className={`badge ${r.severity === 'high' ? 'badge-risk' : 'badge-task'}`}>{r.severity}</span>
                  </div>
                ))}
              </div>
            )}

            {/* No items found */}
            {extraction.items?.length === 0 && (
              <div className="card border-dos-muted/30">
                <div className="text-sm text-dos-muted text-center py-2">
                  No actionable items found in this transcript. Try a transcript that contains clear task assignments, blockers, or approvals.
                </div>
              </div>
            )}

            {/* Items to approve */}
            {extraction.items?.length > 0 && (
              <div className="card">
                <div className="mb-4 rounded-xl border border-dos-accent/25 bg-dos-accent/5 px-3.5 py-2.5">
                  <div className="text-[11px] text-dos-text leading-relaxed">
                    Only actionable items are committed to the graph. Tasks go to assignees, dependencies go to dependency owners, and approvals are routed to approver/requester inboxes on Home for review.
                  </div>
                </div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold">
                    Extracted Items ({extraction.items.length})
                  </h3>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => {
                        const all = new Set(extraction.items.map((_, i) => i));
                        setApprovedItems(approvedItems.size === all.size ? new Set() : all);
                      }}
                      className="text-xs text-dos-muted hover:text-dos-accent transition-colors"
                    >
                      {approvedItems.size === extraction.items.length ? 'Deselect all' : 'Select all'}
                    </button>
                    <span className="text-xs text-dos-muted">👍 to approve</span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {extraction.items.map((item, i) => {
                    const isApproved = approvedItems.has(i);
                    const lowConf = (item.confidence_score || 0) < 0.6;
                    return (
                      <div
                        key={i}
                        className={`rounded-xl p-4 border transition-all ${
                          isApproved
                            ? 'border-dos-success/40 bg-dos-success/5'
                            : lowConf
                            ? 'border-dos-warning/40 bg-dos-warning/5'
                            : 'border-dos-border bg-dos-surface2'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1.5">
                              <TypeBadge type={item.item_type || item.type} />
                              <ConfidenceBadge score={item.confidence_score} />
                              {lowConf && (
                                <span className="text-[10px] text-dos-warning">⚠ Low confidence</span>
                              )}
                            </div>
                            <h4 className="text-sm font-semibold">{item.title}</h4>
                            {item.suggested_owner_name && (
                              <div className="text-xs text-dos-muted mt-1.5">
                                Owner: <span className="text-dos-text">{item.suggested_owner_name}</span>
                                {item.suggested_owner_confidence_reason && (
                                  <span className="text-dos-muted/60"> — {item.suggested_owner_confidence_reason.slice(0, 60)}</span>
                                )}
                              </div>
                            )}
                            {item.unrecognised_person && (
                              <div className="text-xs text-dos-warning mt-1">
                                ⚠ Unrecognised: {item.unrecognised_person} — resolve in People tab
                              </div>
                            )}
                            {item.potential_duplicates?.length > 0 && (
                              <div className="mt-2 px-2.5 py-1.5 bg-dos-warning/10 border border-dos-warning/25 rounded-lg">
                                <div className="text-[11px] text-dos-warning font-medium">
                                  ⚠ Possible duplicate
                                </div>
                                {item.potential_duplicates.slice(0, 2).map((d, di) => (
                                  <div key={di} className="text-[11px] text-dos-muted mt-0.5">
                                    "{d.existing_title}" — {d.similarity}% match
                                    <span className="text-dos-muted/60 ml-1">(existing graph task)</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => toggleApproval(i)}
                            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 text-lg ${
                              isApproved
                                ? 'bg-dos-success text-white scale-110'
                                : 'bg-dos-surface hover:bg-dos-success/15 text-dos-muted hover:text-dos-success'
                            }`}
                          >
                            👍
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Commit footer */}
                <div className="mt-5 pt-4 border-t border-dos-border flex items-center justify-between">
                  <div className="text-xs text-dos-muted">
                    {approvedItems.size} of {extraction.items.length} approved
                  </div>
                  <button
                    onClick={() => setShowCommitModal(true)}
                    disabled={approvedItems.size === 0}
                    className="btn-primary flex items-center gap-1.5"
                  >
                    Review & Commit ({approvedItems.size})
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Smart Commit Modal */}
      {showCommitModal && approvedData && (
        <SmartCommitModal
          open={showCommitModal}
          items={approvedData.approvedItemsList}
          workflowOrder={approvedData.workflowOrder}
          connections={approvedData.connections}
          attachSuggestions={approvedData.attachSuggestions}
          peopleMatches={approvedData.peopleMatches}
          projectName={projectName}
          existingNodes={existingNodes}
          fingerprint={result?.fingerprint}
          existingTaskUpdates={result?.existing_task_updates || []}
          projects={data?.projects || []}
          onConfirm={handleCommit}
          onCancel={() => setShowCommitModal(false)}
        />
      )}
      <AssistantFab />
    </div>
  );
}
