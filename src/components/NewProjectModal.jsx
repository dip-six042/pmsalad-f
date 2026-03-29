import React, { useState } from 'react';
import { X, Plus, Trash2, ChevronRight, ChevronLeft, Save } from 'lucide-react';
import { API } from '../data/useDummyData';
import { fetchAuthJSON } from '../lib/apiClient';
import LogoActionOverlay from './LogoActionOverlay';
import { useApp } from '../context/AppContext';

const STEPS = [
  { id: 1, label: 'Core', description: 'Name & goal' },
  { id: 2, label: 'Context', description: 'Team & scope' },
  { id: 3, label: 'Planning', description: 'Milestones & risks' },
];

function TagInput({ values, onChange, placeholder }) {
  const [draft, setDraft] = useState('');
  function add() {
    if (draft.trim() && !values.includes(draft.trim())) {
      onChange([...values, draft.trim()]);
      setDraft('');
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); }}} className="input-field text-xs flex-1" placeholder={placeholder} />
        <button type="button" onClick={add} className="px-3 py-1.5 rounded-lg bg-dos-surface2 border border-dos-border text-dos-muted hover:text-dos-text text-xs transition-all">
          <Plus size={12} />
        </button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v, i) => (
            <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-dos-accent/10 border border-dos-accent/20 text-dos-accent text-xs">
              {v}
              <button type="button" onClick={() => onChange(values.filter((_, j) => j !== i))} className="hover:text-dos-danger ml-0.5">
                <X size={9} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function NewProjectModal({ members, onClose, onSuccess }) {
  const { currentUserId } = useApp();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Form state
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [successMetrics, setSuccessMetrics] = useState([]);
  const [definitionOfDone, setDefinitionOfDone] = useState('');
  const [stakeholders, setStakeholders] = useState([]);
  const [dependencies, setDependencies] = useState([]);
  const [constraints, setConstraints] = useState([]);
  const [milestones, setMilestones] = useState([{ title: '', date: '' }]);
  const [risks, setRisks] = useState([{ description: '', severity: 'medium' }]);

  async function handleCreate(asDraft = false) {
    if (!name.trim()) { setError('Project name is required.'); return; }
    setSaving(true);
    setError('');
    try {
      const body = {
        name, goal, owner_id: ownerId || null, start_date: startDate || null, target_date: targetDate || null,
        status: asDraft ? 'draft' : 'active',
        success_metrics: successMetrics,
        definition_of_done: definitionOfDone,
        // Additional stakeholders selected in the form (owner + CEO auto-added on backend)
        stakeholders: stakeholders.map((s) => ({ member_id: s.member_id, role: s.role })).filter((s) => s.member_id),
        dependencies: dependencies.filter(Boolean),
        constraints: constraints.filter(Boolean),
        milestones: milestones.filter((m) => m.title),
        risks: risks.filter((r) => r.description),
        created_by: currentUserId, // ensures creator is auto-added as stakeholder even if not owner
      };
      await fetchAuthJSON(`${API}/projects`, { method: 'POST', body: JSON.stringify(body) });
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <LogoActionOverlay open={saving} message="Creating project…" />
      <div className="bg-dos-surface border border-dos-border rounded-xl w-full max-w-xl shadow-2xl flex flex-col max-h-[90vh]">
        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-dos-border shrink-0">
          <div>
            <h2 className="text-sm font-bold text-dos-text">New Project</h2>
            <p className="text-[10px] text-dos-muted mt-0.5">Step {step} of 3 — {STEPS[step-1].description}</p>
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
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Project Name <span className="text-dos-danger">*</span></label>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className="input-field text-sm" placeholder="e.g. Real-Time Fraud Detection Engine" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Goal / Objective</label>
                <textarea value={goal} onChange={(e) => setGoal(e.target.value)} rows={3} className="input-field text-sm resize-none" placeholder="What is this project trying to achieve? (1-2 sentences)" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Owner</label>
                  <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="input-field text-xs">
                    <option value="">Unassigned</option>
                    {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Start Date</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-field text-xs" />
                </div>
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Target Date</label>
                <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="input-field text-xs" />
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Success Metrics</label>
                <TagInput values={successMetrics} onChange={setSuccessMetrics} placeholder="e.g. 99.9% uptime — press Enter" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Definition of Done</label>
                <textarea value={definitionOfDone} onChange={(e) => setDefinitionOfDone(e.target.value)} rows={2} className="input-field text-sm resize-none" placeholder="What does 'done' look like for this project?" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Stakeholders</label>
                <div className="space-y-2">
                  {stakeholders.map((s, i) => (
                    <div key={i} className="flex gap-2">
                      <select value={s.member_id || ''} onChange={(e) => setStakeholders(stakeholders.map((x, j) => j === i ? { ...x, member_id: e.target.value } : x))} className="input-field text-xs flex-1">
                        <option value="">Select member...</option>
                        {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                      <select value={s.role || 'contributor'} onChange={(e) => setStakeholders(stakeholders.map((x, j) => j === i ? { ...x, role: e.target.value } : x))} className="input-field text-xs w-32">
                        <option value="owner">Owner</option>
                        <option value="technical_lead">Tech Lead</option>
                        <option value="product_manager">PM</option>
                        <option value="compliance_approver">Compliance</option>
                        <option value="contributor">Contributor</option>
                      </select>
                      <button type="button" onClick={() => setStakeholders(stakeholders.filter((_, j) => j !== i))} className="text-dos-muted hover:text-dos-danger">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => setStakeholders([...stakeholders, { member_id: '', role: 'contributor' }])} className="text-xs text-dos-accent hover:underline flex items-center gap-1">
                    <Plus size={10} /> Add stakeholder
                  </button>
                </div>
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Dependencies</label>
                <TagInput values={dependencies} onChange={setDependencies} placeholder="e.g. Data warehouse access" />
              </div>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Constraints</label>
                <TagInput values={constraints} onChange={setConstraints} placeholder="e.g. Budget cap $50k" />
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-2">Milestones</label>
                <div className="space-y-2">
                  {milestones.map((ms, i) => (
                    <div key={i} className="flex gap-2">
                      <input value={ms.title} onChange={(e) => setMilestones(milestones.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} className="input-field text-xs flex-1" placeholder="Milestone title" />
                      <input type="date" value={ms.date} onChange={(e) => setMilestones(milestones.map((x, j) => j === i ? { ...x, date: e.target.value } : x))} className="input-field text-xs w-36" />
                      <button type="button" onClick={() => setMilestones(milestones.filter((_, j) => j !== i))} className="text-dos-muted hover:text-dos-danger">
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
                    <div key={i} className="flex gap-2">
                      <input value={r.description} onChange={(e) => setRisks(risks.map((x, j) => j === i ? { ...x, description: e.target.value } : x))} className="input-field text-xs flex-1" placeholder="Risk description" />
                      <select value={r.severity} onChange={(e) => setRisks(risks.map((x, j) => j === i ? { ...x, severity: e.target.value } : x))} className="input-field text-xs w-28">
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                      <button type="button" onClick={() => setRisks(risks.filter((_, j) => j !== i))} className="text-dos-muted hover:text-dos-danger">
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
                <button onClick={() => { if (!name.trim()) { setError('Name required.'); return; } setError(''); setStep(step + 1); }} className="btn-primary text-xs flex items-center gap-1">
                  Continue <ChevronRight size={12} />
                </button>
              </>
            ) : (
              <button onClick={() => handleCreate(false)} disabled={!name.trim() || saving} className="btn-primary text-xs px-5">
                {saving ? 'Creating…' : 'Create Project'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
