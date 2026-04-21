import React, { useMemo, useState, useCallback } from 'react';
import { ArrowRight, CheckCircle, Layers, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useWorkspaceData, useMeetingTranscript, apiPost, API } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { usePageState } from '../data/usePageState';
import { useApp } from '../context/AppContext';
import { readStoredAuthUser, isPerWorkspaceOwner } from '../lib/workspaceRole';
import LoadingPhases from '../components/LoadingPhases';
import LogoActionOverlay from '../components/LogoActionOverlay';
import { ConfidenceBadge, AILabel, TypeBadge, PageHeader } from '../components/SharedComponents';
import AssistantFab from '../components/AssistantFab';

const DUPLICATE_THRESHOLD = 60;
const CONFIDENCE_THRESHOLD = 0.6;

function classifyItem(item) {
  const dup = (item.potential_duplicates || [])[0];
  if (dup && dup.similarity >= DUPLICATE_THRESHOLD && dup.existing_id) {
    return 'possible_duplicate';
  }
  const hasOwner = !!(item.suggested_owner_id || item.suggested_owner_name);
  const hasProject = !!item.attributed_project_id;
  const lowConf = (item.confidence_score ?? 1) < CONFIDENCE_THRESHOLD;
  if (!hasOwner || !hasProject || lowConf) return 'unidentified';
  return 'new';
}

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

function OwnerPicker({ value, members, onChange }) {
  const [editing, setEditing] = useState(false);
  const resolved = value ? members.find((m) => m.id === value) : null;

  if (resolved && !editing) {
    return (
      <div className="flex items-center gap-2 min-w-0 py-1">
        <span className="text-xs font-medium text-dos-text truncate">{resolved.name}</span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-[10px] text-dos-muted hover:text-dos-accent transition-colors shrink-0"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5">
      <select
        value={value || ''}
        onChange={(e) => { onChange(e.target.value || null); if (e.target.value) setEditing(false); }}
        className="input-field text-xs py-1 flex-1"
        autoFocus={editing}
      >
        <option value="">— Select owner —</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>{m.name}</option>
        ))}
      </select>
      {editing && resolved && (
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="text-[10px] text-dos-muted hover:text-dos-text transition-colors shrink-0"
        >
          Cancel
        </button>
      )}
    </div>
  );
}

function InlineProjectPicker({ value, projects, onChange }) {
  return (
    <select
      value={value || ''}
      onChange={(e) => onChange(e.target.value || null)}
      className="input-field text-xs py-1"
    >
      <option value="">— Select project —</option>
      {projects.map((p) => (
        <option key={p.id} value={p.id}>{p.name}</option>
      ))}
    </select>
  );
}

function InlineOpportunityPicker({ value, opportunities, onChange }) {
  return (
    <select
      value={value || ''}
      onChange={(e) => onChange(e.target.value || null)}
      className="input-field text-xs py-1"
    >
      <option value="">— Select opportunity —</option>
      {opportunities.map((o) => (
        <option key={o.id} value={o.id}>{o.title}</option>
      ))}
    </select>
  );
}

const SUBTASK_TYPE_LABELS = { note: 'Note', follow_up: 'Follow-Up', checklist: 'Checklist' };

function SubtaskTypePicker({ value, onChange }) {
  return (
    <select
      value={value || ''}
      onChange={(e) => onChange(e.target.value || null)}
      className="input-field text-xs py-1"
    >
      <option value="">— Select type —</option>
      {Object.entries(SUBTASK_TYPE_LABELS).map(([k, v]) => (
        <option key={k} value={k}>{v}</option>
      ))}
    </select>
  );
}

function BucketHeader({ title, count, tone = 'default', hint }) {
  const toneClasses = {
    default: 'text-dos-text',
    warn:    'text-dos-warning',
    info:    'text-dos-accent',
  };
  return (
    <div className="flex items-baseline gap-2 mb-2">
      <span className={`text-[11px] font-bold uppercase tracking-wider ${toneClasses[tone]}`}>{title}</span>
      <span className="text-[10px] text-dos-muted">
        {count} {count === 1 ? 'item' : 'items'}
      </span>
      {hint && <span className="text-[10px] text-dos-muted/70">{hint}</span>}
    </div>
  );
}

function ItemCard({
  item,
  index,
  bucket,
  approved,
  edits,
  onToggleApprove,
  onEditOwner,
  onEditProject,
  onEditOpportunity,
  onEditSubtaskType,
  members,
  projects,
  opportunities,
  tasksById,
  resolvedOwnerId,
  resolvedOpportunityId,
  isSalesMode,
}) {
  const ownerEdited = Object.prototype.hasOwnProperty.call(edits, 'owner_id');
  const effectiveOwnerId = ownerEdited
    ? edits.owner_id
    : (resolvedOwnerId ?? item.suggested_owner_id ?? null);
  const effectiveProjectId = edits.project_id ?? item.attributed_project_id ?? null;
  const effectiveOpportunityId = edits.opportunity_node_id ?? resolvedOpportunityId ?? null;
  const effectiveSubtaskType = edits.subtask_type ?? item.subtask_type ?? null;
  const dup = (item.potential_duplicates || [])[0];
  const existing = dup?.existing_id ? tasksById.get(dup.existing_id) : null;

  const borderTone = approved
    ? 'border-dos-success/40 bg-dos-success/5'
    : bucket === 'possible_duplicate'
      ? 'border-dos-warning/40 bg-dos-warning/5'
      : bucket === 'unidentified'
        ? 'border-dos-muted/30 bg-dos-surface2'
        : 'border-dos-border bg-dos-surface2';

  const subtaskTypeLabel = effectiveSubtaskType ? SUBTASK_TYPE_LABELS[effectiveSubtaskType] : null;

  return (
    <div className={`rounded-xl p-4 border transition-all ${borderTone}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1.5">
            {isSalesMode && subtaskTypeLabel ? (
              <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-dos-accent/15 text-dos-accent">
                {subtaskTypeLabel}
              </span>
            ) : (
              <TypeBadge type={item.item_type || item.type} />
            )}
            <ConfidenceBadge score={item.confidence_score} />
            {!isSalesMode && item.scope_hint && (
              <span className="text-[9px] text-dos-muted uppercase tracking-wider">{item.scope_hint}</span>
            )}
          </div>
          <h4 className="text-sm font-semibold">{item.title}</h4>

          {bucket === 'possible_duplicate' && existing && (
            <div className="mt-2 px-2.5 py-1.5 bg-dos-warning/10 border border-dos-warning/25 rounded-lg">
              <div className="text-[11px] text-dos-warning font-medium">
                Will attach an "i" suggestion to "{existing.title}" ({dup.similarity}% match)
              </div>
              <div className="text-[10px] text-dos-muted mt-0.5">
                No new task will be created. The owner reviews and Accepts or Ignores.
              </div>
            </div>
          )}

          {bucket !== 'possible_duplicate' && isSalesMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Opportunity</div>
                <InlineOpportunityPicker
                  value={effectiveOpportunityId}
                  opportunities={opportunities}
                  onChange={(v) => onEditOpportunity(index, v)}
                />
              </div>
              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Subtask Type</div>
                <SubtaskTypePicker
                  value={effectiveSubtaskType}
                  onChange={(v) => onEditSubtaskType(index, v)}
                />
              </div>
              <div className="sm:col-span-2">
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Owner</div>
                <OwnerPicker
                  value={effectiveOwnerId}
                  members={members}
                  onChange={(v) => onEditOwner(index, v)}
                />
              </div>
            </div>
          )}

          {bucket !== 'possible_duplicate' && !isSalesMode && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Owner</div>
                <OwnerPicker
                  value={effectiveOwnerId}
                  members={members}
                  onChange={(v) => onEditOwner(index, v)}
                />
              </div>
              <div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Project</div>
                <InlineProjectPicker
                  value={effectiveProjectId}
                  projects={projects}
                  onChange={(v) => onEditProject(index, v)}
                />
              </div>
            </div>
          )}
        </div>

        <button
          onClick={() => onToggleApprove(index)}
          className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 text-lg ${
            approved
              ? 'bg-dos-success text-white scale-110'
              : 'bg-dos-surface hover:bg-dos-success/15 text-dos-muted hover:text-dos-success'
          }`}
          title={approved ? 'Approved' : 'Approve for push'}
        >
          👍
        </button>
      </div>
    </div>
  );
}

function PushSummary({ result, onDone }) {
  const count = Object.values(result.drafts_by_reviewer || {}).reduce((a, b) => a + b, 0);
  const entries = Object.entries(result.drafts_by_reviewer || {});
  return (
    <div className="card border-dos-success/30 space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-full bg-dos-success/15 flex items-center justify-center text-dos-success shrink-0">
          <CheckCircle size={18} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-dos-success">
            {count} item{count === 1 ? '' : 's'} sent to {entries.length} {entries.length === 1 ? 'person' : 'people'}
          </h3>
          <p className="text-xs text-dos-muted mt-0.5">
            Each reviewer will see a Home popup to confirm and push to their project. Nothing is in the graph yet.
          </p>
        </div>
      </div>
      {result.duplicate_suggestions > 0 && (
        <div className="text-xs text-dos-muted">
          {result.duplicate_suggestions} item{result.duplicate_suggestions === 1 ? '' : 's'} attached as AI suggestions on existing tasks.
        </div>
      )}
      {result.unidentified > 0 && (
        <div className="text-xs text-dos-warning">
          {result.unidentified} item{result.unidentified === 1 ? '' : 's'} returned to your inbox for attribution.
        </div>
      )}
      <div className="flex items-center gap-3 pt-2 border-t border-dos-border">
        <Users size={13} className="text-dos-muted" />
        <span className="text-[11px] text-dos-muted">Mapping AI will run after each push to keep dependencies fresh.</span>
        <button onClick={onDone} className="btn-secondary text-xs px-4 py-2 ml-auto">Done</button>
      </div>
    </div>
  );
}

export default function MeetingExtract() {
  const { data } = useWorkspaceData();
  const { currentUserId, selectedProjectId, setSelectedProjectId } = useApp();
  const authUser = readStoredAuthUser();
  const actorUserId = currentUserId || authUser?.teamMemberId || authUser?.id || null;
  const isWorkspaceOwner = isPerWorkspaceOwner(actorUserId, data?.projects || []);

  const [selectedMeeting, setSelectedMeeting] = usePageState('extract_meeting', '');
  const [customTranscript, setCustomTranscript] = usePageState('extract_transcript', '');
  const [useCustom, setUseCustom] = usePageState('extract_use_custom', false);
  const [loading, setLoading] = useState(false);

  // Persist extraction result + review state across navigation so the user can
  // switch tabs and return without losing their work. Cleared on push or re-extract.
  const [result, setResult] = usePageState('extract_result', null);
  const [_approvedArr, _setApprovedArr] = usePageState('extract_approved', []);
  const [itemEdits, setItemEdits] = usePageState('extract_edits', {});

  // approvedItems is a Set at runtime; persisted as an array in localStorage.
  const approvedItems = useMemo(() => new Set(_approvedArr), [_approvedArr]);
  const setApprovedItems = useCallback((valOrFn) => {
    if (typeof valOrFn === 'function') {
      _setApprovedArr((prev) => [...valOrFn(new Set(prev))]);
    } else {
      _setApprovedArr([...valOrFn]);
    }
  }, [_setApprovedArr]);

  const [pushResult, setPushResult] = useState(null);
  const [pushLoading, setPushLoading] = useState(false);
  const [error, setError] = useState(null);

  const { data: meetingData } = useMeetingTranscript(selectedMeeting);
  const projectId = selectedProjectId || (data?.projects?.[0]?.id) || null;
  const members = data?.team_members || [];
  const projects = data?.projects || [];
  const tasksById = useMemo(
    () => new Map((data?.tasks || []).map((t) => [t.id, t])),
    [data?.tasks],
  );

  // extractor returns owner names on each item plus a people_matches array with
  // resolved team-member ids; stitch the two so each item has a default owner.
  // people_matches lives at the top level of the extract response (not inside extraction).
  const ownerIdByItemIdx = useMemo(() => {
    const out = new Map();
    const items = result?.extraction?.items || [];
    const matches = result?.people_matches || result?.extraction?.people_matches || [];
    const nameToId = new Map();
    const idxToId = new Map();
    matches.forEach((pm) => {
      if (!pm?.matched_to_id) return;
      const roles = Array.isArray(pm.roles) ? pm.roles : [];
      const isOwnerRole = roles.length === 0 || roles.includes('owner');
      if (!isOwnerRole) return;
      if (pm.name) nameToId.set(String(pm.name).toLowerCase(), pm.matched_to_id);
      (pm.item_indices || []).forEach((idx) => {
        if (!idxToId.has(idx)) idxToId.set(idx, pm.matched_to_id);
      });
    });
    items.forEach((it, idx) => {
      if (it.suggested_owner_id) {
        out.set(idx, it.suggested_owner_id);
        return;
      }
      const byName = it.suggested_owner_name
        ? nameToId.get(String(it.suggested_owner_name).toLowerCase())
        : null;
      const id = byName || idxToId.get(idx);
      if (id) out.set(idx, id);
    });
    return out;
  }, [result]);

  const isSalesMode = !!result?.is_sales_mode;

  // Opportunity nodes available in the current project (for sales mode pickers)
  const opportunityNodes = useMemo(() => {
    if (!isSalesMode) return [];
    const project = (data?.projects || []).find((p) => p.id === projectId);
    const nodeIds = new Set(project?.node_ids || []);
    return (data?.tasks || []).filter(
      (t) => nodeIds.has(t.id) && (t.ticket_type === 'opportunity' || ['prospecting', 'qualified', 'proposal', 'negotiating', 'closed_won'].includes(t.workflow_status)),
    );
  }, [isSalesMode, data, projectId]);

  // Resolve opportunity ids from opportunity_matches (mirrors ownerIdByItemIdx)
  const opportunityIdByItemIdx = useMemo(() => {
    if (!isSalesMode) return new Map();
    const out = new Map();
    const matches = result?.opportunity_matches || [];
    matches.forEach((om) => {
      if (!om?.matched_to_id) return;
      (om.item_indices || []).forEach((idx) => {
        if (!out.has(idx)) out.set(idx, om.matched_to_id);
      });
    });
    return out;
  }, [isSalesMode, result]);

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
    setItemEdits({});
    setPushResult(null);
    try {
      const res = await apiPost('/meeting/extract', {
        transcript,
        project_id: projectId,
        user_id: actorUserId,
      });
      if (res.duplicate && res.processing) {
        setError(res.message);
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

  const editOwner = (idx, ownerId) => {
    setItemEdits((prev) => ({ ...prev, [idx]: { ...(prev[idx] || {}), owner_id: ownerId } }));
  };
  const editProject = (idx, projectId) => {
    setItemEdits((prev) => ({ ...prev, [idx]: { ...(prev[idx] || {}), project_id: projectId } }));
  };
  const editOpportunity = (idx, opportunityId) => {
    setItemEdits((prev) => ({ ...prev, [idx]: { ...(prev[idx] || {}), opportunity_node_id: opportunityId } }));
  };
  const editSubtaskType = (idx, type) => {
    setItemEdits((prev) => ({ ...prev, [idx]: { ...(prev[idx] || {}), subtask_type: type } }));
  };

  const buckets = useMemo(() => {
    const items = result?.extraction?.items || [];
    const b = { new: [], possible_duplicate: [], unidentified: [] };
    items.forEach((item, idx) => {
      const ownerEdited = Object.prototype.hasOwnProperty.call(itemEdits[idx] || {}, 'owner_id');
      const effectiveOwner = ownerEdited
        ? itemEdits[idx].owner_id
        : (ownerIdByItemIdx.get(idx) ?? item.suggested_owner_id);
      const effectiveProject = itemEdits[idx]?.project_id ?? item.attributed_project_id;
      const effectiveOpportunity = itemEdits[idx]?.opportunity_node_id ?? opportunityIdByItemIdx.get(idx) ?? null;
      const effectiveSubtaskType = itemEdits[idx]?.subtask_type ?? item.subtask_type ?? null;

      const patched = {
        ...item,
        suggested_owner_id: effectiveOwner,
        attributed_project_id: effectiveProject,
        _resolved_opportunity_id: effectiveOpportunity,
        subtask_type: effectiveSubtaskType,
      };

      let bucket;
      if (isSalesMode) {
        // In sales mode: new when opportunity + subtask_type resolved; unidentified otherwise
        bucket = (effectiveOpportunity && effectiveSubtaskType) ? 'new' : 'unidentified';
      } else {
        bucket = classifyItem(patched);
      }
      b[bucket].push({ item: patched, idx });
    });
    return b;
  }, [result, itemEdits, ownerIdByItemIdx, opportunityIdByItemIdx, isSalesMode]);

  const pushToPeople = async () => {
    if (!actorUserId) {
      setError('Sign in to push items.');
      return;
    }
    const items = result?.extraction?.items || [];
    const approvedList = [...approvedItems].sort((a, b) => a - b);
    if (!approvedList.length) return;

    // Backend keys project_overrides / people_resolutions by the position of
    // each item inside approved_items — not the original extraction index.
    const project_overrides = {};
    const people_resolutions = {};
    const opportunity_resolutions = {};
    const subtask_type_overrides = {};

    const approvedPayload = approvedList.map((origIdx, newIdx) => {
      const it = items[origIdx];
      const e = itemEdits[origIdx] || {};
      const ownerEdited = Object.prototype.hasOwnProperty.call(e, 'owner_id');
      const resolvedOwner = ownerEdited
        ? e.owner_id
        : (ownerIdByItemIdx.get(origIdx) ?? it.suggested_owner_id ?? null);
      const resolvedProject = e.project_id ?? it.attributed_project_id ?? null;
      const resolvedOpportunity = e.opportunity_node_id ?? opportunityIdByItemIdx.get(origIdx) ?? null;
      const resolvedSubtaskType = e.subtask_type ?? it.subtask_type ?? null;

      if (resolvedOwner) people_resolutions[newIdx] = resolvedOwner;
      if (e.project_id) project_overrides[newIdx] = e.project_id;
      if (resolvedOpportunity) opportunity_resolutions[newIdx] = resolvedOpportunity;
      if (resolvedSubtaskType) subtask_type_overrides[newIdx] = resolvedSubtaskType;

      return {
        ...it,
        suggested_owner_id: resolvedOwner,
        attributed_project_id: resolvedProject,
        subtask_type: resolvedSubtaskType,
        _resolved_opportunity_id: resolvedOpportunity,
      };
    });

    setPushLoading(true);
    try {
      const res = await apiPost('/meeting/commit', {
        approved_items: approvedPayload,
        meeting_id: selectedMeeting || 'custom',
        committed_by: actorUserId,
        fingerprint: result?.fingerprint,
        project_overrides,
        people_resolutions,
        opportunity_resolutions,
        subtask_type_overrides,
      });
      setPushResult(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setPushLoading(false);
    }
  };

  const extraction = result?.extraction;
  const sensitivity = result?.sensitivity;
  const brandedMessage = pushLoading
    ? 'Sending drafts to people…'
    : loading
      ? 'Analyzing transcript with AI…'
      : '';

  if (!isWorkspaceOwner) {
    return (
      <div className="flex flex-col min-h-full w-full min-w-0">
        <PageHeader
          title="Meeting Transcript Extraction"
          subtitle="Extract structured tasks, decisions, and risks from meeting transcripts"
        />
        <div className="flex-1 overflow-y-auto p-6 lg:p-8 w-full min-w-0">
          <div className="card border-dos-warning/40 bg-dos-warning/5 max-w-2xl">
            <div className="text-sm font-semibold text-dos-warning mb-1">
              Meetings AI is for workspace owners
            </div>
            <div className="text-xs text-dos-muted">
              Only members who own at least one project can run extraction or push items to people.
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-full w-full min-w-0">
      <LogoActionOverlay open={loading || pushLoading} message={brandedMessage} />
      <PageHeader
        title="Meeting Transcript Extraction"
        subtitle="Extract structured tasks, decisions, and risks from meeting transcripts"
      />

      <div className="flex-1 overflow-y-auto p-6 lg:p-8 w-full min-w-0 space-y-4">
        {/* Input */}
        {!pushResult && (
          <div className="card">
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

        <LoadingPhases
          active={loading}
          phases={[
            'Reading transcript…',
            'Scanning for sensitive content…',
            'Identifying tasks, decisions & risks…',
            'Matching owners against org roster…',
          ]}
        />

        {error && (
          <div className="card border-dos-danger/40">
            <div className="text-sm text-dos-danger">{error}</div>
          </div>
        )}

        {pushResult?.success && (
          <PushSummary
            result={pushResult}
            onDone={() => {
              setPushResult(null);
              setResult(null);
              setApprovedItems(new Set());
              setItemEdits({});
            }}
          />
        )}

        {extraction && !pushResult && (
          <div className="space-y-4">
            <AILabel />

            {sensitivity?.sensitive && (
              <div className="card border-dos-warning/40 bg-dos-warning/5">
                <div className="text-sm font-semibold text-dos-warning mb-1">⚠ Sensitive Content Detected</div>
                <div className="text-xs text-dos-muted">
                  Signals: {sensitivity.signals?.join(', ')} · Severity: {sensitivity.severity}
                </div>
              </div>
            )}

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

            {extraction.items?.length === 0 && (
              <div className="card border-dos-muted/30">
                <div className="text-sm text-dos-muted text-center py-2">
                  No actionable items found in this transcript.
                </div>
              </div>
            )}

            {extraction.items?.length > 0 && (
              <div className="card">
                <div className="mb-4 rounded-xl border border-dos-accent/25 bg-dos-accent/5 px-3.5 py-2.5">
                  <div className="text-[11px] text-dos-text leading-relaxed">
                    Review items in three buckets and push approved items to each person. Nothing is written to the graph until each assignee clicks "Push to Project."
                  </div>
                </div>

                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold">
                    Extracted Items ({extraction.items.length})
                  </h3>
                  <button
                    onClick={() => {
                      const all = new Set(extraction.items.map((_, i) => i));
                      setApprovedItems(approvedItems.size === all.size ? new Set() : all);
                    }}
                    className="text-xs text-dos-muted hover:text-dos-accent transition-colors"
                  >
                    {approvedItems.size === extraction.items.length ? 'Deselect all' : 'Select all'}
                  </button>
                </div>

                <div className="space-y-6">
                  {buckets.new.length > 0 && (
                    <div>
                      <BucketHeader title={isSalesMode ? 'New Subtasks' : 'New'} count={buckets.new.length} tone="info" />
                      <div className="space-y-2.5">
                        {buckets.new.map(({ item, idx }) => (
                          <ItemCard
                            key={idx}
                            item={item}
                            index={idx}
                            bucket="new"
                            approved={approvedItems.has(idx)}
                            edits={itemEdits[idx] || {}}
                            onToggleApprove={toggleApproval}
                            onEditOwner={editOwner}
                            onEditProject={editProject}
                            onEditOpportunity={editOpportunity}
                            onEditSubtaskType={editSubtaskType}
                            members={members}
                            projects={projects}
                            opportunities={opportunityNodes}
                            tasksById={tasksById}
                            resolvedOwnerId={ownerIdByItemIdx.get(idx) ?? null}
                            resolvedOpportunityId={opportunityIdByItemIdx.get(idx) ?? null}
                            isSalesMode={isSalesMode}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {!isSalesMode && buckets.possible_duplicate.length > 0 && (
                    <div>
                      <BucketHeader
                        title="Possible Duplicate"
                        count={buckets.possible_duplicate.length}
                        tone="warn"
                        hint={'will attach an “i” suggestion instead of creating a new task'}
                      />
                      <div className="space-y-2.5">
                        {buckets.possible_duplicate.map(({ item, idx }) => (
                          <ItemCard
                            key={idx}
                            item={item}
                            index={idx}
                            bucket="possible_duplicate"
                            approved={approvedItems.has(idx)}
                            edits={itemEdits[idx] || {}}
                            onToggleApprove={toggleApproval}
                            onEditOwner={editOwner}
                            onEditProject={editProject}
                            onEditOpportunity={editOpportunity}
                            onEditSubtaskType={editSubtaskType}
                            members={members}
                            projects={projects}
                            opportunities={opportunityNodes}
                            tasksById={tasksById}
                            resolvedOwnerId={ownerIdByItemIdx.get(idx) ?? null}
                            resolvedOpportunityId={opportunityIdByItemIdx.get(idx) ?? null}
                            isSalesMode={false}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {buckets.unidentified.length > 0 && (
                    <div>
                      <BucketHeader
                        title="Unidentified"
                        count={buckets.unidentified.length}
                        tone="warn"
                        hint={isSalesMode ? 'pick an opportunity and subtask type to enable push' : 'pick an owner and project to enable push'}
                      />
                      <div className="space-y-2.5">
                        {buckets.unidentified.map(({ item, idx }) => (
                          <ItemCard
                            key={idx}
                            item={item}
                            index={idx}
                            bucket="unidentified"
                            approved={approvedItems.has(idx)}
                            edits={itemEdits[idx] || {}}
                            onToggleApprove={toggleApproval}
                            onEditOwner={editOwner}
                            onEditProject={editProject}
                            onEditOpportunity={editOpportunity}
                            onEditSubtaskType={editSubtaskType}
                            members={members}
                            projects={projects}
                            opportunities={opportunityNodes}
                            tasksById={tasksById}
                            resolvedOwnerId={ownerIdByItemIdx.get(idx) ?? null}
                            resolvedOpportunityId={opportunityIdByItemIdx.get(idx) ?? null}
                            isSalesMode={isSalesMode}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-dos-border flex items-center justify-between">
                  <div className="text-xs text-dos-muted">
                    {approvedItems.size} of {extraction.items.length} approved
                  </div>
                  <button
                    onClick={pushToPeople}
                    disabled={approvedItems.size === 0 || pushLoading}
                    className="btn-primary flex items-center gap-1.5"
                  >
                    Push to People ({approvedItems.size})
                    <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <AssistantFab />
    </div>
  );
}
