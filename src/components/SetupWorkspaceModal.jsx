// ============================================================================
// SetupWorkspaceModal — 3-step workspace creation wizard
// Steps: Identity → Template → Workflow
// ============================================================================
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { X, Upload, Check, ChevronRight, ChevronLeft } from 'lucide-react';
import { API, useWorkspaceData } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useApp } from '../context/AppContext';

const AVATAR_EMOJIS = ['⚙️','🚀','📊','💡','🎯','🔧','📱','🌐','🔐','📋','⚡','🧠','💼','📣','🔬','🏗️'];
const AVATAR_COLORS = ['#6C5CE7','#3B82F6','#22C55E','#F59E0B','#EF4444','#EC4899','#64748B'];

const TEMPLATE_GRID = [
  { id: 'engineering', icon: '⚙️', label: 'Engineering',  hint: 'Code review & QA stages' },
  { id: 'sales',       icon: '💼', label: 'Sales',         hint: 'Prospect to closed deal' },
  { id: 'marketing',   icon: '📣', label: 'Marketing',     hint: 'Ideas through to publish' },
  { id: 'operations',  icon: '⚡', label: 'Operations',    hint: 'Compliance & approval flow' },
  { id: 'data_ml',     icon: '🧠', label: 'Data / ML',     hint: 'Exploration to deployment' },
  { id: 'general',     icon: '📋', label: 'General',       hint: 'Simple to-do for any team' },
];

const TEMPLATE_COLUMNS = {
  engineering: [
    { id: 'todo',                 label: 'To Do',            color: '#6B7280', is_blocker: false },
    { id: 'in_progress',          label: 'In Progress',      color: '#3B82F6', is_blocker: false },
    { id: 'blocked',              label: 'Blocked',          color: '#EF4444', is_blocker: true  },
    { id: 'code_review',          label: 'Code Review',      color: '#8B5CF6', is_blocker: false },
    { id: 'ready_for_qa',         label: 'Ready for QA',     color: '#14B8A6', is_blocker: false },
    { id: 'ready_for_deployment', label: 'Ready for Deploy', color: '#F59E0B', is_blocker: false },
    { id: 'done',                 label: 'Done',             color: '#22C55E', is_blocker: false },
  ],
  sales: [
    { id: 'backlog',      label: 'Backlog',      color: '#6B7280', is_blocker: false },
    { id: 'prospecting',  label: 'Prospecting',  color: '#3B82F6', is_blocker: false },
    { id: 'qualified',    label: 'Qualified',    color: '#8B5CF6', is_blocker: false },
    { id: 'proposal',     label: 'Proposal',     color: '#F59E0B', is_blocker: false },
    { id: 'blocked',      label: 'Blocked',      color: '#EF4444', is_blocker: true  },
    { id: 'negotiating',  label: 'Negotiating',  color: '#F97316', is_blocker: false },
    { id: 'closed_won',   label: 'Closed Won',   color: '#22C55E', is_blocker: false },
    { id: 'closed_lost',  label: 'Closed Lost',  color: '#EF4444', is_blocker: false },
  ],
  marketing: [
    { id: 'ideas',         label: 'Ideas',         color: '#6B7280', is_blocker: false },
    { id: 'planning',      label: 'Planning',       color: '#3B82F6', is_blocker: false },
    { id: 'in_production', label: 'In Production',  color: '#8B5CF6', is_blocker: false },
    { id: 'blocked',       label: 'Blocked',        color: '#EF4444', is_blocker: true  },
    { id: 'in_review',     label: 'In Review',      color: '#F59E0B', is_blocker: false },
    { id: 'scheduled',     label: 'Scheduled',      color: '#14B8A6', is_blocker: false },
    { id: 'published',     label: 'Published',      color: '#22C55E', is_blocker: false },
  ],
  operations: [
    { id: 'submitted',       label: 'Submitted',        color: '#6B7280', is_blocker: false },
    { id: 'in_review',       label: 'In Review',        color: '#3B82F6', is_blocker: false },
    { id: 'pending_info',    label: 'Pending Info',     color: '#EF4444', is_blocker: true  },
    { id: 'pending_sign_off',label: 'Pending Sign-off', color: '#F59E0B', is_blocker: false },
    { id: 'approved',        label: 'Approved',         color: '#22C55E', is_blocker: false },
    { id: 'rejected',        label: 'Rejected',         color: '#EF4444', is_blocker: false },
  ],
  data_ml: [
    { id: 'backlog',     label: 'Backlog',      color: '#6B7280', is_blocker: false },
    { id: 'exploration', label: 'Exploration',  color: '#3B82F6', is_blocker: false },
    { id: 'development', label: 'Development',  color: '#8B5CF6', is_blocker: false },
    { id: 'testing',     label: 'Testing',      color: '#F59E0B', is_blocker: false },
    { id: 'blocked',     label: 'Blocked',      color: '#EF4444', is_blocker: true  },
    { id: 'peer_review', label: 'Peer Review',  color: '#14B8A6', is_blocker: false },
    { id: 'deployed',    label: 'Deployed',     color: '#22C55E', is_blocker: false },
  ],
  general: [
    { id: 'todo',           label: 'To Do',          color: '#6B7280', is_blocker: false },
    { id: 'in_progress',    label: 'In Progress',    color: '#3B82F6', is_blocker: false },
    { id: 'blocked',        label: 'Blocked',        color: '#EF4444', is_blocker: true  },
    { id: 'pending_review', label: 'Pending Review', color: '#F59E0B', is_blocker: false },
    { id: 'done',           label: 'Done',           color: '#22C55E', is_blocker: false },
  ],
};

const WS_STEPS = [
  { id: 1, label: 'Identity' },
  { id: 2, label: 'Template' },
  { id: 3, label: 'Workflow' },
];

function initTriggerConfig(templateId, memberIds = []) {
  const cols = TEMPLATE_COLUMNS[templateId] || TEMPLATE_COLUMNS.engineering;
  const cfg = {};
  // All columns except the first are trigger-eligible
  cols.slice(1).forEach((col) => {
    cfg[col.id] = {
      popup_enabled: true,
      suggest_dependency: col.is_blocker,
      suggest_approval: false,
      auto_insert: false,
      notify_member_ids: [],
    };
  });
  return cfg;
}

export default function SetupWorkspaceModal({ projectId, project, preferredTemplate, onClose, onSuccess }) {
  const { currentUserId } = useApp();
  const { data: bootstrap } = useWorkspaceData();
  const avatarInputRef = useRef(null);
  const [wsStep, setWsStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const stakeholderIds = useMemo(
    () => (project?.stakeholders || []).filter((s) => s.member_id).map((s) => s.member_id),
    [project]
  );
  const allMembers = bootstrap?.team_members || [];
  const [localMembers, setLocalMembers] = useState(allMembers);

  useEffect(() => {
    if (!allMembers.length) {
      fetchAuthJSON(`${API}/data`)
        .then((d) => { if (d?.team_members?.length) setLocalMembers(d.team_members); })
        .catch(() => {});
    }
  }, [allMembers.length]);

  const resolvedMembers = localMembers.length ? localMembers : allMembers;
  const stakeholderMembers = resolvedMembers.filter((m) => stakeholderIds.includes(m.id));

  // Step 1 — Identity
  const [wsName, setWsName] = useState(() => {
    const n = (project?.name || '').trim();
    return n ? `${n} Workspace` : 'Workspace';
  });
  const [wsEmoji, setWsEmoji] = useState('⚙️');
  const [wsAvatarUrl, setWsAvatarUrl] = useState('');
  const [wsColor, setWsColor] = useState('#6C5CE7');

  // Step 2 — Template
  const initialTemplate = (preferredTemplate && TEMPLATE_COLUMNS[preferredTemplate]) ? preferredTemplate : 'engineering';
  const [templateId, setTemplateId] = useState(initialTemplate);
  const [columnLabels, setColumnLabels] = useState(() => {
    const cols = TEMPLATE_COLUMNS[initialTemplate] || TEMPLATE_COLUMNS.engineering;
    return Object.fromEntries(cols.map((c) => [c.id, c.label]));
  });
  const [wsContributors, setWsContributors] = useState(() => [...stakeholderIds]);

  // Step 3 — Workflow
  const [triggerConfig, setTriggerConfig] = useState(() => initTriggerConfig(initialTemplate));

  // When template changes, reset column labels and trigger config
  function handleTemplateChange(id) {
    setTemplateId(id);
    const cols = TEMPLATE_COLUMNS[id] || TEMPLATE_COLUMNS.engineering;
    setColumnLabels(Object.fromEntries(cols.map((c) => [c.id, c.label])));
    setTriggerConfig(initTriggerConfig(id));
  }

  const currentTemplateCols = TEMPLATE_COLUMNS[templateId] || TEMPLATE_COLUMNS.engineering;
  // Trigger-eligible columns = all except first
  const triggerCols = currentTemplateCols.slice(1);

  function updateTrigger(colId, field, value) {
    setTriggerConfig((prev) => ({
      ...prev,
      [colId]: { ...prev[colId], [field]: value },
    }));
  }

  function toggleNotifyMember(colId, memberId) {
    setTriggerConfig((prev) => {
      const curr = prev[colId]?.notify_member_ids || [];
      return {
        ...prev,
        [colId]: {
          ...prev[colId],
          notify_member_ids: curr.includes(memberId)
            ? curr.filter((id) => id !== memberId)
            : [...curr, memberId],
        },
      };
    });
  }

  function toggleContributor(id) {
    setWsContributors((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  }

  async function handleCreate() {
    if (!wsName.trim()) { setError('Workspace name is required.'); return; }
    setSaving(true);
    setError('');
    try {
      await fetchAuthJSON(`${API}/kanban/workspace`, {
        method: 'POST',
        body: JSON.stringify({
          project_id: projectId,
          name: wsName.trim(),
          emoji: wsEmoji,
          avatar_url: wsAvatarUrl || null,
          color: wsColor,
          template_id: templateId,
          column_labels: columnLabels,
          contributor_ids: wsContributors,
          trigger_config: triggerConfig,
          user_id: currentUserId || undefined,
        }),
      });
      onSuccess();
    } catch (err) {
      setError(err.message || 'Could not create workspace.');
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    function onKey(e) { if (e.key === 'Escape' && !saving) onClose(); }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-dos-surface border border-dos-border rounded-2xl w-full max-w-[540px] shadow-2xl flex flex-col max-h-[92vh]">

        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-dos-border shrink-0">
          {/* Breadcrumb */}
          <div className="flex items-center gap-2 mb-3">
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-dos-surface2 border border-dos-border text-dos-muted uppercase tracking-wider">
              Project
            </span>
            <ChevronRight size={12} className="text-dos-muted/50" />
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-dos-accent/15 border border-dos-accent/30 text-dos-accent uppercase tracking-wider">
              Workspace
            </span>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="ml-auto w-7 h-7 flex items-center justify-center rounded-md text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all disabled:opacity-50"
            >
              <X size={14} />
            </button>
          </div>

          <h2 className="text-base font-bold text-dos-text">Workspace Setup</h2>
          <p className="text-[11px] text-dos-muted mt-0.5">
            Step {wsStep} of 3 — {WS_STEPS[wsStep - 1].label === 'Identity' ? 'Name & avatar' : wsStep === 2 ? 'Columns & team' : 'Trigger actions'}
          </p>

          {/* Step progress */}
          <div className="flex gap-1.5 mt-3">
            {WS_STEPS.map((s) => (
              <div key={s.id} className="flex-1">
                <div className={`h-0.5 rounded-full transition-all ${wsStep >= s.id ? 'bg-dos-accent' : 'bg-dos-surface2'}`} />
                <div className={`text-[9px] mt-1 text-center transition-colors ${wsStep === s.id ? 'text-dos-accent font-bold' : wsStep > s.id ? 'text-dos-muted' : 'text-dos-muted/40'}`}>
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div className="text-xs text-dos-danger bg-dos-danger/10 border border-dos-danger/20 px-3 py-2 rounded-lg">{error}</div>
          )}

          {/* ── STEP 1: Identity ── */}
          {wsStep === 1 && (
            <>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Workspace Name</label>
                <input
                  autoFocus
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  className="input-field text-sm w-full"
                  placeholder="e.g. AI Platform Workspace"
                />
              </div>

              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Avatar</label>
                <div className="flex items-center gap-2 mb-2.5">
                  <input ref={avatarInputRef} type="file" accept="image/*" className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (ev) => setWsAvatarUrl(ev.target.result);
                      reader.readAsDataURL(file);
                      e.target.value = '';
                    }}
                  />
                  <button type="button" onClick={() => avatarInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dos-border text-dos-muted text-xs font-medium hover:border-dos-accent/40 hover:text-dos-text transition-all">
                    <Upload size={11} /> Upload from device
                  </button>
                  {wsAvatarUrl && (
                    <button type="button" onClick={() => setWsAvatarUrl('')} className="text-xs text-dos-muted hover:text-dos-danger transition-colors">
                      Remove
                    </button>
                  )}
                </div>
                {!wsAvatarUrl && (
                  <div className="grid grid-cols-8 gap-1.5">
                    {AVATAR_EMOJIS.map((em) => (
                      <button key={em} type="button" onClick={() => setWsEmoji(em)}
                        className={`w-full aspect-square flex items-center justify-center text-xl rounded-xl border transition-all ${wsEmoji === em ? 'border-dos-accent bg-dos-accent/10' : 'border-dos-border bg-dos-surface2 hover:border-dos-accent/40'}`}>
                        {em}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Accent Colour</label>
                <div className="flex gap-3">
                  {AVATAR_COLORS.map((col) => (
                    <button key={col} type="button" onClick={() => setWsColor(col)}
                      className={`w-8 h-8 rounded-full border-[3px] transition-all ${wsColor === col ? 'border-dos-text scale-110' : 'border-transparent hover:scale-105'}`}
                      style={{ background: col }} />
                  ))}
                </div>
              </div>

              {/* Preview */}
              <div className="p-4 bg-dos-surface2 rounded-xl flex items-center gap-3 border border-dos-border">
                <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl shrink-0 overflow-hidden"
                  style={{ background: `${wsColor}22`, border: `1.5px solid ${wsColor}55` }}>
                  {wsAvatarUrl ? <img src={wsAvatarUrl} alt="" className="w-full h-full object-cover" /> : wsEmoji}
                </div>
                <div>
                  <div className="text-sm font-semibold text-dos-text">{wsName || 'Workspace'}</div>
                  <div className="text-[10px] text-dos-muted mt-0.5">Workspace preview</div>
                </div>
              </div>
            </>
          )}

          {/* ── STEP 2: Template ── */}
          {wsStep === 2 && (
            <>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2.5">Workflow Template</label>
                <div className="grid grid-cols-2 gap-2">
                  {TEMPLATE_GRID.map((t) => {
                    const active = t.id === templateId;
                    return (
                      <button key={t.id} type="button" onClick={() => handleTemplateChange(t.id)}
                        className={`text-left rounded-xl border px-3.5 py-3 flex items-start gap-2.5 transition-all ${active ? 'border-dos-accent bg-dos-accent/8' : 'border-dos-border hover:border-dos-accent/30 hover:bg-dos-surface2'}`}>
                        <span className="text-xl shrink-0 mt-0.5">{t.icon}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-dos-text">{t.label}</div>
                          <div className="text-[10px] text-dos-muted mt-0.5 leading-tight">{t.hint}</div>
                        </div>
                        {active && <Check size={13} className="text-dos-accent shrink-0 mt-0.5" strokeWidth={2.5} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Column Names</label>
                <div className="space-y-1.5">
                  {currentTemplateCols.map((col) => (
                    <div key={col.id} className="flex items-center gap-2.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: col.color }} />
                      <input
                        value={columnLabels[col.id] ?? col.label}
                        onChange={(e) => setColumnLabels((prev) => ({ ...prev, [col.id]: e.target.value }))}
                        className="flex-1 bg-dos-surface2 border border-dos-border rounded-xl px-3 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                        maxLength={40}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-1">
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Workspace Contributors</label>
                <p className="text-[10px] text-dos-muted mb-3">Only project stakeholders can be workspace contributors.</p>
                {stakeholderMembers.length === 0 ? (
                  <p className="text-[10px] text-dos-muted italic">No stakeholders yet — only the owner will have access.</p>
                ) : (
                  <div className="space-y-0.5">
                    {stakeholderMembers.map((m) => {
                      const checked = wsContributors.includes(m.id);
                      const initials = m.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
                      return (
                        <label key={m.id} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${checked ? 'bg-dos-accent/8' : 'hover:bg-dos-surface2'}`}>
                          <input type="checkbox" checked={checked} onChange={() => toggleContributor(m.id)}
                            className="rounded border-dos-border accent-dos-accent shrink-0" />
                          <div className="w-8 h-8 rounded-full bg-dos-accent/15 flex items-center justify-center text-[10px] font-bold text-dos-accent shrink-0">
                            {initials}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-dos-text truncate">{m.name}</div>
                            <div className="text-[10px] text-dos-muted truncate">{m.job_title || m.role_type || ''}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ── STEP 3: Workflow ── */}
          {wsStep === 3 && (
            <>
              <p className="text-xs text-dos-muted leading-relaxed">
                Configure what happens when a task moves into key columns. These can be changed later from the workspace settings.
              </p>

              <div className="space-y-3">
                {triggerCols.map((col) => {
                  const cfg = triggerConfig[col.id] || {};
                  const isBlocker = col.is_blocker;
                  const typeLabel = isBlocker ? 'Blocker' : 'Handoff';
                  const typeColor = isBlocker ? 'bg-red-100 text-red-600 border-red-200' : 'bg-purple-50 text-purple-500 border-purple-200';
                  const popupOn = cfg.popup_enabled !== false;

                  return (
                    <div key={col.id} className="rounded-xl border border-dos-border bg-dos-surface2/60 overflow-hidden">
                      {/* Card header */}
                      <div className="flex items-center gap-2.5 px-4 py-3">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ background: col.color }} />
                        <span className="text-xs font-semibold text-dos-text flex-1">{columnLabels[col.id] || col.label}</span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${typeColor}`}>{typeLabel}</span>
                        <div className="flex items-center gap-2 ml-2">
                          <span className="text-[10px] text-dos-muted">Popup</span>
                          <button
                            type="button"
                            onClick={() => updateTrigger(col.id, 'popup_enabled', !popupOn)}
                            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${popupOn ? 'bg-dos-accent' : 'bg-dos-surface'} border border-dos-border`}
                          >
                            <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform ${popupOn ? 'translate-x-4' : 'translate-x-0'}`} />
                          </button>
                        </div>
                      </div>

                      {/* Expanded content when popup is on */}
                      {popupOn && (
                        <div className="border-t border-dos-border px-4 py-3 space-y-3 bg-white/40">
                          {isBlocker && (
                            <div className="space-y-2">
                              {[
                                { field: 'suggest_dependency', label: 'Suggest creating a dependency task', hint: 'Prompt the user to add a prerequisite in the graph, assigned to whoever is blocking' },
                                { field: 'suggest_approval',   label: 'Suggest creating an approval task instead', hint: 'If the blocker is an approval event, create an approval task and route it to the approver' },
                                { field: 'auto_insert',        label: 'Auto-insert dependency before blocked task in graph', hint: 'Automatically positions the new task as a prerequisite in the graph' },
                              ].map(({ field, label, hint }) => (
                                <label key={field} className="flex items-start gap-2.5 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={!!cfg[field]}
                                    onChange={(e) => updateTrigger(col.id, field, e.target.checked)}
                                    className="rounded border-dos-border accent-dos-accent mt-0.5 shrink-0"
                                  />
                                  <div>
                                    <div className="text-xs font-medium text-dos-text">{label}</div>
                                    <div className="text-[10px] text-dos-muted leading-snug mt-0.5">{hint}</div>
                                  </div>
                                </label>
                              ))}
                            </div>
                          )}

                          {/* Notify recipients */}
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-dos-muted mb-2">
                              {isBlocker ? 'Default notify on block' : 'Default notify recipients'}
                            </div>
                            {resolvedMembers.length === 0 ? (
                              <p className="text-[10px] text-dos-muted italic">No team members found.</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {resolvedMembers.map((m) => {
                                  const firstName = (m.name || '').split(' ')[0];
                                  const selected = (cfg.notify_member_ids || []).includes(m.id);
                                  return (
                                    <button
                                      key={m.id}
                                      type="button"
                                      onClick={() => toggleNotifyMember(col.id, m.id)}
                                      className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${selected ? 'border-dos-accent bg-dos-accent/10 text-dos-accent' : 'border-dos-border text-dos-muted hover:border-dos-accent/40'}`}
                                    >
                                      {firstName}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                            <p className="text-[10px] text-dos-muted mt-2 italic">
                              Pre-selected in the popup — users can still change recipients at runtime.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center px-6 py-4 border-t border-dos-border shrink-0 gap-2">
          <div className="flex items-center gap-3">
            {wsStep > 1 && (
              <button type="button" onClick={() => setWsStep((s) => s - 1)}
                className="flex items-center gap-1 text-xs text-dos-muted hover:text-dos-text transition-colors">
                <ChevronLeft size={12} /> Back
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            {wsStep === 1 && (
              <button type="button" onClick={onClose}
                className="text-xs text-dos-muted hover:text-dos-text transition-colors">
                Skip workspace
              </button>
            )}
            {wsStep === 3 && (
              <button type="button" onClick={onClose}
                className="text-xs text-dos-muted hover:text-dos-text transition-colors">
                Skip
              </button>
            )}

            {wsStep < 3 ? (
              <button
                type="button"
                onClick={() => { if (wsStep === 1 && !wsName.trim()) { setError('Workspace name is required.'); return; } setError(''); setWsStep((s) => s + 1); }}
                className="btn-primary text-xs flex items-center gap-1.5 px-4 py-2"
              >
                Continue <ChevronRight size={12} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCreate}
                disabled={saving || !wsName.trim()}
                className="btn-primary text-xs px-5 py-2 disabled:opacity-50"
              >
                {saving ? 'Creating…' : 'Create & Launch'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
