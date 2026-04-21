import React, { useState, useMemo, useRef, useEffect, useLayoutEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Save,
  Search,
  User,
} from 'lucide-react';
import { API } from '../data/useWorkspaceData';
import { fetchAuthJSON } from '../lib/apiClient';
import LogoActionOverlay from './LogoActionOverlay';
import { useApp } from '../context/AppContext';

const STEPS = [
  { id: 1, label: 'Core', description: 'Name & goal' },
  { id: 2, label: 'Context', description: 'Team & scope' },
  { id: 3, label: 'Planning', description: 'Milestones & risks' },
];

export function TagInput({ values, onChange, placeholder }) {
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

function matchesMemberQuery(m, q) {
  if (!q) return true;
  const s = q.trim().toLowerCase();
  const email = String(m.email || '').toLowerCase();
  const name = String(m.name || '').toLowerCase();
  return email.includes(s) || name.includes(s);
}

/**
 * Searchable member picker (filter by email or name). Fixed-position panel avoids modal overflow clipping.
 */
export function StakeholderMemberPicker({ members, value, onChange, excludedIds }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const anchorRef = useRef(null);
  const panelRef = useRef(null);
  const [panelPos, setPanelPos] = useState({ top: 0, left: 0, width: 320 });

  const excluded = useMemo(() => new Set((excludedIds || []).map(String)), [excludedIds]);

  const selected = useMemo(
    () => members.find((m) => String(m.id) === String(value)),
    [members, value],
  );

  const filtered = useMemo(() => {
    return members.filter((m) => {
      const id = String(m.id);
      if (excluded.has(id) && id !== String(value)) return false;
      return matchesMemberQuery(m, query);
    });
  }, [members, query, excluded, value]);

  const updatePanelPosition = () => {
    const el = anchorRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const w = Math.max(r.width, 280);
    setPanelPos({
      top: r.bottom + 6,
      left: r.left,
      width: Math.min(w, window.innerWidth - r.left - 16),
    });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePanelPosition();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    updatePanelPosition();
    const onScroll = () => updatePanelPosition();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(e) {
      const t = e.target;
      if (anchorRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  return (
    <div className="relative min-w-0" ref={anchorRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative input-field text-sm w-full min-h-[2.75rem] py-2.5 pl-3 pr-10 text-left flex items-center gap-2 bg-dos-surface border border-dos-border rounded-lg hover:border-dos-accent/40 transition-colors"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <User size={16} className="shrink-0 text-dos-muted" aria-hidden />
        <span className={`truncate flex-1 ${selected ? 'text-dos-text' : 'text-dos-muted'}`}>
          {selected ? (
            <span className="flex flex-col items-start gap-0.5 min-w-0">
              <span className="font-medium truncate w-full">{selected.name}</span>
              <span className="text-xs text-dos-muted font-normal truncate w-full">{selected.email}</span>
            </span>
          ) : (
            'Search by email or name…'
          )}
        </span>
        <ChevronDown
          className={`pointer-events-none absolute right-3 top-1/2 h-5 w-5 -translate-y-1/2 text-dos-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          className="fixed z-[100] flex flex-col max-h-[min(320px,calc(100vh-5rem))] rounded-xl border border-dos-border bg-dos-surface shadow-[0_16px_48px_rgba(0,0,0,0.18)] ring-1 ring-black/5 overflow-hidden"
          style={{
            top: panelPos.top,
            left: panelPos.left,
            width: panelPos.width,
          }}
          role="listbox"
        >
          <div className="p-2 border-b border-dos-border bg-dos-surface2/40">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dos-muted pointer-events-none" aria-hidden />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type email or name…"
                className="w-full rounded-lg border border-dos-border bg-dos-surface py-2 pl-9 pr-3 text-sm text-dos-text placeholder:text-dos-muted/70 outline-none focus:ring-2 focus:ring-dos-accent/30"
                aria-label="Filter members"
              />
            </div>
            <p className="text-[10px] text-dos-muted mt-1.5 px-0.5">Showing people not already added in another row.</p>
          </div>
          <ul className="overflow-y-auto overscroll-contain py-1 max-h-[220px]">
            {value ? (
              <li className="border-b border-dos-border/60">
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 text-xs text-dos-muted hover:bg-dos-surface2 hover:text-dos-text transition-colors"
                >
                  Clear selection
                </button>
              </li>
            ) : null}
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-xs text-dos-muted">No matches. Try another email or name.</li>
            ) : (
              filtered.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={String(m.id) === String(value)}
                    onClick={() => {
                      onChange(m.id);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2.5 text-sm transition-colors border-l-2 border-transparent hover:bg-dos-accent/10 hover:border-dos-accent/50 ${
                      String(m.id) === String(value) ? 'bg-dos-accent/5 border-dos-accent' : ''
                    }`}
                  >
                    <div className="font-medium text-dos-text truncate">{m.name}</div>
                    <div className="text-xs text-dos-muted truncate mt-0.5">{m.email}</div>
                  </button>
                </li>
              ))
            )}
          </ul>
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
  const [startDate, setStartDate] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [successMetrics, setSuccessMetrics] = useState([]);
  const [definitionOfDone, setDefinitionOfDone] = useState('');
  const [stakeholders, setStakeholders] = useState([]);
  const [dependencies, setDependencies] = useState([]);
  const [constraints, setConstraints] = useState([]);
  const [milestones, setMilestones] = useState([{ title: '', date: '' }]);
  const [risks, setRisks] = useState([{ description: '', severity: 'medium' }]);

  async function handleCreate(asDraft = false, launchWorkspace = false) {
    if (!name.trim()) { setError('Project name is required.'); return; }
    setSaving(true);
    setError('');
    try {
      const body = {
        name,
        goal,
        owner_id: currentUserId || null,
        start_date: startDate || null,
        target_date: targetDate || null,
        status: asDraft ? 'draft' : 'active',
        success_metrics: successMetrics,
        definition_of_done: definitionOfDone,
        stakeholders: stakeholders.map((s) => ({ member_id: s.member_id, role: s.role })).filter((s) => s.member_id),
        dependencies: dependencies.filter(Boolean),
        constraints: constraints.filter(Boolean),
        milestones: milestones.filter((m) => m.title),
        risks: risks.filter((r) => r.description),
        created_by: currentUserId,
      };
      const result = await fetchAuthJSON(`${API}/projects`, { method: 'POST', body: JSON.stringify(body) });
      onSuccess(launchWorkspace ? { projectId: result?.project?.id, project: result?.project, launchWorkspace: true } : null);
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
                  <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Start Date</label>
                  <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="input-field text-xs" />
                </div>
                <div>
                  <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1.5">Target Date</label>
                  <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="input-field text-xs" />
                </div>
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
                <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Stakeholders</label>
                <p className="text-[10px] text-dos-muted/90 mb-2 leading-relaxed">You are the project owner. Add teammates below; the org CEO is still merged automatically on the server.</p>
                <div className="space-y-3">
                  <div className="hidden sm:grid sm:grid-cols-[1fr_minmax(13rem,auto)_2.5rem] gap-2 items-end text-[10px] font-medium uppercase tracking-wider text-dos-muted px-0.5">
                    <span>Team member</span>
                    <span>Role on project</span>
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
                          excludedIds={stakeholders
                            .map((x, j) => (j !== i ? x.member_id : null))
                            .filter(Boolean)}
                        />
                      </div>
                      <div className="min-w-0 w-full sm:w-auto">
                        <label className="text-[10px] font-medium uppercase tracking-wider text-dos-muted mb-1 block sm:hidden">Role on project</label>
                        <select
                          value={s.role || 'contributor'}
                          onChange={(e) => setStakeholders(stakeholders.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))}
                          className="input-field text-sm w-full min-h-[2.75rem] py-2.5 pl-3 cursor-pointer bg-dos-surface"
                          aria-label="Stakeholder role"
                        >
                          <option value="owner">Owner</option>
                          <option value="technical_lead">Tech Lead</option>
                          <option value="product_manager">Product manager (PM)</option>
                          <option value="compliance_approver">Compliance</option>
                          <option value="contributor">Contributor</option>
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
                    <div
                      key={i}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_9.5rem_2.25rem] sm:items-center sm:gap-2"
                    >
                      <input
                        value={ms.title}
                        onChange={(e) => setMilestones(milestones.map((x, j) => j === i ? { ...x, title: e.target.value } : x))}
                        className="input-field text-xs min-w-0 w-full"
                        placeholder="Milestone title"
                      />
                      <input
                        type="date"
                        value={ms.date}
                        onChange={(e) => setMilestones(milestones.map((x, j) => j === i ? { ...x, date: e.target.value } : x))}
                        className="input-field text-xs w-full min-w-0"
                      />
                      <button
                        type="button"
                        onClick={() => setMilestones(milestones.filter((_, j) => j !== i))}
                        className="justify-self-end text-dos-muted hover:text-dos-danger sm:justify-self-center p-1"
                        aria-label="Remove milestone"
                      >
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
                    <div
                      key={i}
                      className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_7.5rem_2.25rem] sm:items-center sm:gap-2"
                    >
                      <input
                        value={r.description}
                        onChange={(e) => setRisks(risks.map((x, j) => j === i ? { ...x, description: e.target.value } : x))}
                        className="input-field text-xs min-w-0 w-full"
                        placeholder="Risk description"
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
                      <button
                        type="button"
                        onClick={() => setRisks(risks.filter((_, j) => j !== i))}
                        className="justify-self-end text-dos-muted hover:text-dos-danger sm:justify-self-center p-1"
                        aria-label="Remove risk"
                      >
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
              <>
                <button onClick={() => handleCreate(false)} disabled={!name.trim() || saving} className="text-xs text-dos-muted hover:text-dos-text transition-colors disabled:opacity-40">
                  Create without workspace
                </button>
                <button onClick={() => handleCreate(false, true)} disabled={!name.trim() || saving} className="btn-primary text-xs flex items-center gap-1.5 px-4">
                  {saving ? 'Creating…' : <><span>Set up Workspace</span> <ChevronRight size={12} /></>}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
