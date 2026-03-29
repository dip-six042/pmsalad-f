import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Globe,
  Puzzle,
  CheckCircle,
  Wifi,
  WifiOff,
  Target,
  Building2,
  Clock,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useHealthCheck, useDummyData } from '../data/useDummyData';
import { useApp } from '../context/AppContext';
import { useClockPreferences } from '../context/ClockPreferencesContext';
import { PageHeader } from '../components/SharedComponents';
import SettingsOrganization from '../components/settings/SettingsOrganization';
import { ClockPreview } from '../components/ClockWidget';
import { fetchAuthJSON, API } from '../lib/apiClient';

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

// ── OKR Weight Configuration (SUPER_ADMIN only) ───────────────────────────────

const WORK_IMPACT_FACTORS = [
  { key: 'dependency_influence', label: 'Dependency Influence' },
  { key: 'delivery_urgency',     label: 'Delivery Urgency' },
  { key: 'cross_team_leverage',  label: 'Cross-Team Leverage' },
  { key: 'business_priority',    label: 'Business Priority' },
  { key: 'strategic_alignment',  label: 'Strategic Alignment' },
];

const CONTRIBUTION_FACTORS = [
  { key: 'execution_pace',       label: 'Execution Pace' },
  { key: 'due_date_discipline',  label: 'Due Date Discipline' },
  { key: 'blocker_avoidance',    label: 'Blocker Avoidance' },
  { key: 'activity_consistency', label: 'Activity Consistency' },
  { key: 'collaboration_effect', label: 'Collaboration Effect' },
];

function WeightGroup({ title, factors, values, onChange }) {
  const sum = factors.reduce((s, f) => s + (parseFloat(values[f.key]) || 0), 0);
  const sumOk = Math.abs(sum - 1) < 0.011;
  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs font-semibold text-dos-text uppercase tracking-wider">{title}</div>
        <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${sumOk ? 'text-dos-success bg-dos-success/10' : 'text-dos-danger bg-dos-danger/10'}`}>
          Sum: {(sum * 100).toFixed(0)}%
        </span>
      </div>
      <div className="space-y-2">
        {factors.map((f) => (
          <div key={f.key} className="flex items-center gap-3">
            <span className="text-xs text-dos-muted w-40 shrink-0">{f.label}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round((parseFloat(values[f.key]) || 0) * 100)}
              onChange={(e) => onChange(f.key, parseFloat(e.target.value) / 100)}
              className="flex-1 accent-dos-accent"
            />
            <span className="text-xs font-mono text-dos-text w-9 text-right">
              {Math.round((parseFloat(values[f.key]) || 0) * 100)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OKRWeightsSection() {
  const [weights, setWeights] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open || weights) return;
    fetchAuthJSON(`${API}/okr/weights`)
      .then((res) => setWeights(res.data))
      .catch(() => {});
  }, [open, weights]);

  function updateFactor(group, key, value) {
    setWeights((prev) => ({ ...prev, [group]: { ...prev[group], [key]: value } }));
    setMsg('');
  }

  async function save() {
    setSaving(true);
    setMsg('');
    try {
      await fetchAuthJSON(`${API}/okr/weights`, { method: 'PUT', body: JSON.stringify(weights) });
      setMsg('Weights saved. Recalculate OKR Impact scores to apply changes.');
    } catch (e) {
      setMsg(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
        <Target size={14} className="text-dos-accent" />
        <h3 className="text-sm font-semibold">OKR Impact Weights</h3>
        <span className="ml-auto text-[10px] text-dos-muted bg-dos-surface2 border border-dos-border px-2 py-0.5 rounded-md">CEO / Founder only</span>
      </div>
      <p className="text-xs text-dos-muted mb-4 leading-relaxed">
        Configure the relative importance of each factor in the OKR Impact scoring model. Changes apply the next time scores are recalculated.
      </p>

      <button
        onClick={() => setOpen((v) => !v)}
        className="text-xs text-dos-accent hover:underline mb-3"
      >
        {open ? '▲ Collapse weights' : '▼ Adjust weights'}
      </button>

      {open && weights && (
        <div className="space-y-6 pt-2">
          <WeightGroup
            title="Work Impact Score"
            factors={WORK_IMPACT_FACTORS}
            values={weights.work_impact}
            onChange={(k, v) => updateFactor('work_impact', k, v)}
          />
          <WeightGroup
            title="Contribution Score"
            factors={CONTRIBUTION_FACTORS}
            values={weights.contribution}
            onChange={(k, v) => updateFactor('contribution', k, v)}
          />
          {msg && <p className="text-xs text-dos-muted">{msg}</p>}
          <button className="btn-primary" onClick={save} disabled={saving}>
            {saving ? 'Saving…' : 'Save Weights'}
          </button>
        </div>
      )}
    </div>
  );
}

// ── Sub-settings nav ──────────────────────────────────────────────────────────

const SETTINGS_TABS = [
  { id: 'ui', label: 'Clock', shortLabel: 'Clock', icon: Clock, adminOnly: false },
  { id: 'organization', label: 'Organization', shortLabel: 'Org', icon: Building2, adminOnly: true },
  { id: 'integrations', label: 'Integrations', shortLabel: 'Apps', icon: Puzzle, adminOnly: true },
  { id: 'okr', label: 'OKR weights', shortLabel: 'OKR', icon: Target, adminOnly: true },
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

function IntegrationsSection({ slackConnected, setSlackConnected }) {
  return (
    <div className="card">
      <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
        <Puzzle size={14} className="text-dos-accent" />
        <h3 className="text-sm font-semibold">Integrations</h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className={`border rounded-xl p-4 space-y-3 transition-all ${slackConnected ? 'border-dos-success/40 hover:border-dos-success/60' : 'border-dos-border hover:border-dos-muted/60'}`}>
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#4A154B]/20 border border-[#4A154B]/30 flex items-center justify-center shrink-0">
                <span className="text-[14px] leading-none">#</span>
              </div>
              <div>
                <div className="text-xs font-semibold text-dos-text">Slack</div>
                <div className="text-[10px] text-dos-muted">Workspace integration</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {slackConnected && (
                <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-dos-success bg-dos-success/10 border border-dos-success/20 px-1.5 py-0.5 rounded-full">
                  <Wifi size={8} /> Connected
                </span>
              )}
              <span className="text-[9px] font-bold uppercase tracking-wider text-dos-accent bg-dos-accent/10 border border-dos-accent/20 px-1.5 py-0.5 rounded-full">Beta</span>
            </div>
          </div>
          <p className="text-[11px] text-dos-muted leading-relaxed">
            Connect your Slack workspace. DependencyOS will read project-linked channels and infer sub-tasks, surfacing progress signals inside the expanded view of nodes under the wiki brief.
          </p>
          <div className="space-y-1.5 text-[10px] text-dos-muted">
            {[
              'Reads only channels and DMs you explicitly authorize',
              'Infers sub-tasks and open questions from project conversations',
              'Surfaces progress signals inside expanded node views',
              'Never stores raw message content — only structured, inferred signals',
              'Requires your approval before updating any node status',
              'All inferred items are labelled "From Slack" with a confidence score',
            ].map((f, i) => (
              <div key={i} className="flex items-start gap-1.5">
                <CheckCircle size={10} className="text-dos-success mt-0.5 shrink-0" />
                {f}
              </div>
            ))}
          </div>
          {slackConnected ? (
            <div className="flex gap-2">
              <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-dos-success/10 border border-dos-success/20 text-dos-success text-xs font-medium">
                <Wifi size={12} /> Workspace connected
              </div>
              <button
                type="button"
                onClick={() => setSlackConnected(false)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted text-xs font-medium hover:border-dos-danger/40 hover:text-dos-danger transition-all"
              >
                <WifiOff size={12} /> Disconnect
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSlackConnected(true)}
              className="w-full text-xs bg-dos-surface2 border border-dos-border text-dos-text rounded-lg py-2 hover:border-dos-accent/40 hover:text-dos-accent transition-all font-medium"
            >
              Connect Slack Workspace
            </button>
          )}
        </div>

        <div className="border border-dos-border/50 rounded-xl p-4 space-y-3 opacity-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-dos-surface2 border border-dos-border flex items-center justify-center shrink-0">
              <Globe size={14} className="text-dos-muted" />
            </div>
            <div>
              <div className="text-xs font-semibold text-dos-muted">GitHub</div>
              <div className="text-[10px] text-dos-muted">PR & issue sync</div>
            </div>
          </div>
          <p className="text-[11px] text-dos-muted">Link PRs and issues to dependency nodes. Coming soon.</p>
          <div className="text-[10px] text-dos-muted text-center">Coming soon</div>
        </div>
      </div>
    </div>
  );
}

function UIPreferencesSection({ prefs, setPrefs, health }) {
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
  const { data } = useDummyData();
  const { currentUserId, slackConnected, setSlackConnected } = useApp();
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
        subtitle={isSuperAdmin ? 'Choose a section below — organization, integrations, and clock' : 'Clock and timezone'}
      />

      <div className="p-6 lg:p-8 w-full max-w-6xl min-w-0">
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-10 lg:items-start">
          <SettingsSubNav activeTab={activeTab} visibleTabs={visibleTabs} onSelect={setTab} />

          <div className="flex-1 min-w-0 space-y-6">
            {activeTab === 'ui' && <UIPreferencesSection prefs={prefs} setPrefs={setPrefs} health={health} />}

            {isSuperAdmin && activeTab === 'organization' && <SettingsOrganization />}

            {isSuperAdmin && activeTab === 'integrations' && (
              <IntegrationsSection slackConnected={slackConnected} setSlackConnected={setSlackConnected} />
            )}

            {isSuperAdmin && activeTab === 'okr' && <OKRWeightsSection />}
          </div>
        </div>
      </div>
    </div>
  );
}
