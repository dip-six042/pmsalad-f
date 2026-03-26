import React from 'react';
import { Settings as SettingsIcon, Cpu, Bell, Shield, Globe, Puzzle, CheckCircle, Wifi, WifiOff } from 'lucide-react';
import { useHealthCheck } from '../data/useDummyData';
import { useApp } from '../context/AppContext';
import { useClockPreferences } from '../context/ClockPreferencesContext';
import { PageHeader } from '../components/SharedComponents';
import SettingsOrganization from '../components/settings/SettingsOrganization';
import { ClockPreview } from '../components/ClockWidget';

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

export default function Settings() {
  const { data: health } = useHealthCheck();
  const { currentUserId, sidebarCollapsed, setSidebarCollapsed, slackConnected, setSlackConnected } = useApp();
  const { prefs, setPrefs } = useClockPreferences();

  return (
    <div className="min-h-screen bg-dos-bg w-full max-w-none min-w-0">
      <PageHeader
        title="Settings"
        subtitle="Organization, team, invites, and workspace preferences"
      />

      <div className="p-6 lg:p-8 w-full max-w-5xl min-w-0 space-y-8">
        <SettingsOrganization />

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          <Section icon={Cpu} title="AI Provider Status">
            <SettingRow
              label="API Key configured"
              badge={health?.api_key_set ? 'Yes' : 'No'}
              badgeColor={health?.api_key_set ? 'text-dos-success' : 'text-dos-danger'}
            />
            <SettingRow label="Provider order" value="OpenAI → Gemini → Anthropic" />
            <SettingRow label="Fallback strategy" badge="Auto on 429/quota" badgeColor="text-dos-accent" />
          </Section>

          <Section icon={Globe} title="Application">
            <SettingRow label="Frontend" value="React 18 / Vite / Tailwind" />
            <SettingRow label="Backend" value="Node.js / Express" />
            <SettingRow label="Data" value="MongoDB" />
          </Section>

          <Section icon={SettingsIcon} title="UI Preferences">
            <div className="flex items-center justify-between py-2 border-b border-dos-border/50">
              <span className="text-xs text-dos-muted">Collapsed sidebar</span>
              <button
                type="button"
                onClick={() => setSidebarCollapsed((v) => !v)}
                className={`w-10 h-5 rounded-full transition-all relative ${sidebarCollapsed ? 'bg-dos-accent' : 'bg-dos-surface2 border border-dos-border'}`}
              >
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${sidebarCollapsed ? 'left-5' : 'left-0.5'}`} />
              </button>
            </div>

            <div className="pt-1 pb-2 text-[10px] font-semibold uppercase tracking-wider text-dos-muted">Clock</div>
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

            <SettingRow label="Theme" value="Light" />
            <SettingRow label="Current user id (demo)" value={currentUserId} />
          </Section>

          <Section icon={Shield} title="Security & Auth">
            <SettingRow label="Authentication" badge="JWT" badgeColor="text-dos-success" />
            <SettingRow label="Org admin" badge="Owner / Admin" badgeColor="text-dos-accent" />
            <SettingRow label="Audit log" badge="Available" badgeColor="text-dos-success" />
          </Section>

          <Section icon={Bell} title="Notifications">
            <SettingRow label="Delivery" badge="In-app" badgeColor="text-dos-warning" />
            <SettingRow label="Email invites" badge="Resend (if configured)" badgeColor="text-dos-accent" />
          </Section>
        </div>

        {/* Integrations — full width */}
        <div className="card">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-dos-border">
            <Puzzle size={14} className="text-dos-accent" />
            <h3 className="text-sm font-semibold">Integrations</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Slack card */}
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
                    onClick={() => setSlackConnected(false)}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted text-xs font-medium hover:border-dos-danger/40 hover:text-dos-danger transition-all"
                  >
                    <WifiOff size={12} /> Disconnect
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setSlackConnected(true)}
                  className="w-full text-xs bg-dos-surface2 border border-dos-border text-dos-text rounded-lg py-2 hover:border-dos-accent/40 hover:text-dos-accent transition-all font-medium"
                >
                  Connect Slack Workspace
                </button>
              )}
            </div>

            {/* GitHub placeholder */}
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

      </div>
    </div>
  );
}
