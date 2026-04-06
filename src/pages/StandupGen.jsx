import React, { useState } from 'react';
import { useWorkspaceData, apiPost } from '../data/useWorkspaceData';
import { usePageState } from '../data/usePageState';
import { PageHeader, AILabel, NodeChip } from '../components/SharedComponents';
import LoadingPhases from '../components/LoadingPhases';

export default function StandupGen() {
  const { data } = useWorkspaceData();
  const [selectedUser, setSelectedUser] = usePageState('standup_user', '');
  const [managerMode, setManagerMode] = usePageState('standup_manager_mode', false);
  const [loading, setLoading] = useState(false);
  const [standup, setStandup] = usePageState('standup_result', null);
  const [teamStandup, setTeamStandup] = usePageState('standup_team_result', null);
  const [personalNote, setPersonalNote] = usePageState('standup_note', '');
  const [copied, setCopied] = useState(false);
  const [slackSent, setSlackSent] = useState(false);
  const [error, setError] = useState(null);

  const members = data?.team_members || [];

  async function handleGenerate() {
    if (!selectedUser) return;
    setLoading(true);
    setStandup(null);
    setTeamStandup(null);
    setError(null);

    try {
      if (managerMode) {
        const result = await apiPost('/standup/team', { manager_id: selectedUser });
        setTeamStandup(result);
      } else {
        const result = await apiPost('/standup/generate', { user_id: selectedUser });
        setStandup(result);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleCopy() {
    const text = formatStandupText(standup?.standup);
    navigator.clipboard.writeText(text + (personalNote ? `\n\nNote: ${personalNote}` : ''));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleSlack() {
    setSlackSent(true);
    setTimeout(() => setSlackSent(false), 3000);
  }

  function formatStandupText(s) {
    if (!s) return '';
    let text = `Standup — ${standup?.user?.name}\n\n`;
    if (s.completed?.length) text += `✅ Completed\n${s.completed.map((i) => `  • ${i.text}`).join('\n')}\n\n`;
    if (s.in_progress?.length) text += `🔄 In Progress\n${s.in_progress.map((i) => `  • ${i.text}${i.due_info ? ` (${i.due_info})` : ''}`).join('\n')}\n\n`;
    if (s.blocked_by?.length) text += `🔴 Blocked By\n${s.blocked_by.map((i) => `  • ${i.text} — blocked by ${i.blocked_by_person}`).join('\n')}\n\n`;
    if (s.next_steps?.length) text += `⏭ Next Steps\n${s.next_steps.map((i) => `  • ${i.text}`).join('\n')}`;
    return text;
  }

  const selectedMember = members.find((m) => m.id === selectedUser);

  return (
    <div className="min-h-screen bg-dos-bg text-dos-text w-full min-w-0">
      <PageHeader
        title="AI Standup Generator"
        subtitle="Personalised daily standups from live project data"
      >
        <AILabel />
      </PageHeader>

      <div className="p-6 lg:p-8 w-full max-w-none min-w-0">
        {/* Controls */}
        <div className="card mb-6">
          <div className="flex items-end gap-4">
            <div className="flex-1">
              <label className="block text-xs text-dos-muted mb-2 font-medium">Team Member</label>
              <select
                className="input-field"
                value={selectedUser}
                onChange={(e) => { setSelectedUser(e.target.value); setStandup(null); setTeamStandup(null); }}
              >
                <option value="">Select a person…</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} — {m.job_title}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3 pb-0.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <div className={`relative w-10 h-5 rounded-full transition-colors ${managerMode ? 'bg-dos-accent' : 'bg-dos-surface2 border border-dos-border'}`}
                  onClick={() => setManagerMode(!managerMode)}>
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${managerMode ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </div>
                <span className="text-sm text-dos-muted">Manager mode</span>
              </label>
            </div>

            <button
              className="btn-primary"
              disabled={!selectedUser || loading}
              onClick={handleGenerate}
            >
              {loading ? 'Generating…' : 'Generate Standup'}
            </button>
          </div>

          {managerMode && selectedMember && (
            <p className="text-xs text-dos-muted mt-3">
              Will generate aggregated team standup for all direct reports of {selectedMember.name}.
            </p>
          )}
        </div>

        {/* Loading */}
        {loading && (
          <LoadingPhases
            phases={['Gathering your tasks', 'Identifying blockers', 'Writing your standup']}
          />
        )}

        {/* Error */}
        {error && (
          <div className="card border-dos-danger/40 bg-dos-danger/5 mb-6">
            <p className="text-sm text-dos-danger">{error}</p>
          </div>
        )}

        {/* Individual standup result */}
        {standup?.standup && (
          <div className="space-y-4">
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-semibold text-sm">{standup.user?.name}</h3>
                  <p className="text-xs text-dos-muted">{standup.user?.job_title} · {standup.user?.department}</p>
                </div>
                <span className="text-xs text-dos-muted font-mono">March 17, 2026</span>
              </div>

              {standup.standup.summary_line && (
                <p className="text-sm text-dos-accent mb-4 px-3 py-2 bg-dos-accent/10 rounded-lg border border-dos-accent/20">
                  {standup.standup.summary_line}
                </p>
              )}

              {/* Completed */}
              {standup.standup.completed?.length > 0 && (
                <Section icon="✅" title="Completed Yesterday" color="dos-success">
                  {standup.standup.completed.map((item, i) => (
                    <StandupItem key={i} text={item.text} nodeId={item.node_id} />
                  ))}
                </Section>
              )}

              {/* In Progress */}
              {standup.standup.in_progress?.length > 0 && (
                <Section icon="🔄" title="In Progress Today" color="dos-blue">
                  {standup.standup.in_progress.map((item, i) => (
                    <StandupItem key={i} text={item.text} sub={item.due_info} nodeId={item.node_id} />
                  ))}
                </Section>
              )}

              {/* Blocked */}
              {standup.standup.blocked_by?.length > 0 && (
                <Section icon="🔴" title="Blocked By" color="dos-danger">
                  {standup.standup.blocked_by.map((item, i) => (
                    <StandupItem
                      key={i}
                      text={item.text}
                      sub={`Blocked by ${item.blocked_by_person}${item.days_blocked ? ` (${item.days_blocked}d)` : ''}`}
                      nodeId={item.node_id}
                      danger
                    />
                  ))}
                </Section>
              )}

              {/* Next Steps */}
              {standup.standup.next_steps?.length > 0 && (
                <Section icon="⏭" title="Next Steps" color="dos-accent">
                  {standup.standup.next_steps.map((item, i) => (
                    <StandupItem key={i} text={item.text} sub={item.priority ? `Priority: ${item.priority}` : null} />
                  ))}
                </Section>
              )}
            </div>

            {/* Personalise & Send */}
            <div className="card">
              <label className="block text-xs text-dos-muted mb-2 font-medium">
                Personalise before sending (optional)
              </label>
              <textarea
                className="input-field h-20 resize-none"
                placeholder="Add a personal note…"
                value={personalNote}
                onChange={(e) => setPersonalNote(e.target.value)}
              />
              <div className="flex items-center gap-3 mt-3">
                <button className="btn-primary" onClick={handleCopy}>
                  {copied ? '✓ Copied!' : 'Copy to clipboard'}
                </button>
                <button className="btn-secondary" onClick={handleSlack}>
                  {slackSent ? '✓ Sent!' : 'Send to Slack (mock)'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Team standup result */}
        {teamStandup?.team_standup?.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-sm font-semibold">Team Standup — {teamStandup.manager}'s Reports</span>
              <span className="badge bg-dos-accent/20 text-dos-accent">{teamStandup.team_standup.length} reports</span>
            </div>
            {teamStandup.team_standup.map((report) => (
              <div key={report.user.id} className="card">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-7 h-7 rounded-full bg-dos-accent/20 flex items-center justify-center text-xs font-bold text-dos-accent">
                    {report.user.name.split(' ').map((n) => n[0]).join('')}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{report.user.name}</p>
                    <p className="text-[11px] text-dos-muted">{report.user.job_title}</p>
                  </div>
                </div>
                {report.standup ? (
                  <div className="space-y-2">
                    {report.standup.summary_line && (
                      <p className="text-xs text-dos-muted italic">{report.standup.summary_line}</p>
                    )}
                    {report.standup.blocked_by?.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-dos-danger" />
                        <span className="text-xs text-dos-danger">
                          {report.standup.blocked_by.length} blocker{report.standup.blocked_by.length > 1 ? 's' : ''}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-dos-muted">Could not generate standup</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ icon, title, color, children }) {
  return (
    <div className="mb-4 last:mb-0">
      <div className="flex items-center gap-1.5 mb-2">
        <span className="text-sm">{icon}</span>
        <span className={`text-xs font-semibold text-${color}`}>{title}</span>
      </div>
      <div className="space-y-1.5 pl-5">{children}</div>
    </div>
  );
}

function StandupItem({ text, sub, nodeId, danger }) {
  return (
    <div className={`flex items-start gap-2 text-sm py-1.5 px-3 rounded-lg ${danger ? 'bg-dos-danger/5' : 'bg-dos-surface2/50'}`}>
      <span className="text-dos-muted mt-0.5">•</span>
      <div>
        <span className="text-dos-text">{text}</span>
        {sub && <span className="block text-[11px] text-dos-muted mt-0.5">{sub}</span>}
        {nodeId && (
          <span className="inline-block mt-1 text-[10px] font-mono text-dos-muted/60">{nodeId}</span>
        )}
      </div>
    </div>
  );
}
