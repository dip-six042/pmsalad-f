import React, { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  ChevronRight,
  ChevronLeft,
  Save,
} from 'lucide-react';
import { API } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import LogoActionOverlay from './LogoActionOverlay';
import { useApp } from '../context/AppContext';
import { TagInput, StakeholderMemberPicker } from './NewProjectModal';

const STEPS = [
  { id: 1, label: 'Basics', description: 'Campaign info' },
  { id: 2, label: 'Audience', description: 'Target & scope' },
  { id: 3, label: 'Metrics', description: 'KPIs & risks' },
];

const ROLE_OPTIONS = [
  { value: 'owner', label: 'Campaign Owner' },
  { value: 'technical_lead', label: 'Sales Lead' },
  { value: 'product_manager', label: 'Campaign Manager' },
  { value: 'contributor', label: 'Sales Rep' },
];

export default function NewCampaignModal({ members, onClose, onSuccess }) {
  const { currentUserId } = useApp();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Step 1 — Campaign Basics
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [regions, setRegions] = useState([]);
  const [productSold, setProductSold] = useState('');

  // Step 2 — Target Audience & Scope
  const [icp, setIcp] = useState('');
  const [segments, setSegments] = useState([]);
  const [stakeholders, setStakeholders] = useState([]);
  const [dependencies, setDependencies] = useState([]);
  const [constraints, setConstraints] = useState([]);

  // Step 3 — Metrics & Risks
  const [successMetrics, setSuccessMetrics] = useState([]);
  const [milestones, setMilestones] = useState([{ title: '', date: '' }]);
  const [risks, setRisks] = useState([{ description: '', severity: 'medium' }]);

  async function handleCreate(asDraft = false, launchWorkspace = false) {
    if (!name.trim()) { setError('Campaign name is required.'); return; }
    setSaving(true);
    setError('');
    try {
      const body = {
        name,
        goal,
        owner_id: currentUserId || null,
        start_date: startDate || null,
        target_date: endDate || null,
        status: asDraft ? 'draft' : 'active',
        created_by: currentUserId,
        // Campaign-specific
        project_type: 'campaign',
        regions: regions.filter(Boolean),
        product_sold: productSold,
        icp,
        segments: segments.filter(Boolean),
        // Shared fields
        success_metrics: successMetrics.filter(Boolean),
        stakeholders: stakeholders.map((s) => ({ member_id: s.member_id, role: s.role })).filter((s) => s.member_id),
        dependencies: dependencies.filter(Boolean),
        constraints: constraints.filter(Boolean),
        milestones: milestones.filter((m) => m.title),
        risks: risks.filter((r) => r.description),
      };
      const result = await fetchAuthJSON(`${API}/projects`, { method: 'POST', body: JSON.stringify(body) });
      onSuccess(launchWorkspace ? { projectId: result?.project?.id, project: result?.project, launchWorkspace: true, preferredTemplate: 'sales' } : null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <LogoActionOverlay open={saving} message="Creating campaign…" />
      <div className="bg-dos-surface border border-dos-border rounded-xl w-full max-w-xl shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dos-border shrink-0">
          <div>
            <h2 className="text-sm font-bold text-dos-text">New Campaign</h2>
            <p className="text-[10px] text-dos-muted mt-0.5">Step {step} of 3 — {STEPS[step - 1].description}</p>
          </div>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-md text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all">
            <X size={14} />
          </button>
        </div>

        {/* Step indicator */}
        <div className="flex px-6 py-3 gap-1 border-b border-dos-border shrink-0">
          {STEPS.map((s) => (
            <button key={s.id} onClick={() => s.id < step && setStep(s.id)} className="flex-1 group">
              <div className={`h-1 rounded-full transition-all ${step >= s.id ? 'bg-dos-accent' : 'bg-dos-surface2'}`} />
              <div className={`text-[9px] mt-1 text-center transition-colors ${step === s.id ? 'text-dos-accent font-bold' : step > s.id ? 'text-dos-muted' : 'text-dos-muted/50'}`}>
                {s.label}
              </div>
            </button>
          ))}
        </div>

        {/* Step content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {error && <div className="text-xs text-dos-danger bg-dos-danger/10 border border-dos-danger/20 px-3 py-2 rounded-lg">{error}</div>}

          {step === 1 && (
            <>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Campaign Name <span className="text-dos-danger">*</span></label>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className="input-field text-sm" placeholder="e.g. Q3 Enterprise Outreach" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Campaign Goal</label>
                <textarea value={goal} onChange={(e) => setGoal(e.target.value)} rows={3} className="input-field text-sm resize-none" placeholder="e.g. Generate $500K in new pipeline from mid-market segment" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Start Date</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-field text-xs" />
                </div>
                <div>
                  <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Expected End Date</label>
                  <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="input-field text-xs" />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Regions / Markets</label>
                <TagInput values={regions} onChange={setRegions} placeholder="e.g. North America — press Enter" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Product Being Sold</label>
                <input value={productSold} onChange={(e) => setProductSold(e.target.value)} className="input-field text-sm" placeholder="e.g. SaaS Pro Plan, API Access" />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Ideal Customer Profile (ICP)</label>
                <textarea value={icp} onChange={(e) => setIcp(e.target.value)} rows={3} className="input-field text-sm resize-none" placeholder="Describe the type of company that gets the most value from your product…" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Target Segments</label>
                <TagInput values={segments} onChange={setSegments} placeholder="e.g. FinTech startups, Series B+ — press Enter" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Campaign Stakeholders</label>
                <p className="text-[10px] text-dos-muted/90 mb-2 leading-relaxed">You are the campaign owner. Add sales reps and other team members below.</p>
                <div className="space-y-3">
                  <div className="hidden sm:grid sm:grid-cols-[1fr_minmax(13rem,auto)_2.5rem] gap-2 items-end text-[10px] font-medium uppercase tracking-wider text-dos-muted px-0.5">
                    <span>Team member</span>
                    <span>Role on campaign</span>
                    <span className="sr-only">Remove</span>
                  </div>
                  {stakeholders.map((s, i) => (
                    <div
                      key={i}
                      className="flex flex-col gap-2 sm:grid sm:grid-cols-[1fr_minmax(13rem,auto)_2.5rem] sm:items-end sm:gap-2 rounded-lg border border-dos-border/60 bg-dos-surface2/20 p-3 sm:p-2 sm:border-0 sm:bg-transparent"
                    >
                      <div className="min-w-0">
                        <label className="text-[10px] font-medium uppercase tracking-wider text-dos-muted mb-1 block sm:hidden">Team member</label>
                        <StakeholderMemberPicker
                          members={members}
                          value={s.member_id || ''}
                          onChange={(memberId) => setStakeholders(
                            stakeholders.map((x, j) => (j === i ? { ...x, member_id: memberId } : x)),
                          )}
                          excludedIds={stakeholders.map((x, j) => (j !== i ? x.member_id : null)).filter(Boolean)}
                        />
                      </div>
                      <div className="min-w-0 w-full sm:w-auto">
                        <label className="text-[10px] font-medium uppercase tracking-wider text-dos-muted mb-1 block sm:hidden">Role on campaign</label>
                        <select
                          value={s.role || 'contributor'}
                          onChange={(e) => setStakeholders(stakeholders.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
                          className="input-field text-sm w-full min-h-[2.75rem] py-2.5 pl-3 cursor-pointer bg-dos-surface"
                          aria-label="Stakeholder role"
                        >
                          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                      </div>
                      <div className="flex justify-end sm:justify-center sm:pb-1">
                        <button
                          type="button"
                          onClick={() => setStakeholders(stakeholders.filter((_, j) => j !== i))}
                          className="rounded-lg p-2 text-dos-muted hover:bg-dos-surface2 hover:text-dos-danger transition-colors"
                          aria-label="Remove stakeholder"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                  <button type="button" onClick={() => setStakeholders([...stakeholders, { member_id: '', role: 'contributor' }])} className="text-xs text-dos-accent hover:underline flex items-center gap-1">
                    <Plus size={10} /> Add stakeholder
                  </button>
                </div>
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">External Dependencies</label>
                <TagInput values={dependencies} onChange={setDependencies} placeholder="e.g. Marketing materials, Legal review" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Constraints</label>
                <TagInput values={constraints} onChange={setConstraints} placeholder="e.g. Budget cap $20k, timeline: 6 weeks" />
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Success Metrics</label>
                <TagInput values={successMetrics} onChange={setSuccessMetrics} placeholder="e.g. Lead-to-opportunity conversion 15% — press Enter" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Milestones</label>
                <div className="space-y-2">
                  {milestones.map((ms, i) => (
                    <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_9.5rem_2.25rem] sm:items-center sm:gap-2">
                      <input
                        value={ms.title}
                        onChange={(e) => setMilestones(milestones.map((x, j) => j === i ? { ...x, title: e.target.value } : x))}
                        className="input-field text-xs min-w-0 w-full"
                        placeholder="e.g. Launch outreach, Demo week, Proposal wave"
                      />
                      <input
                        type="date"
                        value={ms.date}
                        onChange={(e) => setMilestones(milestones.map((x, j) => j === i ? { ...x, date: e.target.value } : x))}
                        className="input-field text-xs w-full min-w-0"
                      />
                      <button type="button" onClick={() => setMilestones(milestones.filter((_, j) => j !== i))} className="justify-self-end text-dos-muted hover:text-dos-danger sm:justify-self-center p-1" aria-label="Remove milestone">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setMilestones([...milestones, { title: '', date: '' }])} className="text-xs text-dos-accent hover:underline flex items-center gap-1">
                    <Plus size={10} /> Add milestone
                  </button>
                </div>
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Risks</label>
                <div className="space-y-2">
                  {risks.map((r, i) => (
                    <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem_2.25rem] sm:items-center sm:gap-2">
                      <input
                        value={r.description}
                        onChange={(e) => setRisks(risks.map((x, j) => j === i ? { ...x, description: e.target.value } : x))}
                        className="input-field text-xs min-w-0 w-full"
                        placeholder="e.g. Competitor pricing pressure"
                      />
                      <select
                        value={r.severity}
                        onChange={(e) => setRisks(risks.map((x, j) => j === i ? { ...x, severity: e.target.value } : x))}
                        className="input-field text-xs w-full min-w-0"
                        aria-label="Risk severity"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                      <button type="button" onClick={() => setRisks(risks.filter((_, j) => j !== i))} className="justify-self-end text-dos-muted hover:text-dos-danger sm:justify-self-center p-1" aria-label="Remove risk">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setRisks([...risks, { description: '', severity: 'medium' }])} className="text-xs text-dos-accent hover:underline flex items-center gap-1">
                    <Plus size={10} /> Add risk
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-dos-border shrink-0 gap-2">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button onClick={() => setStep(step - 1)} className="flex items-center gap-1 text-xs text-dos-muted hover:text-dos-text transition-colors">
                <ChevronLeft size={12} /> Back
              </button>
            )}
            <button onClick={() => handleCreate(true)} disabled={!name.trim() || saving} className="flex items-center gap-1 text-xs text-dos-muted hover:text-dos-text transition-colors disabled:opacity-40">
              <Save size={11} /> Save Draft
            </button>
          </div>
          <div className="flex items-center gap-2">
            {step < 3 ? (
              <>
                <button onClick={() => handleCreate(false)} disabled={!name.trim() || saving} className="text-xs text-dos-muted hover:text-dos-text transition-colors disabled:opacity-40">
                  Create as-is
                </button>
                <button onClick={() => { if (!name.trim()) { setError('Campaign name required.'); return; } setError(''); setStep(step + 1); }} className="btn-primary text-xs flex items-center gap-1">
                  Continue <ChevronRight size={12} />
                </button>
              </>
            ) : (
              <>
                <button onClick={() => handleCreate(false)} disabled={!name.trim() || saving} className="text-xs text-dos-muted hover:text-dos-text transition-colors disabled:opacity-40">
                  Create without campaign workspace
                </button>
                <button onClick={() => handleCreate(false, true)} disabled={!name.trim() || saving} className="btn-primary text-xs flex items-center gap-1.5 px-4">
                  {saving ? 'Creating…' : <><span>Set up Sales Workspace</span> <ChevronRight size={12} /></>}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
