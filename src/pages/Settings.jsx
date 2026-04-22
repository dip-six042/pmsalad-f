import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Globe,
  Puzzle,
  CheckCircle,
  Wifi,
  WifiOff,
  Target,
  Building2,
  Clock,
  Settings as SettingsIcon,
  Camera,
  Layers,
  Lock,
  Eye,
  EyeOff,
  MessageSquare,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useHealthCheck, useWorkspaceData, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { useApp } from '../context/AppContext';
import { useClockPreferences } from '../context/ClockPreferencesContext';
import { PageHeader } from '../components/SharedComponents';
import SettingsOrganization from '../components/settings/SettingsOrganization';
import { ClockPreview } from '../components/ClockWidget';
import UserAvatar from '../components/UserAvatar';
import { fetchAuthJSON, API, authUrl, notifyAuthUserUpdated } from '../lib/apiClient';
import { persistBrandingFromAuthUser } from '../lib/branding.js';
import { setTermPref, getTermPref } from '../hooks/useTerminology';

const TIMEZONE_OPTIONS = [
  { value: '', label: 'Local (browser)' },
  { value: 'Africa/Lagos', label: 'Lagos (WAT)' },
  { value: 'Europe/London', label: 'London (GMT/BST)' },
  { value: 'UTC', label: 'UTC' },
  { value: 'America/New_York', label: 'New York (ET)' },
  { value: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
  { value: 'Asia/Dubai', label: 'Dubai (GST)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { value: 'Australia/Sydney', label: 'Sydney (AEDT)' },
];

function ToggleRow({ label, on, onToggle }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-dos-border/50 last:border-0">
      <span className="text-xs text-dos-muted">{label}</span>
      <button
        type="button"
        onClick={onToggle}
        className={`w-10 h-5 rounded-full transition-all relative shrink-0 ${on ? 'bg-dos-accent' : 'bg-dos-surface2 border border-dos-border'}`}
        aria-pressed={on}
      >
        <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${on ? 'left-5' : 'left-0.5'}`} />
      </button>
    </div>
  );
}

function Section({ icon: Icon, title, children }) {
  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
        <Icon size={14} className="text-dos-accent" />
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function SettingRow({ label, value, badge, badgeColor = 'text-dos-success' }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-dos-border/50 last:border-0">
      <span className="text-xs text-dos-muted">{label}</span>
      <div className="flex items-center gap-2">
        {value && <span className="text-xs text-dos-text font-mono">{value}</span>}
        {badge && <span className={`text-[10px] px-1.5 py-0.5 rounded-md bg-current/10 font-medium ${badgeColor}`}>{badge}</span>}
      </div>
    </div>
  );
}

const WORKFLOW_OPTIONS = [
  { value: 'engineering', label: 'Software Engineering', description: 'Todo → Code Review → QA → Deploy → Done' },
  { value: 'product', label: 'Product Management', description: 'Discovery → Design → Dev → Review → Done' },
  { value: 'operations', label: 'Operations / Compliance', description: 'Submitted → In Review → Approved' },
  { value: 'sales', label: 'Sales Pipeline', description: 'Prospecting → Qualified → Proposal → Closed' },
  { value: 'marketing', label: 'Marketing Campaign', description: 'Ideas → Planning → Production → Published' },
  { value: 'data_ml', label: 'Data / ML', description: 'Exploration → Development → Testing → Deployed' },
  { value: 'general', label: 'General', description: 'To Do → In Progress → Done' },
];

function TerminologySection({ currentUserId }) {
  const [pref, setPref] = useState(getTermPref);
  async function toggle(val) {
    setTermPref(val);
    setPref(val);
    if (currentUserId) {
      try {
        await fetchAuthJSON(`${API}/members/${currentUserId}?user_id=${currentUserId}`, {
          method: 'PATCH',
          body: JSON.stringify({ ui_preferences: { work_item_label: val } }),
        });
      } catch {
        // localStorage already updated
      }
    }
  }
  return (
    <div className="flex flex-col gap-2 py-2 border-b border-dos-border/50">
      <span className="text-xs text-dos-muted">Work item label</span>
      <div className="flex rounded-lg border border-dos-border overflow-hidden p-0.5 bg-dos-surface2/80 self-start">
        <button
          type="button"
          onClick={() => toggle('task')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${pref === 'task' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
        >
          Task
        </button>
        <button
          type="button"
          onClick={() => toggle('ticket')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${pref === 'ticket' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'}`}
        >
          Ticket
        </button>
      </div>
      <p className="text-[10px] text-dos-muted">
        Controls how work items are labelled for you. Dependencies and approvals are unchanged.
      </p>
    </div>
  );
}

function WorkflowTypeSection({ currentMember, currentUserId }) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(currentMember?.workflow_type || 'engineering');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setValue(currentMember?.workflow_type || 'engineering');
  }, [currentMember?.workflow_type]);

  async function save() {
    setSaving(true);
    setMsg('');
    try {
      await fetchAuthJSON(`${API}/members/${currentUserId}?user_id=${currentUserId}`, {
        method: 'PATCH',
        body: JSON.stringify({ workflow_type: value }),
      });
      queryClient.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
      setMsg('Saved.');
    } catch (e) {
      setMsg(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 py-2 border-b border-dos-border/50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Layers size={11} className="text-dos-accent" />
          <span className="text-xs text-dos-muted">Default workflow type</span>
        </div>
        {msg && <span className="text-[10px] text-dos-success">{msg}</span>}
      </div>
      <select
        value={value}
        onChange={(e) => { setValue(e.target.value); setMsg(''); }}
        className="w-full text-xs bg-dos-surface border border-dos-border rounded-lg px-2.5 py-2 text-dos-text outline-none focus:ring-1 focus:ring-dos-accent/40"
      >
        {WORKFLOW_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label} — {o.description}</option>
        ))}
      </select>
      <p className="text-[10px] text-dos-muted">Default Kanban column layout for projects you create.</p>
      <button
        type="button"
        onClick={save}
        disabled={saving || value === currentMember?.workflow_type}
        className="self-start btn-primary text-xs px-4 disabled:opacity-40"
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
    </div>
  );
}

function ProfilePictureSection({ currentMember, currentUserId }) {
  const { setAvatarForUser } = useApp();
  const fileInputRef = useRef(null);
  const [msg, setMsg] = useState('');

  function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setMsg('Please select an image file.'); return; }
    if (file.size > 4 * 1024 * 1024) { setMsg('Image must be under 4 MB.'); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setAvatarForUser(currentUserId, ev.target.result);
      setMsg('Profile picture updated!');
      setTimeout(() => setMsg(''), 2000);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function remove() {
    setAvatarForUser(currentUserId, null);
    setMsg('Picture removed.');
    setTimeout(() => setMsg(''), 1500);
  }

  return (
    <div className="flex items-center gap-4 py-3 border-b border-dos-border/50">
      <div className="relative shrink-0">
        <UserAvatar userId={currentUserId} name={currentMember?.name} size={52} />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-dos-accent text-white flex items-center justify-center hover:bg-dos-accent/90 transition-colors"
          title="Change photo"
        >
          <Camera size={9} />
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xs font-medium text-dos-text">{currentMember?.name || 'Your profile'}</div>
        <div className="text-[10px] text-dos-muted mt-0.5">{currentMember?.job_title || ''}</div>
        <div className="flex items-center gap-2 mt-1.5">
          <button type="button" onClick={() => fileInputRef.current?.click()} className="text-[10px] text-dos-accent hover:underline">
            Upload / change photo
          </button>
          <span className="text-dos-border">·</span>
          <button type="button" onClick={remove} className="text-[10px] text-dos-danger hover:underline">Remove</button>
        </div>
        {msg && <div className="text-[10px] text-dos-success mt-1">{msg}</div>}
      </div>
    </div>
  );
}

function DisplayPreferencesSection({ currentMember, currentUserId }) {
  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
        <SettingsIcon size={14} className="text-dos-accent" />
        <h3 className="text-sm font-semibold">Display</h3>
      </div>
      <div className="space-y-1">
        <ProfilePictureSection currentMember={currentMember} currentUserId={currentUserId} />
        <TerminologySection currentUserId={currentUserId} />
        <WorkflowTypeSection currentMember={currentMember} currentUserId={currentUserId} />
      </div>
    </div>
  );
}

function ChangePasswordSection() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!currentPassword) {
      setErr('Current password is required.');
      return;
    }
    if (newPassword.length < 8) {
      setErr('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErr('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const json = await fetchAuthJSON(authUrl('/auth/change-password'), {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const d = json?.data;
      if (d?.accessToken) localStorage.setItem('dos_access_token', d.accessToken);
      if (d?.refreshToken) localStorage.setItem('dos_refresh_token', d.refreshToken);
      if (d?.user) {
        localStorage.setItem('dos_user', JSON.stringify(d.user));
        persistBrandingFromAuthUser(d.user);
        notifyAuthUserUpdated();
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMsg('Password updated.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not change password');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
        <Lock size={14} className="text-dos-accent" />
        <h3 className="text-sm font-semibold">Password</h3>
      </div>
      <form onSubmit={submit} className="space-y-3">
        {err && <p className="text-xs text-dos-danger">{err}</p>}
        {msg && <p className="text-xs text-dos-success">{msg}</p>}
        <div>
          <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Current password</label>
          <div className="relative mt-1">
            <input
              type={showCurrentPw ? 'text' : 'password'}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setErr('');
                setMsg('');
              }}
              className="input-field w-full text-xs !pr-10"
            />
            <button
              type="button"
              onClick={() => setShowCurrentPw((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
              aria-label={showCurrentPw ? 'Hide password' : 'Show password'}
              aria-pressed={showCurrentPw}
            >
              {showCurrentPw ? <EyeOff size={16} strokeWidth={2} /> : <Eye size={16} strokeWidth={2} />}
            </button>
          </div>
        </div>
        <div>
          <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">New password</label>
          <div className="relative mt-1">
            <input
              type={showNewPw ? 'text' : 'password'}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setErr('');
                setMsg('');
              }}
              className="input-field w-full text-xs !pr-10"
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowNewPw((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
              aria-label={showNewPw ? 'Hide password' : 'Show password'}
              aria-pressed={showNewPw}
            >
              {showNewPw ? <EyeOff size={16} strokeWidth={2} /> : <Eye size={16} strokeWidth={2} />}
            </button>
          </div>
        </div>
        <div>
          <label className="text-[10px] font-medium text-dos-muted uppercase tracking-wider">Confirm new password</label>
          <div className="relative mt-1">
            <input
              type={showConfirmPw ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setErr('');
                setMsg('');
              }}
              className="input-field w-full text-xs !pr-10"
              minLength={8}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPw((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
              aria-label={showConfirmPw ? 'Hide password' : 'Show password'}
              aria-pressed={showConfirmPw}
            >
              {showConfirmPw ? <EyeOff size={16} strokeWidth={2} /> : <Eye size={16} strokeWidth={2} />}
            </button>
          </div>
        </div>
        <button type="submit" disabled={saving} className="btn-primary text-xs px-4">
          {saving ? 'Saving…' : 'Update password'}
        </button>
      </form>
    </div>
  );
}

// ── OKR Weight Configuration (CEO only) ───────────────────────────────────────

const WORK_IMPACT_FACTORS = [
  { key: 'dependency_influence', label: 'Dependency Influence', desc: 'Downstream task centrality in the dependency graph' },
  { key: 'delivery_urgency', label: 'Delivery Urgency', desc: 'Time-sensitivity relative to due date and project timeline' },
  { key: 'cross_team_leverage', label: 'Cross-Team Leverage', desc: 'Whether this work unblocks or enables other departments' },
  { key: 'business_priority', label: 'Business Priority', desc: 'Business value tag and risk band of the task' },
  { key: 'strategic_alignment', label: 'Strategic Alignment', desc: 'Linkage to individual, department, or company OKRs' },
];

const CONTRIBUTION_FACTORS = [
  { key: 'execution_pace', label: 'Execution Pace', desc: 'Progress relative to how far through the project timeline we are' },
  { key: 'due_date_discipline', label: 'Due Date Discipline', desc: 'On-time delivery track record vs overdue penalty' },
  { key: 'blocker_avoidance', label: 'Blocker Avoidance', desc: 'Escalation history, disputes, and blocked-state frequency' },
  { key: 'activity_consistency', label: 'Activity Consistency', desc: 'How recently the owner has been active on this work' },
  { key: 'collaboration_effect', label: 'Collaboration Effect', desc: 'Whether completing this unblocks work in other departments' },
];

const WEIGHT_PRESETS = {
  default: {
    label: 'Default',
    work_impact: { dependency_influence: 0.35, delivery_urgency: 0.20, cross_team_leverage: 0.20, business_priority: 0.15, strategic_alignment: 0.10 },
    contribution: { execution_pace: 0.30, due_date_discipline: 0.25, blocker_avoidance: 0.20, activity_consistency: 0.15, collaboration_effect: 0.10 },
  },
  balanced: {
    label: 'Balanced',
    work_impact: { dependency_influence: 0.20, delivery_urgency: 0.20, cross_team_leverage: 0.20, business_priority: 0.20, strategic_alignment: 0.20 },
    contribution: { execution_pace: 0.20, due_date_discipline: 0.20, blocker_avoidance: 0.20, activity_consistency: 0.20, collaboration_effect: 0.20 },
  },
  delivery_first: {
    label: 'Delivery-First',
    work_impact: { dependency_influence: 0.25, delivery_urgency: 0.35, cross_team_leverage: 0.15, business_priority: 0.15, strategic_alignment: 0.10 },
    contribution: { execution_pace: 0.35, due_date_discipline: 0.35, blocker_avoidance: 0.15, activity_consistency: 0.10, collaboration_effect: 0.05 },
  },
  strategic: {
    label: 'Strategic Impact',
    work_impact: { dependency_influence: 0.15, delivery_urgency: 0.15, cross_team_leverage: 0.25, business_priority: 0.20, strategic_alignment: 0.25 },
    contribution: { execution_pace: 0.20, due_date_discipline: 0.15, blocker_avoidance: 0.15, activity_consistency: 0.25, collaboration_effect: 0.25 },
  },
};

function WeightProportionBar({ factors, values }) {
  const COLORS = ['#E11D48', '#7C3AED', '#0891B2', '#D97706', '#16A34A'];
  const total = factors.reduce((s, f) => s + (parseFloat(values[f.key]) || 0), 0);
  return (
    <div className="flex rounded-full overflow-hidden h-2 w-full mt-1 mb-3">
      {factors.map((f, i) => {
        const pct = total > 0 ? ((parseFloat(values[f.key]) || 0) / total) * 100 : 0;
        return (
          <div
            key={f.key}
            title={`${f.label}: ${Math.round(pct)}%`}
            style={{ width: `${pct}%`, background: COLORS[i % COLORS.length], minWidth: pct > 0 ? 2 : 0 }}
          />
        );
      })}
    </div>
  );
}

function WeightGroup({ title, factors, values, onChange, onNormalize }) {
  const sum = factors.reduce((s, f) => s + (parseFloat(values[f.key]) || 0), 0);
  const sumOk = Math.abs(sum - 1) < 0.011;
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <div className="text-xs font-semibold text-dos-text uppercase tracking-wider">{title}</div>
        <div className="flex items-center gap-2">
          {!sumOk && (
            <button type="button" onClick={() => onNormalize(factors, values)} className="text-[10px] text-dos-accent hover:underline">
              Auto-normalize
            </button>
          )}
          <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${sumOk ? 'text-dos-success bg-dos-success/10' : 'text-dos-danger bg-dos-danger/10'}`}>
            {(sum * 100).toFixed(0)}%
          </span>
        </div>
      </div>
      <WeightProportionBar factors={factors} values={values} />
      <div className="space-y-2">
        {factors.map((f) => (
          <div key={f.key} className="group">
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <span className="text-xs text-dos-text">{f.label}</span>
                <div className="text-[10px] text-dos-muted/70 hidden group-hover:block leading-tight mt-0.5">{f.desc}</div>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round((parseFloat(values[f.key]) || 0) * 100)}
                onChange={(e) => onChange(f.key, parseFloat(e.target.value) / 100)}
                className="w-28 accent-dos-accent shrink-0"
              />
              <span className="text-xs font-mono text-dos-text w-8 text-right shrink-0">
                {Math.round((parseFloat(values[f.key]) || 0) * 100)}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function OKRWeightsSection() {
  const [weights, setWeights] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ text: '', type: 'info' });
  const [open, setOpen] = useState(false);
  const [activePreset, setActivePreset] = useState(null);

  useEffect(() => {
    if (!open || weights) return;
    fetchAuthJSON(`${API}/okr/weights`)
      .then((res) => { setWeights(res.data); })
      .catch(() => {});
  }, [open, weights]);

  function updateFactor(group, key, value) {
    setWeights((prev) => ({ ...prev, [group]: { ...prev[group], [key]: value } }));
    setMsg({ text: '', type: 'info' });
    setActivePreset(null);
  }

  function applyPreset(presetKey) {
    const preset = WEIGHT_PRESETS[presetKey];
    if (!preset) return;
    setWeights({ work_impact: { ...preset.work_impact }, contribution: { ...preset.contribution } });
    setActivePreset(presetKey);
    setMsg({ text: '', type: 'info' });
  }

  function handleNormalize(factors, values) {
    const groupKey = factors === WORK_IMPACT_FACTORS ? 'work_impact' : 'contribution';
    const sum = factors.reduce((s, f) => s + (parseFloat(values[f.key]) || 0), 0);
    if (sum === 0) return;
    const normalized = {};
    factors.forEach((f) => { normalized[f.key] = parseFloat(((parseFloat(values[f.key]) || 0) / sum).toFixed(3)); });
    const normSum = Object.values(normalized).reduce((s, v) => s + v, 0);
    normalized[factors[0].key] = parseFloat((normalized[factors[0].key] + (1 - normSum)).toFixed(3));
    setWeights((prev) => ({ ...prev, [groupKey]: normalized }));
    setActivePreset(null);
  }

  async function save() {
    setSaving(true);
    setMsg({ text: '', type: 'info' });
    try {
      await fetchAuthJSON(`${API}/okr/weights`, { method: 'PUT', body: JSON.stringify(weights) });
      localStorage.setItem('dos_okr_stale', '1');
      setMsg({ text: 'Weights saved — scores marked stale; recalculate on OKR Impact.', type: 'success' });
    } catch (e) {
      setMsg({ text: e.message || 'Save failed', type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  const wiSum = weights ? WORK_IMPACT_FACTORS.reduce((s, f) => s + (parseFloat(weights.work_impact?.[f.key]) || 0), 0) : 0;
  const ctSum = weights ? CONTRIBUTION_FACTORS.reduce((s, f) => s + (parseFloat(weights.contribution?.[f.key]) || 0), 0) : 0;
  const canSave = weights && Math.abs(wiSum - 1) < 0.011 && Math.abs(ctSum - 1) < 0.011;

  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
        <Target size={14} className="text-dos-accent" />
        <h3 className="text-sm font-semibold">OKR Impact Weights</h3>
        <span className="ml-auto text-[10px] text-dos-muted bg-dos-surface2 border border-dos-border px-2 py-0.5 rounded-md">CEO / Founder only</span>
      </div>
      <p className="text-xs text-dos-muted mb-4 leading-relaxed">
        Set how much each factor contributes to Work Impact and Contribution scores. Both groups must sum to 100%.
      </p>
      <button type="button" onClick={() => setOpen((v) => !v)} className="text-xs text-dos-accent hover:underline mb-3">
        {open ? '▲ Collapse' : '▼ Configure weights'}
      </button>
      {open && weights && (
        <div className="space-y-5 pt-2">
          <div>
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2 font-medium">Quick presets</div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(WEIGHT_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyPreset(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                    activePreset === key
                      ? 'border-dos-accent text-dos-accent bg-dos-accent/10'
                      : 'border-dos-border text-dos-muted hover:border-dos-accent/40 hover:text-dos-text'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <WeightGroup
              title="Work Impact Score"
              factors={WORK_IMPACT_FACTORS}
              values={weights.work_impact}
              onChange={(k, v) => updateFactor('work_impact', k, v)}
              onNormalize={(f, v) => handleNormalize(f, v)}
            />
            <WeightGroup
              title="Contribution Score"
              factors={CONTRIBUTION_FACTORS}
              values={weights.contribution}
              onChange={(k, v) => updateFactor('contribution', k, v)}
              onNormalize={(f, v) => handleNormalize(f, v)}
            />
          </div>
          {msg.text && (
            <p className={`text-xs leading-relaxed ${msg.type === 'success' ? 'text-dos-success' : msg.type === 'error' ? 'text-dos-danger' : 'text-dos-muted'}`}>
              {msg.text}
            </p>
          )}
          <div className="flex items-center gap-3 pt-1">
            <button className="btn-primary" onClick={save} disabled={saving || !canSave} title={!canSave ? 'Both groups must sum to 100%' : ''}>
              {saving ? 'Saving…' : 'Save Weights'}
            </button>
            {!canSave && <span className="text-[10px] text-dos-danger">Both groups must sum to 100%</span>}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Feedback ──────────────────────────────────────────────────────────────────

function FeedbackSection() {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [thanked, setThanked] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    setErr('');
    try {
      await fetchAuthJSON(`${API}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ message: text.trim() }),
      });
      setText('');
      setThanked(true);
      setTimeout(() => setThanked(false), 4000);
    } catch (e) {
      setErr(e.message || 'Could not send feedback. Please try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
        <MessageSquare size={14} className="text-dos-accent" />
        <h3 className="text-sm font-semibold">Feedback</h3>
      </div>

      <p className="text-xs text-dos-muted mb-4 leading-relaxed">
        Found a bug? Have a suggestion? Write anything — your name, role, and department are captured automatically.
        You can send as many as you like.
      </p>

      <form onSubmit={submit} className="space-y-3">
        <textarea
          value={text}
          onChange={(e) => { setText(e.target.value); setErr(''); }}
          placeholder="Share your feedback or report an issue…"
          rows={5}
          className="input-field w-full text-sm resize-y"
          disabled={sending}
        />

        {err && <p className="text-xs text-dos-danger">{err}</p>}

        {thanked && (
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-dos-success/10 border border-dos-success/30 text-dos-success text-sm font-medium">
            Thank you for your feedback! 😊
          </div>
        )}

        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="btn-primary text-xs px-5 disabled:opacity-40"
        >
          {sending ? 'Sending…' : 'Send Feedback'}
        </button>
      </form>
    </div>
  );
}

// ── Sub-settings nav ──────────────────────────────────────────────────────────

const SETTINGS_TABS = [
  { id: 'ui', label: 'Preferences', shortLabel: 'Prefs', icon: SettingsIcon, adminOnly: false },
  { id: 'organization', label: 'Organization', shortLabel: 'Org', icon: Building2, adminOnly: true },
  { id: 'integrations', label: 'Integrations', shortLabel: 'Apps', icon: Puzzle, adminOnly: true },
  { id: 'okr', label: 'OKR weights', shortLabel: 'OKR', icon: Target, adminOnly: true },
  { id: 'feedback', label: 'Feedback', shortLabel: 'Feedback', icon: MessageSquare, adminOnly: false },
];

function SettingsSubNav({ activeTab, visibleTabs, onSelect }) {
  return (
    <>
      {/* Mobile: horizontal chips */}
      <div className="flex lg:hidden gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 scrollbar-thin">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const on = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className={`flex items-center gap-1.5 shrink-0 px-3 py-2 rounded-lg text-xs font-medium border transition-all ${
                on
                  ? 'bg-dos-accent/15 border-dos-accent/40 text-dos-accent'
                  : 'bg-dos-surface2/80 border-dos-border text-dos-muted hover:text-dos-text'
              }`}
            >
              <Icon size={14} />
              {t.shortLabel}
            </button>
          );
        })}
      </div>
      {/* Desktop: vertical nav */}
      <nav className="hidden lg:flex flex-col gap-0.5 w-52 shrink-0 sticky top-4 self-start rounded-xl border border-dos-border bg-dos-surface2/40 p-1.5">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const on = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelect(t.id)}
              className={`flex items-center gap-2.5 w-full text-left px-3 py-2.5 rounded-lg text-xs font-medium transition-all ${
                on
                  ? 'bg-dos-accent text-white shadow-sm'
                  : 'text-dos-muted hover:text-dos-text hover:bg-dos-surface2'
              }`}
            >
              <Icon size={15} className={on ? 'text-white' : 'text-dos-accent'} />
              {t.label}
            </button>
          );
        })}
      </nav>
    </>
  );
}

function GoogleIntegrationCard() {
  const { data: bootstrap } = useWorkspaceData();
  const qc = useQueryClient();
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState(null);

  const googleStatus = bootstrap?.google_integration || { connected: false, email: null };

  function handleConnect() {
    setConnecting(true);
    setError(null);
    fetchAuthJSON(`${API}/integrations/google/connect`, { method: 'POST' })
      .then(({ auth_url }) => {
        if (!auth_url) throw new Error('No auth URL returned');
        const popup = window.open(auth_url, 'google_oauth', 'width=520,height=620,left=200,top=100');
        if (!popup) throw new Error('Popup blocked — please allow popups for this site');

        function onMessage(ev) {
          if (!ev.data || ev.data.type !== 'google_oauth') return;
          window.removeEventListener('message', onMessage);
          setConnecting(false);
          if (ev.data.success) {
            qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
          } else {
            setError(`Connection failed: ${ev.data.error || 'unknown error'}`);
          }
        }
        window.addEventListener('message', onMessage);
        // Safety fallback: if popup closes without postMessage
        const timer = setInterval(() => {
          if (popup.closed) {
            clearInterval(timer);
            window.removeEventListener('message', onMessage);
            setConnecting(false);
          }
        }, 800);
      })
      .catch((err) => {
        setConnecting(false);
        setError(err.message || 'Failed to initiate connection');
      });
  }

  async function handleDisconnect() {
    setDisconnecting(true);
    setError(null);
    try {
      await fetchAuthJSON(`${API}/integrations/google/disconnect`, { method: 'DELETE' });
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    } catch (err) {
      setError(err.message || 'Disconnect failed');
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div className={`border rounded-xl p-4 space-y-3 ${googleStatus.connected ? 'border-green-500/30 bg-green-500/5' : 'border-dos-border/60'}`}>
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          {/* Google "G" logo */}
          <div className="w-8 h-8 rounded-lg bg-white border border-dos-border flex items-center justify-center shrink-0 shadow-sm">
            <svg viewBox="0 0 24 24" width="16" height="16">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
          </div>
          <div>
            <div className="text-xs font-semibold text-dos-text">Google Workspace</div>
            <div className="text-[10px] text-dos-muted">Gmail · Calendar · Drive</div>
          </div>
        </div>
        {googleStatus.connected && (
          <span className="text-[9px] font-bold uppercase tracking-wider text-green-600 bg-green-500/10 border border-green-500/20 px-1.5 py-0.5 rounded-full">
            Connected
          </span>
        )}
      </div>

      <p className="text-[11px] text-dos-muted leading-relaxed">
        Connect your Google account to enable Meetings AI. PMSalad reads Gemini meeting notes
        from Gmail, fetches transcripts from Drive, and enriches them with Calendar attendee data.
      </p>

      <div className="space-y-1.5 text-[10px] text-dos-muted">
        {[
          'Reads Gemini-generated meeting notes from Gmail',
          'Fetches meeting transcripts and action items from Drive',
          'Enriches attendee data from Google Calendar',
          'Never modifies your Gmail, Drive, or Calendar',
          'Read-only — your data stays in Google',
        ].map((f, i) => (
          <div key={i} className="flex items-start gap-1.5">
            <CheckCircle size={10} className={`mt-0.5 shrink-0 ${googleStatus.connected ? 'text-green-500' : 'text-dos-muted'}`} />
            {f}
          </div>
        ))}
      </div>

      {googleStatus.connected && googleStatus.email && (
        <div className="flex items-center gap-1.5 text-[10px] text-dos-muted bg-dos-surface2 rounded-lg px-2.5 py-1.5">
          <CheckCircle size={10} className="text-green-500 shrink-0" />
          <span>Connected as <span className="text-dos-text font-medium">{googleStatus.email}</span></span>
        </div>
      )}

      {error && (
        <p className="text-[10px] text-red-500">{error}</p>
      )}

      {googleStatus.connected ? (
        <button
          type="button"
          onClick={handleDisconnect}
          disabled={disconnecting}
          className="w-full text-xs bg-dos-surface2 border border-dos-border/60 text-dos-muted hover:text-dos-text hover:border-dos-border rounded-lg py-2 font-medium transition-colors disabled:opacity-50"
        >
          {disconnecting ? 'Disconnecting…' : 'Disconnect Google Account'}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleConnect}
          disabled={connecting}
          className="w-full text-xs bg-dos-accent text-white rounded-lg py-2 font-medium hover:bg-dos-accent/90 transition-colors disabled:opacity-50"
        >
          {connecting ? 'Opening Google…' : 'Connect Google Account'}
        </button>
      )}
    </div>
  );
}

function IntegrationsSection() {
  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
        <Puzzle size={14} className="text-dos-accent" />
        <h3 className="text-sm font-semibold">Integrations</h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <GoogleIntegrationCard />

        <div className="border border-dos-border/60 rounded-xl p-4 space-y-3 opacity-70">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#4A154B]/10 border border-[#4A154B]/20 flex items-center justify-center shrink-0">
                <span className="text-[14px] leading-none">#</span>
              </div>
              <div>
                <div className="text-xs font-semibold text-dos-text">Slack</div>
                <div className="text-[10px] text-dos-muted">Workspace integration</div>
              </div>
            </div>
            <span className="text-[9px] font-bold uppercase tracking-wider text-dos-muted bg-dos-surface2 border border-dos-border px-1.5 py-0.5 rounded-full">
              Coming soon
            </span>
          </div>
          <p className="text-[11px] text-dos-muted leading-relaxed">
            Connect your Slack workspace to surface progress signals and infer sub-tasks from project-linked channels.
          </p>
          <button
            type="button"
            disabled
            className="w-full text-xs bg-dos-surface2 border border-dos-border text-dos-muted rounded-lg py-2 cursor-not-allowed font-medium"
          >
            Coming Soon
          </button>
        </div>
      </div>
    </div>
  );
}

function ClockPreferencesSection({ prefs, setPrefs, health }) {
  return (
    <Section icon={Clock} title="Clock">
      <ToggleRow
        label="Show clock"
        on={prefs.showClock}
        onToggle={() => setPrefs({ showClock: !prefs.showClock })}
      />
      <ToggleRow
        label="Show seconds"
        on={prefs.showSeconds}
        onToggle={() => setPrefs({ showSeconds: !prefs.showSeconds })}
      />
      <div className="flex items-center justify-between py-2 border-b border-dos-border/50">
        <span className="text-xs text-dos-muted">Clock format</span>
        <div className="flex rounded-lg border border-dos-border overflow-hidden p-0.5 bg-dos-surface2/80">
          <button
            type="button"
            onClick={() => setPrefs({ clockFormat: '12' })}
            className={`px-2.5 py-1 text-[10px] font-semibold rounded-md transition-colors ${
              prefs.clockFormat === '12' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'
            }`}
          >
            12h
          </button>
          <button
            type="button"
            onClick={() => setPrefs({ clockFormat: '24' })}
            className={`px-2.5 py-1 text-[10px] font-semibold rounded-md transition-colors ${
              prefs.clockFormat === '24' ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'
            }`}
          >
            24h
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-1.5 py-2 border-b border-dos-border/50 last:border-0">
        <span className="text-xs text-dos-muted">Timezone</span>
        <select
          value={prefs.timezone}
          onChange={(e) => setPrefs({ timezone: e.target.value })}
          className="w-full text-xs bg-dos-surface border border-dos-border rounded-lg px-2.5 py-2 text-dos-text outline-none focus:ring-1 focus:ring-dos-accent/40"
        >
          {TIMEZONE_OPTIONS.map((z) => (
            <option key={z.value || 'local'} value={z.value}>
              {z.label}
            </option>
          ))}
        </select>
      </div>
      <div className="pt-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-dos-muted mb-2">Preview</div>
        <ClockPreview prefs={prefs} health={health} />
      </div>
    </Section>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function Settings() {
  const { data: health } = useHealthCheck();
  const { data } = useWorkspaceData();
  const {
    currentUserId,
    slackConnected,
    setSlackConnected,
  } = useApp();
  const { prefs, setPrefs } = useClockPreferences();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentMember = data?.team_members?.find((m) => m.id === currentUserId);
  const isSuperAdmin = currentMember?.role_type === 'ceo';

  const visibleTabs = useMemo(
    () => SETTINGS_TABS.filter((t) => !t.adminOnly || isSuperAdmin),
    [isSuperAdmin]
  );

  const tabParam = searchParams.get('tab') || 'ui';
  const activeTab = visibleTabs.some((t) => t.id === tabParam) ? tabParam : 'ui';

  const setTab = useCallback(
    (id) => {
      setSearchParams({ tab: id }, { replace: true });
    },
    [setSearchParams]
  );

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === tabParam)) {
      setSearchParams({ tab: 'ui' }, { replace: true });
    }
  }, [tabParam, visibleTabs, setSearchParams]);

  return (
    <div className="min-h-screen bg-dos-bg w-full max-w-none min-w-0">
      <PageHeader
        title="Settings"
        subtitle={isSuperAdmin ? 'Preferences, organization, integrations, and OKR weights' : 'Display preferences and clock'}
      />

      <div className="p-6 lg:p-8 w-full max-w-6xl min-w-0">
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-10 lg:items-start">
          <SettingsSubNav activeTab={activeTab} visibleTabs={visibleTabs} onSelect={setTab} />

          <div className="flex-1 min-w-0 space-y-6">
            {activeTab === 'ui' && (
              <div className="space-y-6">
                <DisplayPreferencesSection
                  currentMember={currentMember}
                  currentUserId={currentUserId}
                />
                <ChangePasswordSection />
                <ClockPreferencesSection prefs={prefs} setPrefs={setPrefs} health={health} />
              </div>
            )}

            {isSuperAdmin && activeTab === 'organization' && <SettingsOrganization />}

            {isSuperAdmin && activeTab === 'integrations' && (
              <IntegrationsSection />
            )}

            {isSuperAdmin && activeTab === 'okr' && <OKRWeightsSection />}

            {activeTab === 'feedback' && <FeedbackSection />}
          </div>
        </div>
      </div>
    </div>
  );
}
