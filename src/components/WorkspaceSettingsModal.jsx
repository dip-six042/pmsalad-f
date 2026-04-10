import React, { useState, useRef, useEffect } from 'react';
import { X, Check, Upload, Save } from 'lucide-react';
import { API } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import { useWorkspaceData } from '../data/useWorkspaceData';
import { useApp } from '../context/AppContext';

const AVATAR_EMOJIS = ['⚙️','🚀','📊','💡','🎯','🔧','📱','🌐','🔐','📋','⚡','🧠','💼','📣','🔬','🏗️'];
const AVATAR_COLORS = ['#6C5CE7','#3B82F6','#22C55E','#F59E0B','#EF4444','#EC4899','#64748B'];

export default function WorkspaceSettingsModal({ projectId, project, workspaceMeta, workflowColumns, onClose, onSaved }) {
  const { data: bootstrap } = useWorkspaceData();
  const { currentUserId } = useApp();
  const avatarInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Identity fields
  const [wsName, setWsName] = useState(workspaceMeta.name || '');
  const [wsEmoji, setWsEmoji] = useState(workspaceMeta.emoji || '⚙️');
  const [wsAvatarUrl, setWsAvatarUrl] = useState(workspaceMeta.avatar_url || '');
  const [wsColor, setWsColor] = useState(workspaceMeta.color || '#6C5CE7');

  // Contributors — only project stakeholders
  const allMembers = bootstrap?.team_members || [];
  const stakeholderIds = (project.stakeholders || []).filter((s) => s.member_id).map((s) => s.member_id);
  const stakeholderMembers = allMembers.filter((m) => stakeholderIds.includes(m.id));
  const [wsContributors, setWsContributors] = useState(
    (workspaceMeta.contributor_ids || []).filter((id) => stakeholderIds.includes(id))
  );

  // Also fetch fresh members if bootstrap is empty
  const [localMembers, setLocalMembers] = useState(allMembers);
  useEffect(() => {
    if (!allMembers.length) {
      fetchAuthJSON(`${API}/data`)
        .then((d) => { if (d?.team_members?.length) setLocalMembers(d.team_members); })
        .catch(() => {});
    }
  }, [allMembers.length]);
  const resolvedStakeholderMembers = localMembers.filter((m) => stakeholderIds.includes(m.id));

  // Column labels
  const [columns, setColumns] = useState(
    (workflowColumns || []).map((c) => ({ id: c.id, label: c.label, color: c.color }))
  );

  function toggleContributor(id) {
    setWsContributors((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  }

  async function handleSave() {
    if (!wsName.trim()) { setError('Workspace name is required.'); return; }
    setSaving(true);
    setError('');
    try {
      await fetchAuthJSON(`${API}/kanban/workspace/${projectId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: wsName.trim(),
          emoji: wsAvatarUrl ? wsEmoji : wsEmoji,
          avatar_url: wsAvatarUrl || null,
          color: wsColor,
          contributor_ids: wsContributors,
          column_labels: Object.fromEntries(columns.map((c) => [c.id, c.label])),
          user_id: currentUserId || undefined,
        }),
      });
      onSaved();
    } catch (err) {
      setError(err.message || 'Failed to save workspace settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-dos-surface border border-dos-border rounded-xl w-full max-w-lg shadow-2xl flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dos-border shrink-0">
          <div>
            <h2 className="text-sm font-bold text-dos-text">Manage Workspace</h2>
            <p className="text-[10px] text-dos-muted mt-0.5">{project.name}</p>
          </div>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-md text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all">
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {error && <div className="text-xs text-dos-danger bg-dos-danger/10 border border-dos-danger/20 px-3 py-2 rounded-lg">{error}</div>}

          {/* Name */}
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Workspace Name</label>
            <input
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              className="input-field text-sm"
              placeholder="e.g. AI Platform Workspace"
            />
          </div>

          {/* Avatar */}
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
                  reader.onload = (ev) => { setWsAvatarUrl(ev.target.result); };
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${wsAvatarUrl ? 'border-dos-accent bg-dos-accent/10 text-dos-accent' : 'border-dos-border text-dos-muted hover:border-dos-accent/40 hover:text-dos-text'}`}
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
                  <button key={em} type="button" onClick={() => setWsEmoji(em)}
                    className={`w-full aspect-square flex items-center justify-center text-lg rounded-lg border transition-all ${wsEmoji === em ? 'border-dos-accent bg-dos-accent/10' : 'border-dos-border bg-dos-surface2 hover:border-dos-accent/40'}`}>
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Accent colour */}
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Accent Colour</label>
            <div className="flex gap-2.5">
              {AVATAR_COLORS.map((col) => (
                <button key={col} type="button" onClick={() => setWsColor(col)}
                  className={`w-7 h-7 rounded-full border-2 transition-all ${wsColor === col ? 'border-dos-text scale-110' : 'border-transparent hover:scale-105'}`}
                  style={{ background: col }} />
              ))}
            </div>
          </div>

          {/* Preview */}
          <div className="p-4 bg-dos-surface2 rounded-xl flex items-center gap-3 border border-dos-border">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 overflow-hidden" style={{ background: `${wsColor}22`, border: `1.5px solid ${wsColor}55` }}>
              {wsAvatarUrl ? <img src={wsAvatarUrl} alt="avatar" className="w-full h-full object-cover" /> : wsEmoji}
            </div>
            <div>
              <div className="text-sm font-semibold text-dos-text">{wsName || 'Workspace Name'}</div>
              <div className="text-[10px] text-dos-muted mt-0.5">Workspace preview</div>
            </div>
          </div>

          {/* Column Labels */}
          {columns.length > 0 && (
            <div>
              <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Column Names</label>
              <div className="space-y-1.5">
                {columns.map((col, i) => (
                  <div key={col.id} className="flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: col.color }} />
                    <input
                      value={col.label}
                      onChange={(e) => setColumns((prev) => prev.map((c, j) => j === i ? { ...c, label: e.target.value } : c))}
                      className="flex-1 bg-dos-surface2 border border-dos-border rounded-lg px-3 py-1.5 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                      maxLength={40}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Contributors */}
          <div>
            <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Workspace Contributors</label>
            <p className="text-[10px] text-dos-muted mb-2">Only project stakeholders can be contributors.</p>
            {resolvedStakeholderMembers.length === 0 ? (
              <p className="text-[10px] text-dos-muted italic">No stakeholders found for this project.</p>
            ) : (
              <div className="space-y-1 max-h-44 overflow-y-auto">
                {resolvedStakeholderMembers.map((m) => {
                  const checked = wsContributors.includes(m.id);
                  return (
                    <label key={m.id} className="flex items-center gap-3 py-1.5 px-2 rounded-lg hover:bg-dos-surface2 cursor-pointer transition-colors">
                      <input type="checkbox" checked={checked} onChange={() => toggleContributor(m.id)} className="rounded border-dos-border accent-dos-accent" />
                      <div className="w-6 h-6 rounded-full bg-dos-accent/15 flex items-center justify-center text-[9px] font-bold text-dos-accent shrink-0">
                        {m.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs text-dos-text truncate">{m.name}</div>
                        <div className="text-[10px] text-dos-muted">{m.job_title || m.role_type || ''}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-dos-border shrink-0">
          <button onClick={onClose} className="text-xs text-dos-muted hover:text-dos-text transition-colors">
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || !wsName.trim()}
            className="flex items-center gap-1.5 px-4 py-2 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors disabled:opacity-50"
          >
            <Save size={11} /> {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  );
}
