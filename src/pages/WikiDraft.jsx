import React, { useState, useMemo, useEffect } from 'react';
import { useWorkspaceData, apiPost } from '../data/useWorkspaceData';
import { usePageState } from '../data/usePageState';
import { useApp } from '../context/AppContext';
import { PageHeader, AILabel } from '../components/SharedComponents';
import LoadingPhases from '../components/LoadingPhases';
import AssistantFab from '../components/AssistantFab';
import { useWorkspaceViewScope, useLeadershipCapabilities, deptMatches } from '../hooks/useWorkspaceScope';
import WorkspaceScopeToggle from '../components/WorkspaceScopeToggle';

const SECTIONS = [
  { key: 'purpose', label: 'Purpose', type: 'text' },
  { key: 'success_criteria', label: 'Success Criteria', type: 'list' },
  { key: 'owner_section', label: 'Owner', type: 'text' },
  { key: 'key_decisions', label: 'Key Decisions', type: 'decisions' },
  { key: 'open_questions', label: 'Open Questions', type: 'list' },
  { key: 'meeting_history', label: 'Meeting History', type: 'meetings' },
];

function SectionContent({ type, value }) {
  if (!value || (Array.isArray(value) && value.length === 0)) {
    return <p className="text-xs text-dos-muted italic">No content for this section.</p>;
  }

  if (type === 'text') {
    return <p className="text-sm text-dos-text leading-relaxed">{value}</p>;
  }

  if (type === 'list') {
    return (
      <ul className="space-y-1.5">
        {(value || []).map((item, i) => (
          <li key={i} className="flex items-start gap-2 text-sm text-dos-text">
            <span className="text-dos-accent mt-0.5 shrink-0">•</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    );
  }

  if (type === 'decisions') {
    return (
      <div className="space-y-2">
        {(value || []).map((d, i) => (
          <div key={i} className="p-3 rounded-lg bg-dos-surface2/60 border border-dos-border">
            <p className="text-sm text-dos-text">{d.text}</p>
            <div className="text-xs text-dos-muted mt-1.5 flex items-center gap-1.5">
              {d.decided_by && <span className="font-medium text-dos-text">{d.decided_by}</span>}
              {d.decided_by && d.date && <span>·</span>}
              {d.date && <span>{d.date}</span>}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (type === 'meetings') {
    return (
      <div className="space-y-2">
        {(value || []).map((m, i) => (
          <div key={i} className="p-3 rounded-lg bg-dos-accent/5 border border-dos-accent/20">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-medium text-dos-text">{m.title}</span>
              <span className="text-xs text-dos-muted">{m.date}</span>
            </div>
            <p className="text-sm text-dos-muted leading-relaxed">{m.relevant_notes}</p>
          </div>
        ))}
      </div>
    );
  }

  return null;
}

function valueToText(type, value) {
  if (type === 'text') return value || '';
  if (type === 'list') return (value || []).join('\n');
  return JSON.stringify(value || [], null, 2);
}

function textToValue(type, text) {
  if (type === 'text') return text;
  if (type === 'list') return text.split('\n').filter(Boolean);
  try { return JSON.parse(text); } catch { return []; }
}

function WikiSection({ sectionKey, label, type, value, onValueChange, onRegenerate, regenerating }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  function startEdit() {
    setDraft(valueToText(type, value));
    setEditing(true);
  }

  function saveEdit() {
    onValueChange(sectionKey, textToValue(type, draft));
    setEditing(false);
  }

  return (
    <div className="border border-dos-border rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 bg-dos-surface2/50 border-b border-dos-border">
        <span className="text-xs font-semibold text-dos-muted uppercase tracking-wider">{label}</span>
        <div className="flex items-center gap-1">
          {editing ? (
            <>
              <button
                onClick={saveEdit}
                className="text-xs text-dos-success hover:bg-dos-success/10 px-2.5 py-1 rounded transition-all"
              >
                Save
              </button>
              <button
                onClick={() => setEditing(false)}
                className="text-xs text-dos-muted hover:text-dos-text hover:bg-dos-surface2 px-2.5 py-1 rounded transition-all"
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                onClick={onRegenerate}
                disabled={regenerating}
                className="text-xs text-dos-muted hover:text-dos-accent hover:bg-dos-accent/10 px-2.5 py-1 rounded transition-all disabled:opacity-40"
              >
                {regenerating ? 'Regenerating…' : '↻ Regenerate'}
              </button>
              <button
                onClick={startEdit}
                className="text-xs text-dos-muted hover:text-dos-text hover:bg-dos-surface2 px-2.5 py-1 rounded transition-all"
              >
                Edit
              </button>
            </>
          )}
        </div>
      </div>
      <div className="p-4">
        {editing ? (
          <textarea
            className="input-field w-full text-sm font-mono text-dos-text"
            rows={type === 'text' ? 4 : 8}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={type === 'list' ? 'One item per line…' : type !== 'text' ? 'Edit JSON…' : ''}
          />
        ) : (
          <SectionContent type={type} value={value} />
        )}
      </div>
      <AssistantFab />
    </div>
  );
}

function VersionBadge({ version, date, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left p-2.5 rounded-lg border transition-all ${
        active
          ? 'border-dos-accent/50 bg-dos-accent/10 text-dos-accent'
          : 'border-dos-border hover:border-dos-accent/20 text-dos-muted hover:text-dos-text'
      }`}
    >
      <div className="text-xs font-semibold">v{version}</div>
      <div className="text-[11px] mt-0.5 opacity-70">
        {new Date(date).toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
      </div>
    </button>
  );
}

export default function WikiDraft() {
  const { data } = useWorkspaceData();
  const { currentUserId } = useApp();
  const [viewScope, setViewScope] = useWorkspaceViewScope();
  const { canBroadenScope, broadScopeTarget } = useLeadershipCapabilities();
  const [selectedTaskId, setSelectedTaskId] = usePageState('wiki_task', '', 'wiki_node');
  const [selectedMeeting, setSelectedMeeting] = usePageState('wiki_meeting', '');
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [result, setResult] = useState(null);
  const [wiki, setWiki] = useState(null);
  const [versionHistory, setVersionHistory] = useState([]);
  const [activeVersion, setActiveVersion] = useState(null);
  const [regeneratingSection, setRegeneratingSection] = useState(null);
  const [error, setError] = useState(null);

  const tasks = data?.tasks || [];
  const meetings = data?.meetings || [];
  const members = data?.team_members || [];

  const wikiTasks = useMemo(() => {
    if (!canBroadenScope || viewScope === 'organization') return tasks;
    if (viewScope === 'department') {
      const me = members.find((m) => m.id === currentUserId);
      const d = me?.department;
      if (!d) return tasks.filter((n) => n.owner_id === currentUserId);
      return tasks.filter((n) => {
        const owner = members.find((m) => m.id === n.owner_id);
        return deptMatches(d, owner?.department);
      });
    }
    return tasks.filter((n) => n.owner_id === currentUserId);
  }, [tasks, canBroadenScope, viewScope, currentUserId, members]);

  useEffect(() => {
    if (!selectedTaskId || !canBroadenScope || viewScope === 'organization') return;
    if (!wikiTasks.some((n) => n.id === selectedTaskId)) {
      setSelectedTaskId('');
      setResult(null);
      setWiki(null);
      setVersionHistory([]);
    }
  }, [selectedTaskId, wikiTasks, canBroadenScope, viewScope, setSelectedTaskId]);

  async function draftWiki() {
    if (!selectedTaskId) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setWiki(null);
    setVersionHistory([]);
    try {
      const res = await apiPost('/wiki/draft', {
        node_id: selectedTaskId,
        meeting_id: selectedMeeting || undefined,
      });
      setResult(res);
      setWiki(res.wiki);
      const fullVersions = (res.versions || []).map((v) =>
        v.version === res.version ? { ...v, content: res.wiki } : v
      );
      setVersionHistory(fullVersions);
      setActiveVersion(res.version);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function updateWithMeeting() {
    if (!result || !selectedMeeting) return;
    setUpdating(true);
    setError(null);
    try {
      const res = await apiPost('/wiki/update', {
        node_id: selectedTaskId,
        meeting_id: selectedMeeting,
      });
      setWiki(res.wiki);
      const newVersion = { version: res.version, created_at: new Date().toISOString(), content: res.wiki };
      setVersionHistory((v) => [...v, newVersion]);
      setActiveVersion(res.version);
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdating(false);
    }
  }

  async function regenerateSection(sectionKey) {
    setRegeneratingSection(sectionKey);
    try {
      const res = await apiPost('/wiki/draft', {
        node_id: selectedTaskId,
        meeting_id: selectedMeeting || undefined,
      });
      if (res.wiki?.[sectionKey] !== undefined) {
        setWiki((prev) => ({ ...prev, [sectionKey]: res.wiki[sectionKey] }));
      }
    } catch {
      // section regen failure is non-blocking
    } finally {
      setRegeneratingSection(null);
    }
  }

  function updateSection(sectionKey, value) {
    setWiki((prev) => ({ ...prev, [sectionKey]: value }));
  }

  function restoreVersion(v) {
    if (v.content) {
      setWiki(v.content);
      setActiveVersion(v.version);
    }
  }

  const selectedTaskData = wikiTasks.find((n) => n.id === selectedTaskId) || tasks.find((n) => n.id === selectedTaskId);

  return (
    <div className="min-h-screen bg-dos-bg text-dos-text w-full max-w-none min-w-0">
      <PageHeader
        title="Task wiki auto-draft"
        subtitle={
          canBroadenScope && viewScope === 'personal'
            ? `Draft wikis for tasks you own — switch to ${broadScopeTarget === 'organization' ? 'Organization' : 'Department'} to pick broader scope`
            : canBroadenScope && viewScope === 'department'
              ? 'AI-generated wikis for tasks owned by people in your department'
              : canBroadenScope && viewScope === 'organization'
                ? 'AI-generated wikis for tasks across the organization'
                : 'AI-generated structured wiki pages — editable per section, versioned, and meeting-aware'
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

      <div className="p-6 lg:p-8 flex gap-6 w-full max-w-none min-w-0">
        {/* Main content */}
        <div className="flex-1 min-w-0">
          {/* Controls */}
          <div className="card mb-6">
            <div className="text-xs text-dos-muted uppercase tracking-wider mb-3">Select task + meeting context</div>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div>
                <label className="text-xs text-dos-muted block mb-1.5">Task</label>
                <select
                  className="input-field w-full"
                  value={selectedTaskId}
                  onChange={(e) => {
                    setSelectedTaskId(e.target.value);
                    setResult(null);
                    setWiki(null);
                    setVersionHistory([]);
                  }}
                >
                  <option value="">Select a task…</option>
                  {wikiTasks.map((n) => (
                    <option key={n.id} value={n.id}>
                      [{n.status}] {n.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-dos-muted block mb-1.5">Related Meeting (optional)</label>
                <select
                  className="input-field w-full"
                  value={selectedMeeting}
                  onChange={(e) => setSelectedMeeting(e.target.value)}
                >
                  <option value="">No meeting context</option>
                  {meetings.map((m) => (
                    <option key={m.meeting_id} value={m.meeting_id}>
                      {m.title} — {m.date}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                className="btn-primary"
                onClick={draftWiki}
                disabled={loading || !selectedTaskId}
              >
                {loading ? 'Drafting…' : result ? 'Redraft Wiki' : 'Draft Wiki'}
              </button>
              {result && selectedMeeting && (
                <button
                  className="btn-secondary"
                  onClick={updateWithMeeting}
                  disabled={updating}
                >
                  {updating ? 'Updating…' : 'Update with Meeting'}
                </button>
              )}
              {result && !selectedMeeting && (
                <div className="flex items-center gap-1.5 text-xs text-dos-muted">
                  <span className="text-dos-warning">?</span>
                  Select a meeting to enable meeting updates
                </div>
              )}
            </div>
          </div>

          <LoadingPhases
            phases={['Loading task context', 'Generating purpose & criteria', 'Writing wiki sections', 'Structuring decisions & history']}
            active={loading || updating}
          />

          {error && (
            <div className="card border-dos-danger/40 mb-4">
              <div className="text-dos-danger text-sm">{error}</div>
            </div>
          )}

          {/* Wiki sections */}
          {wiki && (
            <div className="space-y-4">
              {selectedTaskData && (
                <div className="flex items-center gap-3 pb-1">
                  <h2 className="text-base font-semibold">{selectedTaskData.title}</h2>
                  <span className={`badge ${
                    selectedTaskData.status === 'blocked' ? 'badge-risk' :
                    selectedTaskData.status === 'resolved' ? 'badge-decision' :
                    selectedTaskData.status === 'in_progress' ? 'badge-task' : 'badge-dependency'
                  }`}>
                    {selectedTaskData.status}
                  </span>
                  <span className="text-xs text-dos-muted">{selectedTaskData.phase}</span>
                  {activeVersion && (
                    <span className="text-xs text-dos-muted ml-auto">v{activeVersion}</span>
                  )}
                </div>
              )}

              {SECTIONS.map((s) => (
                <WikiSection
                  key={s.key}
                  sectionKey={s.key}
                  label={s.label}
                  type={s.type}
                  value={wiki[s.key]}
                  onValueChange={updateSection}
                  onRegenerate={() => regenerateSection(s.key)}
                  regenerating={regeneratingSection === s.key}
                />
              ))}
            </div>
          )}

          {!wiki && !loading && !error && (
            <div className="card text-center py-16">
              <div className="text-2xl mb-3">⊞</div>
              <div className="text-sm text-dos-muted">Select a task and click &quot;Draft Wiki&quot; to generate a structured wiki page.</div>
            </div>
          )}
        </div>

        {/* Version history sidebar */}
        {versionHistory.length > 0 && (
          <div className="w-48 shrink-0">
            <div className="card sticky top-6">
              <div className="text-xs text-dos-muted uppercase tracking-wider mb-3">Version History</div>
              <div className="space-y-2">
                {versionHistory.map((v) => (
                  <VersionBadge
                    key={v.version}
                    version={v.version}
                    date={v.created_at}
                    active={activeVersion === v.version}
                    onClick={() => restoreVersion(v)}
                  />
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-dos-border">
                <div className="text-[11px] text-dos-muted leading-relaxed">
                  Click a version to restore its content.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}