import React, { useState, useRef, useEffect, useMemo } from 'react';
import { X, Kanban, Upload, Save, ChevronDown, Check, Search } from 'lucide-react';
import { API, useWorkspaceData } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';

const AVATAR_EMOJIS = ['⚙️', '🚀', '📊', '💡', '🎯', '🔧', '📱', '🌐', '🔐', '📋', '⚡', '🧠', '💼', '📣', '🔬', '🏗️'];
const AVATAR_COLORS = ['#6C5CE7', '#3B82F6', '#22C55E', '#F59E0B', '#EF4444', '#EC4899', '#64748B'];

function memberMatchesContributorSearch(m, query) {
  const s = query.trim().toLowerCase();
  if (!s) return false;
  const name = String(m.name || '').toLowerCase();
  const email = String(m.email || '').toLowerCase();
  return name.includes(s) || email.includes(s);
}

const WORKFLOW_TEMPLATES = [
  { id: 'engineering', label: 'Software Engineering', hint: 'Sprint-style with code review & QA' },
  { id: 'product', label: 'Product Management', hint: 'Discovery through delivery' },
  { id: 'general', label: 'General', hint: 'Simple To Do → Done' },
  { id: 'sales', label: 'Sales Pipeline', hint: 'Prospect to close' },
  { id: 'marketing', label: 'Marketing Campaign', hint: 'Ideas to published' },
  { id: 'operations', label: 'Operations / Compliance', hint: 'Requests & approvals' },
  { id: 'data_ml', label: 'Data / ML', hint: 'Experiments to deployment' },
];

/**
 * First-time workspace creation for an existing project (POST /api/kanban/workspace).
 */
export default function SetupWorkspaceModal({ projectId, project, onClose, onSuccess }) {
  const { data: bootstrap } = useWorkspaceData();
  const avatarInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const stakeholderIds = (project?.stakeholders || []).filter((s) => s.member_id).map((s) => s.member_id);
  const allMembers = bootstrap?.team_members || [];

  const [wsName, setWsName] = useState(() => {
    const n = (project?.name || '').trim();
    return n ? `${n} Workspace` : 'Workspace';
  });
  const [wsEmoji, setWsEmoji] = useState('⚙️');
  const [wsAvatarUrl, setWsAvatarUrl] = useState('');
  const [wsColor, setWsColor] = useState('#6C5CE7');
  const [templateId, setTemplateId] = useState('engineering');
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const templatePickerRef = useRef(null);
  const [wsContributors, setWsContributors] = useState(() => [...stakeholderIds]);
  const [contributorSearch, setContributorSearch] = useState('');

  const [localMembers, setLocalMembers] = useState(allMembers);

  const selectedTemplate = WORKFLOW_TEMPLATES.find((t) => t.id === templateId) || WORKFLOW_TEMPLATES[0];

  useEffect(() => {
    if (!templateMenuOpen) return;
    function onDoc(e) {
      if (templatePickerRef.current && !templatePickerRef.current.contains(e.target)) setTemplateMenuOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [templateMenuOpen]);

  useEffect(() => {
    if (!templateMenuOpen) return;
    function onKey(e) {
      if (e.key === 'Escape') setTemplateMenuOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [templateMenuOpen]);
  useEffect(() => {
    if (!allMembers.length) {
      fetchAuthJSON(`${API}/data`)
        .then((d) => {
          if (d?.team_members?.length) setLocalMembers(d.team_members);
        })
        .catch(() => {});
    }
  }, [allMembers.length]);

  const resolvedMembers = localMembers.length ? localMembers : allMembers;
  const stakeholderMembers = resolvedMembers.filter((m) => stakeholderIds.includes(m.id));

  const filteredStakeholdersForSearch = useMemo(
    () => stakeholderMembers.filter((m) => memberMatchesContributorSearch(m, contributorSearch)),
    [stakeholderMembers, contributorSearch],
  );

  const selectedStakeholderMembers = useMemo(
    () => stakeholderMembers.filter((m) => wsContributors.includes(m.id)),
    [stakeholderMembers, wsContributors],
  );

  function toggleContributor(id) {
    setWsContributors((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleCreate() {
    if (!wsName.trim()) {
      setError('Workspace name is required.');
      return;
    }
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
          contributor_ids: wsContributors,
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
    function onKey(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saving, onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-dos-surface border border-dos-border rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-dos-border shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-dos-accent/10 border border-dos-accent/25 flex items-center justify-center shrink-0">
              <Kanban size={18} className="text-dos-accent" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-dos-text">Set up Workspace</h2>
              <p className="text-[10px] text-dos-muted mt-0.5 truncate">Kanban board for {project?.name || 'project'}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="w-7 h-7 flex items-center justify-center rounded-md text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all disabled:opacity-50"
          >
            <X size={14} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div className="text-xs text-dos-danger bg-dos-danger/10 border border-dos-danger/20 px-3 py-2 rounded-lg">{error}</div>
          )}

          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Workspace name</label>
            <input
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              className="input-field text-sm w-full"
              placeholder="e.g. AI Platform Workspace"
            />
          </div>

          <div ref={templatePickerRef} className="relative">
            <label id="ws-template-label" className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">
              Workflow template
            </label>
            <button
              type="button"
              onClick={() => setTemplateMenuOpen((o) => !o)}
              disabled={saving}
              className="relative w-full text-left rounded-lg border border-dos-border bg-dos-surface2 px-3 py-2.5 pr-10 transition-all hover:border-dos-accent/35 focus:outline-none focus:border-dos-accent/60 focus:ring-2 focus:ring-dos-accent2/25 disabled:opacity-50"
              aria-expanded={templateMenuOpen}
              aria-haspopup="listbox"
              aria-labelledby="ws-template-label"
            >
              <div className="min-w-0 pr-1">
                <div className="text-sm font-semibold text-dos-text">{selectedTemplate.label}</div>
                <div className="text-[11px] text-dos-muted mt-0.5 leading-snug">{selectedTemplate.hint}</div>
              </div>
              <ChevronDown
                className={`pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-dos-muted transition-transform ${templateMenuOpen ? 'rotate-180' : ''}`}
                aria-hidden
              />
            </button>

            {templateMenuOpen && (
              <ul
                role="listbox"
                aria-label="Workflow templates"
                className="absolute z-[60] left-0 right-0 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-dos-border bg-dos-surface py-1 shadow-[0_12px_40px_rgba(0,0,0,0.12)] ring-1 ring-black/5"
              >
                {WORKFLOW_TEMPLATES.map((t) => {
                  const active = t.id === templateId;
                  return (
                    <li key={t.id} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setTemplateId(t.id);
                          setTemplateMenuOpen(false);
                        }}
                        className={`flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors border-l-[3px] ${
                          active
                            ? 'border-dos-accent bg-dos-accent/8'
                            : 'border-transparent hover:bg-dos-surface2'
                        }`}
                      >
                        <span className="mt-0.5 shrink-0 text-dos-accent">
                          {active ? <Check size={14} strokeWidth={2.5} /> : <span className="inline-block w-[14px]" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-dos-text">{t.label}</span>
                          <span className="block text-[11px] text-dos-muted mt-0.5 leading-snug">{t.hint}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Avatar</label>
            <div className="flex items-center gap-2 mb-2">
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = (ev) => setWsAvatarUrl(ev.target.result);
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                  wsAvatarUrl
                    ? 'border-dos-accent bg-dos-accent/10 text-dos-accent'
                    : 'border-dos-border text-dos-muted hover:border-dos-accent/40 hover:text-dos-text'
                }`}
              >
                <Upload size={11} /> {wsAvatarUrl ? 'Change image' : 'Upload from device'}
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
                  <button
                    key={em}
                    type="button"
                    onClick={() => setWsEmoji(em)}
                    className={`w-full aspect-square flex items-center justify-center text-lg rounded-lg border transition-all ${
                      wsEmoji === em ? 'border-dos-accent bg-dos-accent/10' : 'border-dos-border bg-dos-surface2 hover:border-dos-accent/40'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Accent colour</label>
            <div className="flex gap-2.5 flex-wrap">
              {AVATAR_COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setWsColor(col)}
                  className={`w-7 h-7 rounded-full border-2 transition-all ${wsColor === col ? 'border-dos-text scale-110' : 'border-transparent hover:scale-105'}`}
                  style={{ background: col }}
                />
              ))}
            </div>
          </div>

          <div className="p-4 bg-dos-surface2 rounded-xl flex items-center gap-3 border border-dos-border">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 overflow-hidden"
              style={{ background: `${wsColor}22`, border: `1.5px solid ${wsColor}55` }}
            >
              {wsAvatarUrl ? <img src={wsAvatarUrl} alt="" className="w-full h-full object-cover" /> : wsEmoji}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-dos-text truncate">{wsName || 'Workspace'}</div>
              <div className="text-[10px] text-dos-muted mt-0.5">Preview</div>
            </div>
          </div>

          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Workspace contributors</label>
            <p className="text-[10px] text-dos-muted mb-2">Only project stakeholders can be added. The project owner is always included.</p>
            {stakeholderMembers.length === 0 ? (
              <p className="text-[10px] text-dos-muted italic">No stakeholders on this project yet — only the owner will have access until you add people to the project.</p>
            ) : (
              <div className="space-y-3">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dos-muted"
                    aria-hidden
                  />
                  <input
                    type="search"
                    value={contributorSearch}
                    onChange={(e) => setContributorSearch(e.target.value)}
                    placeholder="Search by name or email…"
                    className="input-field text-sm w-full !pl-11 pr-3"
                    aria-label="Search contributors"
                    autoComplete="off"
                  />
                </div>

                {selectedStakeholderMembers.length > 0 && (
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-wider text-dos-muted mb-1.5">
                      Selected ({selectedStakeholderMembers.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto overscroll-contain pr-0.5">
                      {selectedStakeholderMembers.map((m) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1 max-w-full pl-2 pr-1 py-0.5 rounded-lg bg-dos-accent/10 border border-dos-accent/20 text-xs text-dos-text"
                        >
                          <span className="truncate">{m.name}</span>
                          <button
                            type="button"
                            onClick={() => toggleContributor(m.id)}
                            className="shrink-0 p-0.5 rounded-md text-dos-muted hover:text-dos-danger hover:bg-dos-danger/10 transition-colors"
                            aria-label={`Remove ${m.name}`}
                          >
                            <X size={12} strokeWidth={2} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {contributorSearch.trim() ? (
                  <div className="rounded-lg border border-dos-border bg-dos-surface2/50 max-h-44 overflow-y-auto">
                    {filteredStakeholdersForSearch.length === 0 ? (
                      <p className="text-xs text-dos-muted text-center py-6 px-3">No stakeholders match that search.</p>
                    ) : (
                      <ul className="py-1">
                        {filteredStakeholdersForSearch.map((m) => {
                          const checked = wsContributors.includes(m.id);
                          return (
                            <li key={m.id}>
                              <label className="flex items-center gap-3 py-2 px-3 rounded-lg mx-0.5 hover:bg-dos-surface cursor-pointer transition-colors">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleContributor(m.id)}
                                  className="rounded border-dos-border accent-dos-accent shrink-0"
                                />
                                <div className="w-7 h-7 rounded-full bg-dos-accent/15 flex items-center justify-center text-[10px] font-bold text-dos-accent shrink-0">
                                  {m.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-medium text-dos-text truncate">{m.name}</div>
                                  <div className="text-[10px] text-dos-muted truncate">{m.email || m.job_title || m.role_type || '—'}</div>
                                </div>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-[10px] text-dos-muted leading-relaxed">
                    Type a name or email to find stakeholders and toggle access. Your selections stay in <span className="font-medium text-dos-text/80">Selected</span> above.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-dos-border shrink-0">
          <button type="button" onClick={onClose} disabled={saving} className="text-xs text-dos-muted hover:text-dos-text transition-colors disabled:opacity-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCreate}
            disabled={saving || !wsName.trim()}
            className="flex items-center gap-1.5 px-4 py-2 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors disabled:opacity-50"
          >
            <Save size={11} /> {saving ? 'Creating…' : 'Create workspace'}
          </button>
        </div>
      </div>
    </div>
  );
}
