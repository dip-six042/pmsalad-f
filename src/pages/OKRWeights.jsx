import React, { useState, useEffect } from 'react';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { usePageState } from '../data/usePageState';
import { PageHeader, AILabel, AIResponseRenderer } from '../components/SharedComponents';
import LoadingPhases from '../components/LoadingPhases';
import AssistantFab from '../components/AssistantFab';
import LogoActionOverlay from '../components/LogoActionOverlay';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { canConfigureOrgWeights } from '../lib/workspaceRole';
import { useApp } from '../context/AppContext';
import { useWorkspaceData } from '../data/useWorkspaceData';

// ─────────────────────────────────────────────────────────────────────────────
// SHARED PRIMITIVES
// ─────────────────────────────────────────────────────────────────────────────

function ScoreRing({ score, size = 'md', label }) {
  const sizes = { sm: 48, md: 64, lg: 88 };
  const px = sizes[size] || 64;
  const r = px * 0.38;
  const circumference = 2 * Math.PI * r;
  const n = Number(score);
  const safeScore = Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
  const filled = circumference * (safeScore / 100);
  const gap = circumference - filled;

  let stroke = '#22c55e';
  if (safeScore < 40) stroke = '#ef4444';
  else if (safeScore < 65) stroke = '#f59e0b';

  return (
    <div className="flex flex-col items-center gap-1">
      <svg width={px} height={px} viewBox={`0 0 ${px} ${px}`}>
        <circle cx={px / 2} cy={px / 2} r={r} fill="none" stroke="var(--dos-surface2)" strokeWidth={px * 0.10} />
        <circle
          cx={px / 2} cy={px / 2} r={r}
          fill="none"
          stroke={stroke}
          strokeWidth={px * 0.10}
          strokeDasharray={`${filled} ${gap}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${px / 2} ${px / 2})`}
          style={{ transition: 'stroke-dasharray 0.7s ease' }}
        />
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle"
          fontSize={px * 0.22} fontFamily="monospace" fontWeight="600"
          stroke="white" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke"
          fill="var(--dos-text)">
          {safeScore}
        </text>
      </svg>
      {label && <div className="text-[10px] text-dos-muted uppercase tracking-wider text-center">{label}</div>}
    </div>
  );
}

function ScoreBar({ score, className = '' }) {
  let color = 'bg-dos-success';
  if (score < 40) color = 'bg-dos-danger';
  else if (score < 65) color = 'bg-dos-warning';
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="flex-1 h-1.5 rounded-full bg-dos-surface2 overflow-hidden">
        <div
          className={`h-full rounded-full ${color} transition-all duration-700`}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="text-xs font-mono text-dos-text w-7 text-right">{score}</span>
    </div>
  );
}

function ScorePill({ score, variant = 'impact' }) {
  const isImpact = variant === 'impact';
  let bg = isImpact ? 'bg-dos-accent/10 text-dos-accent' : 'bg-dos-success/10 text-dos-success';
  if (score < 40) bg = 'bg-dos-danger/10 text-dos-danger';
  else if (score < 65) bg = 'bg-dos-warning/10 text-dos-warning';
  return (
    <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-mono font-medium ${bg}`}>
      <span className="text-[9px] opacity-60">{isImpact ? 'IMPACT' : 'CONTRIB'}</span>
      {score}
    </div>
  );
}

const STATUS_ICON = { blocked: '🔴', in_progress: '🔄', pending: '⏳', resolved: '✅' };

// ─────────────────────────────────────────────────────────────────────────────
// FACTOR BREAKDOWN
// ─────────────────────────────────────────────────────────────────────────────

function FactorRow({ factor }) {
  return (
    <div className="py-3 border-b border-dos-border last:border-0">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-sm font-medium text-dos-text">{factor.label}</span>
            <span className="text-[10px] text-dos-muted bg-dos-surface2 px-1.5 py-0.5 rounded font-mono">{factor.weight}</span>
          </div>
          <div className="text-xs text-dos-muted leading-relaxed mb-1.5">{factor.description}</div>
          <div className="text-xs text-dos-accent/80 leading-relaxed">
            <span className="text-dos-muted font-medium">Why: </span>{factor.why}
          </div>
        </div>
        <div className="flex-shrink-0 w-24">
          <div className="text-right text-sm font-mono text-dos-text mb-1">{Math.round(factor.score * 100)}</div>
          <ScoreBar score={Math.round(factor.score * 100)} />
        </div>
      </div>
    </div>
  );
}

function ScoreBreakdown({ title, score, factors, colorClass = 'text-dos-accent' }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-dos-border bg-dos-surface/40 overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-dos-surface2/30 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className={`text-sm font-semibold ${colorClass}`}>{title}</span>
          <span className={`text-xl font-mono font-bold ${colorClass}`}>
            {score}<span className="text-xs text-dos-muted font-normal">/100</span>
          </span>
        </div>
        <span className="text-dos-muted text-xs">{open ? '▲ Hide breakdown' : '▼ Show breakdown'}</span>
      </button>
      {open && (
        <div className="px-4 pb-1 border-t border-dos-border">
          {Object.values(factors).map((f) => (
            <FactorRow key={f.label} factor={f} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// "WHY THIS SCORE?" EXPLAINER
// ─────────────────────────────────────────────────────────────────────────────

function WhyExplainer({ node }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-dos-border/60 overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2 text-left hover:bg-dos-surface2/20 transition-colors"
      >
        <span className="text-xs font-medium text-dos-muted">Why this score?</span>
        <span className="text-dos-muted text-[10px]">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 border-t border-dos-border/40 space-y-3">
          <div>
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1.5 font-medium">Layer 1 — Execution Signals</div>
            <div className="text-xs text-dos-text/80 leading-relaxed space-y-0.5">
              <div>· Dependency graph: <span className="text-dos-text">{node.work_impact.factors.dependency_influence.why}</span></div>
              <div>· Timeline: <span className="text-dos-text">{node.work_impact.factors.delivery_urgency.why}</span></div>
              <div>· Cross-team reach: <span className="text-dos-text">{node.work_impact.factors.cross_team_leverage.why}</span></div>
              <div>· Execution pace: <span className="text-dos-text">{node.contribution.factors.execution_pace.why}</span></div>
              <div>· Activity: <span className="text-dos-text">{node.contribution.factors.activity_consistency.why}</span></div>
              <div>· Blockers: <span className="text-dos-text">{node.contribution.factors.blocker_avoidance.why}</span></div>
            </div>
          </div>
          <div>
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1.5 font-medium">Layer 2 — Business Objective Alignment</div>
            <div className="text-xs text-dos-text/80 leading-relaxed space-y-0.5">
              <div>· Business value: <span className="text-dos-text">{node.work_impact.factors.business_priority.why}</span></div>
              <div>· OKR linkage: <span className="text-dos-text">{node.work_impact.factors.strategic_alignment.why}</span></div>
              {node.work_impact.factors.strategic_alignment.raw > 0.7 && (
                <div className="text-dos-success/70">· High strategic alignment — this task directly advances an active KR.</div>
              )}
              {node.linked_okr && (
                <div>· OKR progress: <span className="text-dos-text">"{node.linked_okr.title}" — {node.linked_okr.progress}% of {node.linked_okr.target}% complete.</span></div>
              )}
            </div>
          </div>
          <div className="text-xs text-dos-muted border-t border-dos-border/40 pt-2 leading-relaxed">
            This score is calculated from live execution signals and weighted against project and company business objectives. Work Impact Score measures importance; Contribution Score measures execution quality.
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PERSON NODE CARD
// ─────────────────────────────────────────────────────────────────────────────

function PersonNodeCard({ node }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`card transition-all ${expanded ? 'border-dos-accent/40' : ''}`}>
      <div
        className="flex items-center gap-3 cursor-pointer"
        onClick={() => setExpanded((v) => !v)}
      >
        <span className="text-base flex-shrink-0">{STATUS_ICON[node.status] || '⏳'}</span>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium truncate">{node.title}</div>
          <div className="text-xs text-dos-muted mt-0.5">
            {node.is_overdue && (
              <span className="ml-2 text-dos-danger font-medium">{node.days_overdue}d overdue</span>
            )}
            {node.has_escalation && (
              <span className="ml-2 text-dos-warning">↑ escalated</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <ScorePill score={node.work_impact.score} variant="impact" />
          <ScorePill score={node.contribution.score} variant="contribution" />
          <span className="text-dos-muted text-xs">{expanded ? '▲' : '▼'}</span>
        </div>
      </div>

      {expanded && (
        <div className="mt-4 pt-4 border-t border-dos-border space-y-3">
          {node.linked_okr && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-dos-accent/5 border border-dos-accent/20">
              <span className="text-[10px] text-dos-accent font-medium uppercase tracking-wider">OKR</span>
              <span className="text-xs text-dos-text truncate">{node.linked_okr.title}</span>
              <span className="ml-auto text-xs font-mono text-dos-accent flex-shrink-0">
                {node.linked_okr.progress}/{node.linked_okr.target}%
              </span>
            </div>
          )}

          <div className="space-y-2">
            <ScoreBreakdown
              title="Work Impact Score"
              score={node.work_impact.score}
              factors={node.work_impact.factors}
              colorClass="text-dos-accent"
            />
            <ScoreBreakdown
              title="Contribution Score"
              score={node.contribution.score}
              factors={node.contribution.factors}
              colorClass="text-dos-success"
            />
          </div>

          <WhyExplainer node={node} />

          {node.ai_explanation && (
            <div className="p-3 rounded-lg bg-dos-surface2/60 border border-dos-border/40">
              <div className="text-[10px] text-dos-muted font-medium uppercase tracking-wider mb-1.5">AI Summary</div>
              <AIResponseRenderer text={node.ai_explanation} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PERSONAL VIEW
// ─────────────────────────────────────────────────────────────────────────────

function PersonalView({ personal, nodes }) {
  const [selectedPerson, setSelectedPerson] = usePageState('okr_person', null);
  const personData = personal.find((p) => p.owner_id === selectedPerson);
  const personNodes = selectedPerson
    ? nodes.filter((n) => n.owner_id === selectedPerson)
    : [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {personal.map((p) => (
          <button
            key={p.owner_id}
            onClick={() => setSelectedPerson(selectedPerson === p.owner_id ? null : p.owner_id)}
            className={`card text-left transition-all hover:border-dos-accent/40 ${
              selectedPerson === p.owner_id ? 'border-dos-accent/50 bg-dos-accent/5' : ''
            }`}
          >
            <div className="text-sm font-medium truncate">{p.owner || 'Unknown'}</div>
            <div className="text-xs text-dos-muted mb-2">
              {p.department} · {p.task_count ?? p.node_count} task{(p.task_count ?? p.node_count) !== 1 ? 's' : ''}
            </div>
            <div className="flex gap-2">
              <ScorePill score={p.avg_work_impact} variant="impact" />
              <ScorePill score={p.avg_contribution} variant="contribution" />
            </div>
            {p.overdue_count > 0 && (
              <div className="text-xs text-dos-danger mt-1.5">{p.overdue_count} overdue</div>
            )}
          </button>
        ))}
      </div>

      {personData && (
        <div className="space-y-4">
          <div className="card">
            <div className="flex items-start gap-6">
              <ScoreRing score={personData.avg_contribution} size="lg" label="Contribution" />
              <ScoreRing score={personData.avg_work_impact} size="lg" label="Work Impact" />
              <div className="flex-1">
                <div className="text-base font-semibold text-dos-text">{personData.owner}</div>
                <div className="text-sm text-dos-muted mb-3">{personData.department}</div>

                {personData.linked_okr && (
                  <div className="p-2.5 rounded-lg bg-dos-accent/5 border border-dos-accent/20 mb-3">
                    <div className="text-[10px] text-dos-accent uppercase tracking-wider font-medium mb-1">Personal OKR</div>
                    <div className="text-xs text-dos-text">{personData.linked_okr.title}</div>
                    <div className="mt-1.5">
                      <div className="flex justify-between text-[10px] text-dos-muted mb-0.5">
                        <span>Progress</span>
                        <span>{personData.linked_okr.progress}% of {personData.linked_okr.target}%</span>
                      </div>
                      <div className="h-1 rounded-full bg-dos-surface2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-dos-accent transition-all duration-700"
                          style={{ width: `${Math.min(100, (personData.linked_okr.progress / personData.linked_okr.target) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="text-xs text-dos-muted leading-relaxed">
                  <span className="font-medium text-dos-text">Work Impact Score</span> reflects how strategically important this person's assigned work is.
                  <br />
                  <span className="font-medium text-dos-text">Contribution Score</span> reflects how well they are executing that work.
                </div>
              </div>
            </div>
          </div>

          {personNodes.length > 0 && (
            <div>
              <div className="text-xs text-dos-muted uppercase tracking-wider mb-2 font-medium">
                {personData.owner}'s tasks ({personNodes.length})
              </div>
              <div className="space-y-2">
                {personNodes.map((n) => (
                  <PersonNodeCard key={n.node_id} node={n} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DEPARTMENT VIEW
// ─────────────────────────────────────────────────────────────────────────────

function DepartmentView({ departments }) {
  return (
    <div className="space-y-3">
      <div className="text-xs text-dos-muted leading-relaxed mb-4">
        <span className="font-medium text-dos-text">Department Impact</span> shows how strongly each department contributes to project delivery.
        Work Impact Score reflects how strategically important that department's work is.
        Contribution Score reflects how well the department is actually executing.
      </div>
      {departments.map((d) => (
        <div key={d.department} className="card">
          <div className="flex items-start gap-4">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold text-dos-text">{d.department}</div>
              <div className="text-xs text-dos-muted mt-0.5">
                {d.task_count ?? d.node_count} task{(d.task_count ?? d.node_count) !== 1 ? 's' : ''}
                {d.overdue_count > 0 && <span className="text-dos-danger ml-2">{d.overdue_count} overdue</span>}
                {d.escalation_count > 0 && <span className="text-dos-warning ml-2">{d.escalation_count} escalated</span>}
              </div>
              {(d.top_task || d.top_node) && (
                <div className="text-xs text-dos-muted mt-1">
                  Top task: <span className="text-dos-text">{(d.top_task || d.top_node).title}</span>
                </div>
              )}
            </div>
            <div className="flex-shrink-0 flex items-center gap-4">
              <ScoreRing score={d.avg_work_impact} size="md" label="Impact" />
              <ScoreRing score={d.avg_contribution} size="md" label="Contrib" />
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Work Impact</div>
              <ScoreBar score={d.avg_work_impact} />
            </div>
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-1">Contribution</div>
              <ScoreBar score={d.avg_contribution} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPANY VIEW
// ─────────────────────────────────────────────────────────────────────────────

/** Backend may send strings, objects, or `{ ...stringCharSpread, project_id }` from context-builder. */
function formatSuccessMetricLine(metric) {
  if (metric == null) return '';
  if (typeof metric === 'string' || typeof metric === 'number' || typeof metric === 'boolean') {
    return String(metric);
  }
  if (typeof metric === 'object') {
    const t = metric.title ?? metric.description ?? metric.text ?? metric.name ?? metric.metric;
    if (t != null && String(t).trim() !== '') return String(t);
    const numKeys = Object.keys(metric)
      .filter((k) => /^\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b));
    if (numKeys.length > 0) {
      const reconstructed = numKeys.map((k) => metric[k]).join('');
      if (reconstructed) {
        const prefix = metric.project_name ? `${metric.project_name}: ` : '';
        return `${prefix}${reconstructed}`;
      }
    }
    if (metric.project_name) return String(metric.project_name);
    return '—';
  }
  return String(metric);
}

function CompanyView({ company }) {
  const safeCompany = company && typeof company === 'object' ? company : {};
  const { okrs, success_metrics, project_goal } = safeCompany;
  const metricsList = Array.isArray(success_metrics) ? success_metrics : [];

  return (
    <div className="space-y-4">
      <div className="card">
        <div className="text-xs text-dos-muted uppercase tracking-wider mb-4 font-medium">Company-Wide Impact</div>
        <div className="flex items-center gap-8 mb-4">
          <ScoreRing score={company.avg_work_impact} size="lg" label="Work Impact" />
          <ScoreRing score={company.avg_contribution} size="lg" label="Contribution" />
          <ScoreRing score={company.overall} size="lg" label="Overall" />
          <div className="flex-1">
            <div className="text-xs text-dos-muted leading-relaxed">
              Measures how strongly this project's active work contributes to company goals across both strategic importance and execution quality.
            </div>
            <div className="mt-2 text-xs text-dos-text/70 leading-relaxed border-l-2 border-dos-accent/30 pl-3">
              {project_goal}
            </div>
          </div>
        </div>
        <div className="border-t border-dos-border pt-3 grid grid-cols-2 gap-4">
          <div>
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2 font-medium">Layer 1 — Execution Signals</div>
            <div className="text-xs text-dos-muted space-y-1 leading-relaxed">
              <div>· Centrality in dependency graph</div>
              <div>· Downstream impact count</div>
              <div>· Due date urgency</div>
              <div>· Overdue / lateness state</div>
              <div>· Cross-team dependency reach</div>
              <div>· Escalation pressure</div>
              <div>· Owner activity consistency</div>
              <div>· Resolution speed</div>
            </div>
          </div>
          <div>
            <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2 font-medium">Layer 2 — Business Objective Alignment</div>
            <div className="text-xs text-dos-muted space-y-1 leading-relaxed">
              <div>· Project business value tags</div>
              <div>· Risk band</div>
              <div>· Individual OKR linkage</div>
              <div>· Department OKR linkage</div>
              <div>· Company objective linkage</div>
              <div>· Project success metrics</div>
              <div>· Compliance / launch criticality</div>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="text-xs text-dos-muted uppercase tracking-wider mb-3 font-medium">OKR Progress</div>
        <div className="space-y-4">
          {okrs?.company && (
            <div>
              <div className="flex justify-between items-baseline mb-1">
                <span className="text-sm font-medium text-dos-text">{okrs.company.title}</span>
                <span className="text-xs font-mono text-dos-muted">Company</span>
              </div>
              <div className="text-xs text-dos-muted mb-1.5">
                Target: {okrs.company.target}% · Current: {okrs.company.current}% achieved
              </div>
              <div className="h-2 rounded-full bg-dos-surface2 overflow-hidden">
                <div
                  className="h-full rounded-full bg-dos-accent transition-all duration-700"
                  style={{ width: `${Math.min(100, (okrs.company.current / okrs.company.target) * 100)}%` }}
                />
              </div>
            </div>
          )}
          {okrs?.department && (
            <div>
              <div className="flex justify-between items-baseline mb-1">
                <span className="text-sm font-medium text-dos-text">{okrs.department.title}</span>
                <span className="text-xs font-mono text-dos-muted">Department</span>
              </div>
              <div className="text-xs text-dos-muted mb-1.5">
                {okrs.department.current}% of {okrs.department.target}% complete
              </div>
              <div className="h-2 rounded-full bg-dos-surface2 overflow-hidden">
                <div
                  className="h-full rounded-full bg-dos-success transition-all duration-700"
                  style={{ width: `${Math.min(100, (okrs.department.current / okrs.department.target) * 100)}%` }}
                />
              </div>
            </div>
          )}
          {Array.isArray(okrs?.individual) && okrs.individual.length > 0 && (
            <div>
              <div className="text-[10px] text-dos-muted uppercase tracking-wider mb-2 font-medium">Individual OKRs</div>
              <div className="space-y-2">
                {okrs.individual.map((okr, idx) => (
                  <div key={okr.id ?? `ind-okr-${idx}`} className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-dos-text truncate">{okr.title}</div>
                    </div>
                    <div className="flex-shrink-0 w-32">
                      <div className="flex justify-between text-[10px] text-dos-muted mb-0.5">
                        <span>{okr.current}</span>
                        <span>{okr.target}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-dos-surface2 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-dos-accent transition-all duration-700"
                          style={{ width: `${Math.min(100, (okr.current / okr.target) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {metricsList.length > 0 && (
        <div className="card">
          <div className="text-xs text-dos-muted uppercase tracking-wider mb-3 font-medium">Project Success Metrics</div>
          <div className="text-xs text-dos-muted mb-2 leading-relaxed">
            These are the criteria this project must meet to be considered successful. The impact scoring system weights work that directly contributes to these metrics more heavily.
          </div>
          <div className="space-y-1.5">
            {metricsList.map((metric, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="text-dos-accent mt-0.5 flex-shrink-0">·</span>
                <span className="text-sm text-dos-text">{formatSuccessMetricLine(metric)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// WEIGHT CONFIGURATION PANEL (super_admin only)
// ─────────────────────────────────────────────────────────────────────────────

const WORK_IMPACT_FACTORS = [
  { key: 'dependency_influence', label: 'Dependency Influence' },
  { key: 'delivery_urgency',     label: 'Delivery Urgency' },
  { key: 'cross_team_leverage',  label: 'Cross-Team Leverage' },
  { key: 'business_priority',    label: 'Business Priority' },
  { key: 'strategic_alignment',  label: 'Strategic Alignment' },
];

const CONTRIBUTION_FACTORS = [
  { key: 'execution_pace',      label: 'Execution Pace' },
  { key: 'due_date_discipline', label: 'Due Date Discipline' },
  { key: 'blocker_avoidance',   label: 'Blocker Avoidance' },
  { key: 'activity_consistency',label: 'Activity Consistency' },
  { key: 'collaboration_effect',label: 'Collaboration Effect' },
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

function WeightConfigPanel({ onWeightsSaved }) {
  const [weights, setWeights] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetchAuthJSON(`${API}/okr/weights`)
      .then((res) => setWeights(res.data))
      .catch(() => {});
  }, [open]);

  function updateFactor(group, key, value) {
    setWeights((prev) => ({
      ...prev,
      [group]: { ...prev[group], [key]: value },
    }));
    setMsg('');
  }

  async function save() {
    setSaving(true);
    setMsg('');
    try {
      await fetchAuthJSON(`${API}/okr/weights`, {
        method: 'PUT',
        body: JSON.stringify(weights),
      });
      setMsg('Weights saved. Recalculate scores to apply changes.');
      if (onWeightsSaved) onWeightsSaved();
    } catch (e) {
      setMsg(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <LogoActionOverlay open={saving} message="Saving weights…" />
      <div className="card">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-left"
      >
        <div>
          <div className="text-sm font-semibold text-dos-text">Impact Weight Configuration</div>
          <div className="text-xs text-dos-muted mt-0.5">Adjust scoring weights — changes apply on next recalculation</div>
        </div>
        <span className="text-dos-muted text-xs ml-4">{open ? '▲ Collapse' : '▼ Expand'}</span>
      </button>

      {open && weights && (
        <div className="mt-4 pt-4 border-t border-dos-border space-y-6">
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
          <button
            className="btn-primary"
            onClick={save}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save Weights'}
          </button>
        </div>
      )}
    </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────

const VIEWS = [
  { id: 'personal', label: 'Personal' },
  { id: 'department', label: 'Department' },
  { id: 'company', label: 'Company' },
];

export default function OKRWeights() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = usePageState('okr_result_v2', null);
  const [view, setView] = usePageState('okr_view_v2', 'personal');
  const [error, setError] = useState(null);
  const [isStale, setIsStale] = useState(false);
  const { workspaceRole } = useWorkspacePersona();
  const isSuperAdmin = canConfigureOrgWeights(workspaceRole);
  const { currentUserId } = useApp();
  const { data } = useWorkspaceData();
  const currentMember = data?.team_members?.find((m) => m.id === currentUserId);

  // Role tiers for OKR access
  const roleType = currentMember?.role_type ?? null;
  const isCEO       = roleType === 'ceo';        // full org views
  const isTeamLead  = roleType === 'team_lead';  // own personal + own dept view
  const isPM        = roleType === 'pm';         // own personal score only
  const isEmployee  = !roleType;                 // own personal score only

  useEffect(() => {
    if (localStorage.getItem('dos_okr_stale') === '1') {
      setIsStale(true);
    }
  }, []);

  // Guard: team leads can't see the company view — reset if stale view persists from a CEO session
  useEffect(() => {
    if (isTeamLead && view === 'company') setView('personal');
  }, [isTeamLead, view]); // eslint-disable-line react-hooks/exhaustive-deps

  async function recalculate() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAuthJSON(`${API}/okr/recalculate`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setResult(res);
      setIsStale(false);
      localStorage.removeItem('dos_okr_stale');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-dos-bg text-dos-text">
      <LogoActionOverlay open={loading} message="Recalculating scores…" />
      <PageHeader
        title="OKR &amp; Impact Scoring"
        subtitle="Two distinct scores per task: Work Impact (how important) and Contribution (how well executed)"
      >
        <AILabel />
      </PageHeader>

      <div className="p-8 max-w-5xl">

        {/* Stale scores banner */}
        {isStale && (
          <div className="mb-4 flex items-center gap-3 px-4 py-3 rounded-lg bg-dos-warning/10 border border-dos-warning/30 text-dos-warning text-xs">
            <span className="text-sm">⚠</span>
            <span className="flex-1">Impact scores may be out of date — an approval decision was made since the last calculation.</span>
            <button
              onClick={recalculate}
              className="shrink-0 px-3 py-1 rounded-md bg-dos-warning/20 border border-dos-warning/40 hover:bg-dos-warning/30 transition-colors font-medium"
            >
              Recalculate now
            </button>
          </div>
        )}

        {/* Action bar */}
        <div className="mb-6 space-y-3">
          <div className="flex items-center gap-4 flex-wrap">
            <button className="btn-primary" onClick={recalculate} disabled={loading}>
              {loading ? 'Calculating...' : 'Calculate My Impact Score'}
            </button>
            <span className="text-[11px] text-dos-muted/70">
              Scoring across all workspace nodes · KR alignment reflects task relevance weights
            </span>

            {result && (isCEO || isTeamLead) && (() => {
              const tabs = isCEO ? VIEWS : VIEWS.filter((v) => v.id !== 'company');
              return (
                <div className="flex gap-1 bg-dos-surface2 rounded-lg p-0.5">
                  {tabs.map((v) => (
                    <button
                      key={v.id}
                      onClick={() => setView(v.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
                        view === v.id ? 'bg-dos-accent text-white' : 'text-dos-muted hover:text-dos-text'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>

          <div className="text-xs text-dos-muted leading-relaxed max-w-2xl">
            {isEmployee
              ? 'Shows your personal Work Impact and Contribution scores based on your current assigned work.'
              : 'Recomputes scores using the latest execution signals — dependency weight, project progress, due date urgency, blocker and escalation history, owner activity, cross-team reach — and weights them against project and company business objectives.'}
          </div>

          {result && (
            <div className="flex items-center gap-6 text-xs text-dos-muted">
              <div className="flex items-center gap-1.5">
                <ScorePill score={72} variant="impact" />
                <span>= how important the work is</span>
              </div>
              <div className="flex items-center gap-1.5">
                <ScorePill score={58} variant="contribution" />
                <span>= how well the work is being executed</span>
              </div>
            </div>
          )}
        </div>

        <LoadingPhases
          phases={[
            'Traversing dependency graph',
            'Computing centrality and urgency signals',
            'Evaluating execution quality signals',
            'Aligning scores to business objectives',
            'Generating AI explanations',
          ]}
          active={loading}
        />

        {error && (
          <div className="card border-dos-danger/40 mb-6">
            <div className="text-dos-danger text-sm">{error}</div>
          </div>
        )}

        {result && isEmployee && (() => {
          const myData = (result.personal_breakdown || []).find((p) => p.owner_id === currentUserId);
          const myNodes = (result.tasks || []).filter((n) => n.owner_id === currentUserId);
          if (!myData && !myNodes.length) {
            return (
              <div className="card text-center py-12">
                <div className="text-dos-muted text-sm">No impact data for your account yet.</div>
                <div className="text-xs text-dos-muted/60 mt-1">Scores appear once you have active tasks assigned to you.</div>
              </div>
            );
          }
          return (
            <div className="space-y-4">
              {myData && (
                <div className="card">
                  <div className="flex items-start gap-6">
                    <ScoreRing score={myData.avg_contribution} size="lg" label="Contribution" />
                    <ScoreRing score={myData.avg_work_impact} size="lg" label="Work Impact" />
                    <div className="flex-1">
                      <div className="text-base font-semibold text-dos-text">{myData.owner}</div>
                      <div className="text-sm text-dos-muted mb-2">{myData.department} · {myData.task_count ?? myData.node_count} task{(myData.task_count ?? myData.node_count) !== 1 ? 's' : ''}</div>
                      {myData.overdue_count > 0 && (
                        <div className="text-xs text-dos-danger mb-2">{myData.overdue_count} overdue</div>
                      )}
                      <div className="text-xs text-dos-muted leading-relaxed">
                        <span className="font-medium text-dos-text">Work Impact</span> reflects how strategically important your assigned work is.
                        <br />
                        <span className="font-medium text-dos-text">Contribution</span> reflects how well you are executing that work.
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {myNodes.length > 0 && (
                <div>
                  <div className="text-xs text-dos-muted uppercase tracking-wider mb-2 font-medium">Your tasks ({myNodes.length})</div>
                  <div className="space-y-2">
                    {myNodes.map((n) => <PersonNodeCard key={n.node_id} node={n} />)}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {result && isCEO && (
          <>
            {view === 'personal' && (
              <PersonalView
                personal={result.personal_breakdown || []}
                nodes={result.tasks || []}
              />
            )}
            {view === 'department' && (
              <DepartmentView departments={result.department_breakdown || []} />
            )}
            {view === 'company' && <CompanyView company={result.company_score || {}} />}
          </>
        )}

        {result && isTeamLead && (() => {
          const myDept = currentMember?.department;
          const filteredPersonal = (result.personal_breakdown || []).filter(
            (p) => p.department === myDept
          );
          const filteredDepts = (result.department_breakdown || []).filter(
            (d) => d.department === myDept
          );
          return (
            <>
              {view === 'personal' && (
                <PersonalView
                  personal={filteredPersonal}
                  nodes={(result.tasks || []).filter((n) =>
                    filteredPersonal.some((p) => p.owner_id === n.owner_id)
                  )}
                />
              )}
              {view === 'department' && (
                <DepartmentView departments={filteredDepts} />
              )}
            </>
          );
        })()}

        {result && isPM && (() => {
          const myData = (result.personal_breakdown || []).find((p) => p.owner_id === currentUserId);
          const myNodes = (result.tasks || []).filter((n) => n.owner_id === currentUserId);
          if (!myData && !myNodes.length) {
            return (
              <div className="card text-center py-12">
                <div className="text-dos-muted text-sm">No impact data for your account yet.</div>
                <div className="text-xs text-dos-muted/60 mt-1">Scores appear once you have active tasks assigned to you.</div>
              </div>
            );
          }
          return (
            <div className="space-y-4">
              {myData && (
                <div className="card">
                  <div className="flex items-start gap-6">
                    <ScoreRing score={myData.avg_contribution} size="lg" label="Contribution" />
                    <ScoreRing score={myData.avg_work_impact} size="lg" label="Work Impact" />
                    <div className="flex-1">
                      <div className="text-base font-semibold text-dos-text">{myData.owner}</div>
                      <div className="text-sm text-dos-muted mb-2">{myData.department} · {myData.task_count ?? myData.node_count} task{(myData.task_count ?? myData.node_count) !== 1 ? 's' : ''}</div>
                      {myData.overdue_count > 0 && (
                        <div className="text-xs text-dos-danger mb-2">{myData.overdue_count} overdue</div>
                      )}
                      <div className="text-xs text-dos-muted leading-relaxed">
                        <span className="font-medium text-dos-text">Work Impact</span> reflects how strategically important your assigned work is.
                        <br />
                        <span className="font-medium text-dos-text">Contribution</span> reflects how well you are executing that work.
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {myNodes.length > 0 && (
                <div>
                  <div className="text-xs text-dos-muted uppercase tracking-wider mb-2 font-medium">Your tasks ({myNodes.length})</div>
                  <div className="space-y-2">
                    {myNodes.map((n) => <PersonNodeCard key={n.node_id} node={n} />)}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {!result && !loading && (
          <div className="card text-center py-12">
            <div className="text-dos-muted text-sm mb-1">No scores computed yet</div>
            <div className="text-xs text-dos-muted/60">
              Click &ldquo;Calculate My Impact Score&rdquo; to compute your Work Impact and Contribution scores.
            </div>
          </div>
        )}

        {isCEO && (
          <div className="mt-6">
            <WeightConfigPanel onWeightsSaved={() => setResult(null)} />
          </div>
        )}
      </div>
      <AssistantFab />
    </div>
  );
}
