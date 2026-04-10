// ============================================================================
// OKRPlanning — Replaces the MPR tracker spreadsheet
//
// PM or team lead sets up the plan at the start of the quarter.
// Key results link to specific tickets on the board.
// Progress auto-calculates from linked ticket completion.
// Monthly snapshots replace manual cell entry.
//
// Layout: Plan selector → Objectives list → KR rows with live progress
// ============================================================================
import React, { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Target, ChevronDown, ChevronRight, CheckCircle, AlertTriangle,
  Clock, Link2, X, Check, Edit2, Trash2, Camera, BarChart2, Calendar,
  User, TrendingUp, Zap,
} from 'lucide-react';
import { useWorkspaceData, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { ORG_FULL_ACCESS_ROLES } from '../lib/workspaceRole';
import UserAvatar from '../components/UserAvatar';
import ConfirmDialog from '../components/ConfirmDialog';

// ── Helpers ───────────────────────────────────────────────────────────────────
function progressColor(pct) {
  if (pct >= 80) return '#22C55E';
  if (pct >= 50) return '#F59E0B';
  return '#EF4444';
}

function statusLabel(pct) {
  if (pct >= 80) return { label: 'On Track', color: 'text-dos-success', bg: 'bg-dos-success/10' };
  if (pct >= 40) return { label: 'At Risk', color: 'text-dos-warning', bg: 'bg-dos-warning/10' };
  return { label: 'Behind', color: 'text-dos-danger', bg: 'bg-dos-danger/10' };
}

function ProgressBar({ pct, height = 6 }) {
  const color = progressColor(pct);
  return (
    <div className="w-full bg-dos-surface2 rounded-full overflow-hidden" style={{ height }}>
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

const UNIT_LABELS = { tasks: 'Tasks', percent: '%', count: 'Count', score: 'Score', custom: 'Unit' };

// ── Create Plan Modal ─────────────────────────────────────────────────────────
function CreatePlanModal({ members, projects, currentUserId, defaultOwnerId, canChangeOwner, onClose, onCreated }) {
  const [title, setTitle] = useState('');
  const [quarter, setQuarter] = useState('Q2');
  const [year, setYear] = useState(new Date().getFullYear());
  const [scope, setScope] = useState('individual');
  const [ownerId, setOwnerId] = useState(defaultOwnerId || currentUserId || '');
  const [projectId, setProjectId] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const res = await fetchAuthJSON(`${API}/okr-planning`, {
        method: 'POST',
        body: JSON.stringify({ title, quarter, year, scope, owner_id: ownerId, project_id: projectId || null, created_by: currentUserId }),
      });
      onCreated(res.plan);
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-dos-surface border border-dos-border rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-dos-border">
          <h3 className="text-sm font-semibold text-dos-text">New OKR Plan</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-dos-surface2 text-dos-muted"><X size={14} /></button>
        </div>
        <form onSubmit={submit} className="p-5 space-y-4">
          <input
            autoFocus required
            className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2.5 text-sm text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
            placeholder="e.g. Q2 2026 Engineering OKRs"
            value={title} onChange={(e) => setTitle(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Quarter</label>
              <select className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={quarter} onChange={(e) => setQuarter(e.target.value)}>
                {['Q1','Q2','Q3','Q4'].map((q) => <option key={q} value={q}>{q}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Year</label>
              <input type="number" min="2024" max="2030" className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={year} onChange={(e) => setYear(parseInt(e.target.value, 10))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Scope</label>
              <select className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="individual">Individual</option>
                <option value="team">Team</option>
                <option value="department">Department</option>
              </select>
            </div>
            {canChangeOwner && (
              <div>
                <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Owner</label>
                <select className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            )}
          </div>
          <div>
            <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Link to Project (optional)</label>
            <select className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">No project link</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-dos-muted hover:text-dos-text">Cancel</button>
            <button type="submit" disabled={saving || !title.trim()} className="px-4 py-2 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 disabled:opacity-50">
              {saving ? 'Creating…' : 'Create Plan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Key Result Row ────────────────────────────────────────────────────────────
function KRRow({ kr, nodes, members, objId, planId, onUpdate, onRefetch }) {
  const [expanded, setExpanded] = useState(false);
  const [showLinkMenu, setShowLinkMenu] = useState(false);
  const [editField, setEditField] = useState(null); // which field is being edited
  const [editVal, setEditVal] = useState('');
  const [showConfirmTarget, setShowConfirmTarget] = useState(false);
  const [confirmValue, setConfirmValue]           = useState('');
  const [showMeasure, setShowMeasure]             = useState(false);
  const [measureVal, setMeasureVal]               = useState('');

  const dri = members.find((m) => m.id === kr.dri_id);
  const linkedNodes = nodes.filter((n) => (kr.linked_node_ids || []).includes(n.id));
  const pct = kr.progress_pct || 0;
  const status = statusLabel(pct);
  const unlinkedNodes = nodes.filter((n) => !(kr.linked_node_ids || []).includes(n.id) && n.project_id);

  // Use dedicated link-task endpoint so AI relevance scoring fires in background
  async function linkNode(nodeId) {
    setShowLinkMenu(false);
    try {
      await fetchAuthJSON(`${API}/okr-planning/key-results/${kr.id}/link-task`, {
        method: 'POST',
        body: JSON.stringify({ node_id: nodeId }),
      });
      onRefetch?.();
    } catch (e) { console.error('[linkNode]', e); }
  }
  async function unlinkNode(nodeId) {
    try {
      await fetchAuthJSON(`${API}/okr-planning/key-results/${kr.id}/link-task/${nodeId}`, {
        method: 'DELETE',
      });
      onRefetch?.();
    } catch (e) { console.error('[unlinkNode]', e); }
  }

  async function handleConfirmTarget(e) {
    e.preventDefault();
    try {
      await fetchAuthJSON(`${API}/okr-planning/key-results/${kr.id}/confirm-target`, {
        method: 'POST',
        body: JSON.stringify({ value: parseFloat(confirmValue) }),
      });
      setShowConfirmTarget(false);
      setConfirmValue('');
      onRefetch?.();
    } catch (err) { console.error('[confirmTarget]', err); }
  }

  async function handleRecordMeasurement(e) {
    e.preventDefault();
    const val = parseFloat(measureVal);
    if (isNaN(val)) return;
    try {
      await fetchAuthJSON(`${API}/okr-planning/key-results/${kr.id}/snapshot`, {
        method: 'POST',
        body: JSON.stringify({ value: val, month: new Date().getMonth() % 3 + 1 }),
      });
      setShowMeasure(false);
      setMeasureVal('');
      onRefetch?.();
    } catch (err) { console.error('[recordMeasurement]', err); }
  }

  function startEdit(field, val) { setEditField(field); setEditVal(String(val ?? '')); }
  async function commitEdit() {
    if (editField === null) return;
    const update = {};
    if (editField === 'target_value') {
      update.target_value = parseFloat(editVal) || 0;
    } else if (editField === 'weight') {
      // Weight is set via dedicated endpoint so siblings are redistributed
      const w = Math.min(1, Math.max(0, parseFloat(editVal) / 100 || 0));
      setEditField(null);
      try {
        await fetchAuthJSON(`${API}/okr-planning/key-results/${kr.id}/weight`, {
          method: 'PATCH',
          body: JSON.stringify({ weight: w }),
        });
        onRefetch?.();
      } catch (err) { console.error('[setWeight]', err); }
      return;
    } else if (editField === 'current_value_override') {
      update.current_value_override = parseFloat(editVal) || null;
    } else {
      update[editField] = editVal;
    }
    setEditField(null);
    await onUpdate(objId, kr.id, update);
  }

  function EditInline({ field, value, type = 'text', suffix = '' }) {
    if (editField === field) {
      return (
        <input
          autoFocus type={type} className="w-16 bg-dos-surface2 border border-dos-accent/50 rounded px-1.5 py-0.5 text-xs text-dos-text focus:outline-none" value={editVal}
          onChange={(e) => setEditVal(e.target.value)}
          onBlur={commitEdit} onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditField(null); }}
        />
      );
    }
    return (
      <button type="button" onClick={() => startEdit(field, value)} className="group text-xs text-dos-text hover:text-dos-accent transition-colors">
        {value}{suffix}
        <Edit2 size={9} className="inline ml-1 opacity-0 group-hover:opacity-40" />
      </button>
    );
  }

  return (
    <div className="border border-dos-border rounded-xl overflow-hidden">
      {/* Main row */}
      <div
        className="flex items-center gap-3 px-4 py-3 hover:bg-dos-surface2/50 cursor-pointer transition-colors"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? <ChevronDown size={12} className="text-dos-muted shrink-0" /> : <ChevronRight size={12} className="text-dos-muted shrink-0" />}

        {/* Title + progress */}
        <div className="flex-1 min-w-0">
          <div className="text-xs font-medium text-dos-text truncate">{kr.title}</div>
          <div className="mt-1.5"><ProgressBar pct={pct} /></div>
          {(kr.progress_mode === 'metric' || kr.progress_mode === 'hybrid') && (
            <div className="mt-1 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[10px] text-dos-muted">
                <span className="w-10 shrink-0">Effort</span>
                <div className="w-[42%]"><ProgressBar pct={kr.effort_pct ?? 0} height={3} /></div>
                <span className="w-5 text-right">{kr.effort_pct ?? 0}%</span>
              </div>
              {kr.metric_pct != null ? (
                <div className="flex items-center gap-1.5 text-[10px] text-dos-muted">
                  <span className="w-10 shrink-0">Metric</span>
                  <div className="w-[42%]"><ProgressBar pct={kr.metric_pct} height={3} /></div>
                  <span className="w-5 text-right">{kr.metric_pct}%</span>
                </div>
              ) : (
                <div className="text-[10px] text-dos-muted/60 pl-11">
                  {(kr.effort_pct ?? 0) >= 100 ? 'Enter metric result to finalize' : 'Metric entered after tasks complete'}
                </div>
              )}
            </div>
          )}
          {/* Pending metric confirmation badge */}
          {kr.pending_target_confirmation && !kr.target_confirmed && (
            <div className="mt-1 flex items-center gap-1.5 text-[10px] text-amber-400">
              <AlertTriangle size={9} />
              <span>All tasks done — confirm metric</span>
            </div>
          )}
        </div>

        {/* Weight + lock */}
        <div className="text-center w-12 shrink-0" onClick={(e) => { e.stopPropagation(); if (!kr.weight_locked) startEdit('weight', Math.round((kr.weight || 0) * 100)); }}>
          <div className="text-[10px] text-dos-muted flex items-center justify-center gap-0.5">
            Weight
            {kr.weight_locked && <span title="Weight locked" className="text-dos-accent">🔒</span>}
          </div>
          <div className="text-xs font-mono text-dos-text">{Math.round((kr.weight || 0) * 100)}%</div>
        </div>

        {/* Target */}
        <div className="text-center w-14 shrink-0" onClick={(e) => { e.stopPropagation(); startEdit('target_value', kr.target_value); }}>
          <div className="text-[10px] text-dos-muted">Target</div>
          <div className="text-xs font-mono text-dos-text">{kr.target_value} {UNIT_LABELS[kr.unit] || kr.unit}</div>
        </div>

        {/* Current */}
        <div className="text-center w-14 shrink-0">
          <div className="text-[10px] text-dos-muted">Current</div>
          <div className="text-xs font-mono text-dos-text">{kr.current_value ?? 0}</div>
        </div>

        {/* Progress */}
        <div className="text-center w-14 shrink-0">
          <div className="text-[10px] text-dos-muted">Progress</div>
          <div className="text-xs font-bold" style={{ color: progressColor(pct) }}>{pct}%</div>
        </div>

        {/* Status */}
        <div className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${status.color} ${status.bg}`}>
          {status.label}
        </div>

        {/* DRI */}
        {dri && <UserAvatar userId={dri.id} name={dri.name} size={20} />}
      </div>

      {/* Expanded: linked tasks + monthly snapshots */}
      {expanded && (
        <div className="bg-dos-surface2/30 px-4 pt-2 pb-4 border-t border-dos-border/50 space-y-3">
          {/* Edit inline fields */}
          <div className="flex items-center gap-4 text-xs text-dos-muted">
            {editField ? (
              <div className="flex items-center gap-2">
                <span>Editing {editField}:</span>
                <input
                  autoFocus className="w-20 bg-dos-surface border border-dos-accent/50 rounded px-2 py-0.5 text-xs text-dos-text focus:outline-none"
                  value={editVal} onChange={(e) => setEditVal(e.target.value)}
                  onBlur={commitEdit} onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditField(null); }}
                />
                <button onClick={commitEdit} className="text-dos-success"><Check size={11} /></button>
                <button onClick={() => setEditField(null)} className="text-dos-danger"><X size={11} /></button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => kr.weight_locked
                    ? onUpdate(objId, kr.id, { weight_locked: false })
                    : startEdit('weight', Math.round((kr.weight || 0) * 100))
                  }
                  className="hover:text-dos-text"
                  title={kr.weight_locked ? 'Click to unlock weight' : 'Edit weight'}
                >
                  {kr.weight_locked ? '🔒 Unlock weight' : 'Edit weight'}
                </button>
                <button type="button" onClick={() => startEdit('target_value', kr.target_value)} className="hover:text-dos-text">Edit target</button>
                {kr.linked_node_ids?.length === 0 && (
                  <button type="button" onClick={() => startEdit('current_value_override', kr.current_value ?? 0)} className="hover:text-dos-text">Enter value manually</button>
                )}
              </>
            )}
          </div>

          {/* AI classification info */}
          {kr.causal_tightness != null && (
            <div className="text-[10px] text-dos-muted/70 flex items-center gap-1.5">
              <Zap size={9} />
              <span>
                {kr.causal_tightness >= 0.7 ? 'Metric-driven' : kr.causal_tightness <= 0.3 ? 'Task-driven' : 'Balanced'} KR
                · Causal tightness: {Math.round(kr.causal_tightness * 100)}%
                {kr.causal_rationale && <span className="ml-1 text-dos-muted/50">— {kr.causal_rationale}</span>}
              </span>
            </div>
          )}

          {/* Record measurement — available for metric/hybrid KRs or any KR with a target value */}
          {(kr.progress_mode === 'metric' || kr.progress_mode === 'hybrid' || kr.target_value != null) && !kr.target_confirmed && (
            <div className="flex items-center gap-2">
              {showMeasure ? (
                <form onSubmit={handleRecordMeasurement} className="flex items-center gap-2 flex-1">
                  <input
                    autoFocus type="number" step="any"
                    value={measureVal} onChange={(e) => setMeasureVal(e.target.value)}
                    placeholder={`Current value${kr.target_unit ? ` (${kr.target_unit})` : ''}`}
                    className="w-40 bg-dos-surface border border-dos-border rounded px-2 py-1 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
                  />
                  {kr.target_value != null && (
                    <span className="text-[11px] text-dos-muted shrink-0">/ {kr.target_value}{kr.target_unit ? ` ${kr.target_unit}` : ''}</span>
                  )}
                  <button type="submit" className="px-2.5 py-1 bg-dos-accent/20 text-dos-accent text-[11px] rounded hover:bg-dos-accent/30">Save</button>
                  <button type="button" onClick={() => setShowMeasure(false)} className="text-dos-muted hover:text-dos-text"><X size={11} /></button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => { setMeasureVal(String(kr.current_value ?? '')); setShowMeasure(true); }}
                  className="text-[11px] text-dos-muted hover:text-dos-text flex items-center gap-1.5"
                >
                  <Camera size={11} />
                  {kr.current_value != null ? `Update measurement (current: ${kr.current_value}${kr.target_unit ? ` ${kr.target_unit}` : ''})` : 'Record measurement'}
                </button>
              )}
            </div>
          )}

          {/* Pending target confirmation prompt */}
          {kr.pending_target_confirmation && !kr.target_confirmed && (
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] text-amber-400 font-medium">
                <AlertTriangle size={10} />
                All tasks resolved — enter the measured result to finalize this KR
              </div>
              {showConfirmTarget ? (
                <form onSubmit={handleConfirmTarget} className="flex items-center gap-2">
                  <input
                    autoFocus
                    type="number" step="any"
                    value={confirmValue}
                    onChange={(e) => setConfirmValue(e.target.value)}
                    placeholder="Measured value"
                    className="w-28 bg-dos-surface border border-dos-border rounded px-2 py-1 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-amber-400"
                  />
                  {kr.target_unit && <span className="text-[11px] text-dos-muted">{kr.target_unit}</span>}
                  <button type="submit" className="px-2.5 py-1 bg-amber-500/20 text-amber-300 text-[11px] rounded hover:bg-amber-500/30">
                    Confirm
                  </button>
                  <button type="button" onClick={() => setShowConfirmTarget(false)} className="text-dos-muted hover:text-dos-text">
                    <X size={11} />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowConfirmTarget(true)}
                  className="text-[11px] px-2.5 py-1 bg-amber-500/20 text-amber-300 rounded hover:bg-amber-500/30"
                >
                  Enter result
                </button>
              )}
            </div>
          )}

          {/* Linked tasks */}
          <div>
            <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-2 flex items-center gap-1.5">
              <Link2 size={10} /> Linked Tasks ({linkedNodes.length})
              {kr.linked_node_ids?.length > 0 && (
                <span className="ml-1 text-dos-muted font-normal normal-case">— progress auto-calculated</span>
              )}
            </div>
            <div className="space-y-1.5">
              {linkedNodes.map((n) => {
                const isDone = n.status === 'resolved' || n.workflow_status === 'done';
                const relevance = kr.task_relevance?.[n.id];
                return (
                  <div key={n.id} className="flex items-center gap-2.5 text-xs">
                    <div className={`w-2 h-2 rounded-full shrink-0 ${isDone ? 'bg-dos-success' : n.status === 'blocked' ? 'bg-dos-danger' : 'bg-dos-blue'}`} />
                    <span className={`flex-1 truncate ${isDone ? 'line-through text-dos-muted' : 'text-dos-text'}`}>
                      {n.ticket_id && <span className="font-mono text-dos-muted mr-1">{n.ticket_id}</span>}
                      {n.title}
                    </span>
                    {relevance != null && (
                      <span
                        className="text-[10px] font-mono shrink-0"
                        style={{ color: relevance >= 0.7 ? '#22C55E' : relevance >= 0.4 ? '#F59E0B' : '#9CA3AF' }}
                        title={`AI relevance: ${Math.round(relevance * 100)}%`}
                      >
                        {Math.round(relevance * 100)}%
                      </span>
                    )}
                    <button type="button" onClick={() => unlinkNode(n.id)} className="text-dos-muted hover:text-dos-danger transition-colors shrink-0">
                      <X size={10} />
                    </button>
                  </div>
                );
              })}
              {linkedNodes.length === 0 && (
                <div className="text-xs text-dos-muted italic">No tasks linked — progress is manual.</div>
              )}
            </div>

            {/* Link a task */}
            <div className="relative mt-2">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setShowLinkMenu((v) => !v); }}
                className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-accent transition-colors mt-1"
              >
                <Plus size={11} /> Link a task
              </button>
              {showLinkMenu && (
                <div className="absolute top-full mt-1 left-0 z-30 bg-dos-surface border border-dos-border rounded-xl shadow-xl w-72 max-h-48 overflow-y-auto py-1">
                  {unlinkedNodes.length === 0 && (
                    <div className="px-3 py-2 text-xs text-dos-muted">All tasks already linked.</div>
                  )}
                  {unlinkedNodes.slice(0, 30).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => linkNode(n.id)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-dos-surface2 text-left transition-colors"
                    >
                      {n.ticket_id && <span className="font-mono text-dos-muted w-14 shrink-0">{n.ticket_id}</span>}
                      <span className="truncate text-dos-text">{n.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Monthly snapshots */}
          {(kr.monthly_snapshots || []).length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-2">Monthly Snapshots</div>
              <div className="flex items-center gap-4">
                {['Month 1', 'Month 2', 'Month 3'].map((label, i) => {
                  const snap = (kr.monthly_snapshots || []).find((s) => s.month === i + 1);
                  return (
                    <div key={label} className="text-center">
                      <div className="text-[10px] text-dos-muted">{label}</div>
                      <div className="text-xs font-mono text-dos-text mt-0.5">{snap ? snap.value : '—'}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Objective Section ─────────────────────────────────────────────────────────
function ObjectiveSection({ obj, nodes, members, planId, onUpdatePlan, onAddKR, onDeleteObj, onRefetch }) {
  const [collapsed, setCollapsed] = useState(false);
  const [addingKR, setAddingKR] = useState(false);
  const [newKRTitle, setNewKRTitle] = useState('');
  const [newKRMode, setNewKRMode] = useState('completion');

  const weightedScore = obj.weighted_score || 0;
  const status = statusLabel(weightedScore);

  async function handleAddKR() {
    if (!newKRTitle.trim()) return;
    const siblingCount = (obj.key_results || []).length;
    const newKR = {
      id: `kr_${Date.now()}`,
      title: newKRTitle.trim(),
      target_value: 1,
      baseline: 0,
      unit: 'tasks',
      weight: siblingCount > 0 ? parseFloat((1 / (siblingCount + 1)).toFixed(4)) : 1,
      weight_locked: false,
      linked_node_ids: [],
      monthly_snapshots: [],
      dri_id: null,
      due_date: null,
      current_value_override: null,
      // New fields
      progress_mode: newKRMode,
      target_unit: null,
      target_direction: 'gte',
      current_value: null,
      target_confirmed: false,
      causal_tightness: null,
      causal_rationale: null,
      task_relevance: {},
      progress_pct: 0,
      effort_pct: 0,
      metric_pct: null,
      pending_target_confirmation: false,
    };
    const updatedKRs = [...(obj.key_results || []), newKR];
    setNewKRTitle('');
    setNewKRMode('completion');
    setAddingKR(false);
    await onAddKR(obj.id, updatedKRs);
  }

  async function handleUpdateKR(objId, krId, fields) {
    const updatedKRs = obj.key_results.map((kr) =>
      kr.id === krId ? { ...kr, ...fields } : kr
    );
    await onAddKR(objId, updatedKRs);
  }

  return (
    <div className="border border-dos-border rounded-2xl overflow-hidden mb-4">
      {/* Objective header */}
      <div
        className="flex items-center justify-between px-4 py-3 bg-dos-surface2/40 cursor-pointer hover:bg-dos-surface2 transition-colors"
        onClick={() => setCollapsed((v) => !v)}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {collapsed ? <ChevronRight size={13} className="text-dos-muted shrink-0" /> : <ChevronDown size={13} className="text-dos-muted shrink-0" />}
          <Target size={13} className="text-dos-accent shrink-0" />
          <span className="text-sm font-semibold text-dos-text truncate">{obj.title}</span>
          {obj.category && (
            <span className="text-[10px] font-medium text-dos-muted bg-dos-surface2 px-1.5 py-0.5 rounded shrink-0">{obj.category}</span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="text-[10px] text-dos-muted">Weighted Score</div>
            <div className="text-sm font-bold" style={{ color: progressColor(weightedScore) }}>{weightedScore}%</div>
          </div>
          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${status.color} ${status.bg}`}>
            {status.label}
          </span>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onDeleteObj(obj.id); }}
            className="p-1 rounded-md hover:bg-dos-danger/10 text-dos-muted hover:text-dos-danger transition-colors"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-4 space-y-2.5">
          {/* Column headers */}
          <div className="flex items-center gap-3 px-4 pb-1 border-b border-dos-border/50">
            <div className="flex-1 text-[10px] uppercase tracking-wider text-dos-muted font-semibold">Key Result</div>
            <div className="w-12 text-center text-[10px] uppercase tracking-wider text-dos-muted font-semibold">Weight</div>
            <div className="w-14 text-center text-[10px] uppercase tracking-wider text-dos-muted font-semibold">Target</div>
            <div className="w-14 text-center text-[10px] uppercase tracking-wider text-dos-muted font-semibold">Current</div>
            <div className="w-14 text-center text-[10px] uppercase tracking-wider text-dos-muted font-semibold">Progress</div>
            <div className="w-16 text-center text-[10px] uppercase tracking-wider text-dos-muted font-semibold">Status</div>
            <div className="w-5" />
          </div>

          {(obj.key_results || []).map((kr) => (
            <KRRow
              key={kr.id}
              kr={kr}
              nodes={nodes}
              members={members}
              objId={obj.id}
              planId={planId}
              onUpdate={handleUpdateKR}
              onRefetch={onRefetch}
            />
          ))}

          {(obj.key_results || []).length === 0 && !addingKR && (
            <div className="text-xs text-dos-muted italic py-2 px-4">No key results yet. Add one below.</div>
          )}

          {/* Add KR */}
          {addingKR ? (
            <div className="flex items-center gap-2 px-4 pt-1">
              <select
                value={newKRMode}
                onChange={(e) => setNewKRMode(e.target.value)}
                className="bg-dos-surface2 border border-dos-border rounded px-1.5 py-1.5 text-[11px] text-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent shrink-0"
                title="Progress mode"
              >
                <option value="completion">By Tasks</option>
                <option value="metric">By Metric</option>
                <option value="hybrid">Hybrid</option>
              </select>
              <input
                autoFocus
                className="flex-1 bg-dos-surface2 border border-dos-accent/50 rounded-lg px-3 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                placeholder="Key result title…"
                value={newKRTitle}
                onChange={(e) => setNewKRTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleAddKR(); if (e.key === 'Escape') setAddingKR(false); }}
              />
              <button type="button" onClick={handleAddKR} className="p-1.5 rounded-lg bg-dos-accent/10 text-dos-accent hover:bg-dos-accent/20"><Check size={12} /></button>
              <button type="button" onClick={() => setAddingKR(false)} className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted"><X size={12} /></button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingKR(true)}
              className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors px-4 pt-1"
            >
              <Plus size={12} /> Add key result
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Editable plan title ────────────────────────────────────────────────────────
function EditablePlanTitle({ plan, onSave }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(plan?.title || '');

  function start() { setValue(plan?.title || ''); setEditing(true); }
  function cancel() { setEditing(false); }
  async function save() {
    if (value.trim() && value.trim() !== plan?.title) await onSave(value.trim());
    setEditing(false);
  }

  if (!plan) return null;

  if (editing) {
    return (
      <div className="flex items-center gap-2 mb-4">
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') cancel(); }}
          className="flex-1 bg-dos-surface2 border border-dos-accent/40 rounded-lg px-3 py-2 text-sm font-semibold text-dos-text focus:outline-none focus:ring-1 focus:ring-dos-accent"
        />
        <button onClick={save} className="p-1.5 rounded-md bg-dos-accent/10 text-dos-accent hover:bg-dos-accent/20"><Check size={13} /></button>
        <button onClick={cancel} className="p-1.5 rounded-md text-dos-muted hover:text-dos-text"><X size={13} /></button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 mb-4 group cursor-pointer" onClick={start}>
      <h2 className="text-sm font-semibold text-dos-text">{plan.title || 'Untitled Plan'}</h2>
      <Edit2 size={11} className="text-dos-muted opacity-0 group-hover:opacity-100 transition-opacity" />
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function OKRPlanning() {
  const qc = useQueryClient();
  const { currentUserId } = useApp();
  const { data: bootstrap } = useWorkspaceData();
  const { workspaceRole } = useWorkspacePersona();

  const members = bootstrap?.team_members || [];
  const projects = bootstrap?.projects || [];
  const allNodes = bootstrap?.tasks || [];

  // Only the CEO (SUPER_ADMIN) or a project owner can browse other people's OKR plans.
  // Team leads who didn't create/own a project, PMs, and employees all see "Your OKRs" only.
  // Owning a project means you created it — being a team_lead does NOT grant this access.
  const isProjectOwner = projects.some((p) => p.owner_id === currentUserId);
  const canViewOthers = ORG_FULL_ACCESS_ROLES.includes(workspaceRole) || isProjectOwner;

  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [addingObjective, setAddingObjective] = useState(false);
  const [newObjectiveTitle, setNewObjectiveTitle] = useState('');
  const [newObjectiveCategory, setNewObjectiveCategory] = useState('Engineering');
  const [aiSuggesting, setAiSuggesting] = useState(false);
  const [aiSuggestMsg, setAiSuggestMsg] = useState('');
  // Admin/super-admin can browse another member's plans
  const [viewingUserId, setViewingUserId] = useState(currentUserId);
  const effectiveViewUserId = canViewOthers ? (viewingUserId || currentUserId) : currentUserId;
  const [deletePlanDialog, setDeletePlanDialog] = useState(null); // { id, label } | null
  const [deletePlanLoading, setDeletePlanLoading] = useState(false);
  const [deletePlanError, setDeletePlanError] = useState('');

  // Load OKR plans — scoped to the user being viewed
  const { data: plansData, refetch } = useQuery({
    queryKey: ['okr-plans', effectiveViewUserId],
    queryFn: () => fetchAuthJSON(`${API}/okr-planning?owner_id=${effectiveViewUserId}`),
    staleTime: 15_000,
  });

  const plans = plansData?.plans || [];
  const effectivePlanId = selectedPlanId || plans[0]?.id || null;
  const plan = plans.find((p) => p.id === effectivePlanId);

  // Overall plan score
  const overallScore = useMemo(() => {
    if (!plan?.objectives?.length) return 0;
    const scores = plan.objectives.map((o) => o.weighted_score || 0);
    return Math.round(scores.reduce((s, v) => s + v, 0) / scores.length);
  }, [plan]);

  async function savePlan(updates) {
    if (!effectivePlanId) return;
    await fetchAuthJSON(`${API}/okr-planning/${effectivePlanId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    refetch();
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  const canDeletePlans =
    effectiveViewUserId === currentUserId || ORG_FULL_ACCESS_ROLES.includes(workspaceRole);

  function openDeletePlanConfirm(planId) {
    if (!planId || !canDeletePlans) return;
    const p = plans.find((x) => x.id === planId);
    const label = p ? `${p.quarter} ${p.year}${p.title ? ` — ${p.title}` : ''}` : 'this plan';
    setDeletePlanDialog({ id: planId, label });
    setDeletePlanError('');
  }

  async function executeDeletePlan() {
    if (!deletePlanDialog) return;
    setDeletePlanLoading(true);
    setDeletePlanError('');
    try {
      await fetchAuthJSON(`${API}/okr-planning/${deletePlanDialog.id}`, { method: 'DELETE' });
      if (selectedPlanId === deletePlanDialog.id) setSelectedPlanId(null);
      setDeletePlanDialog(null);
      await refetch();
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    } catch (err) {
      setDeletePlanError(err?.message || 'Could not delete plan');
    } finally {
      setDeletePlanLoading(false);
    }
  }

  async function addObjective() {
    if (!newObjectiveTitle.trim() || !plan) return;
    const newObj = {
      id: `obj_${Date.now()}`,
      title: newObjectiveTitle.trim(),
      category: newObjectiveCategory,
      key_results: [],
    };
    const updatedObjectives = [...(plan.objectives || []), newObj];
    setNewObjectiveTitle('');
    setNewObjectiveCategory('Engineering');
    setAddingObjective(false);
    await savePlan({ objectives: updatedObjectives });
  }

  async function deleteObjective(objId) {
    if (!plan) return;
    await savePlan({ objectives: plan.objectives.filter((o) => o.id !== objId) });
  }

  async function updateObjectiveKRs(objId, updatedKRs) {
    if (!plan) return;
    const updatedObjs = plan.objectives.map((o) =>
      o.id === objId ? { ...o, key_results: updatedKRs } : o
    );
    await savePlan({ objectives: updatedObjs });
  }

  async function submitPlanForReview() {
    if (!effectivePlanId) return;
    await fetchAuthJSON(`${API}/okr-planning/${effectivePlanId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ submitted_by: currentUserId }),
    });
    refetch();
  }

  async function captureSnapshot(month) {
    if (!effectivePlanId) return;
    await fetchAuthJSON(`${API}/okr-planning/${effectivePlanId}/snapshot`, {
      method: 'POST',
      body: JSON.stringify({ month }),
    });
    refetch();
  }

  async function suggestFromProjectDocs() {
    if (!plan?.project_id || !effectivePlanId) {
      setAiSuggestMsg('Link this plan to a project with PRD/TRD first.');
      return;
    }
    setAiSuggesting(true);
    setAiSuggestMsg('');
    try {
      const contentRes = await fetchAuthJSON(`${API}/project-content/${plan.project_id}`);
      const files = contentRes?.files || [];
      const docText = files
        .filter((f) => ['prd', 'trd', 'architecture', 'strategy', 'brd'].includes(f.type))
        .map((f) => {
          const summary = String(f.summary || '').trim();
          if (summary) return [f.display_title, summary].filter(Boolean).join(': ');
          return [f.display_title || f.filename, `(${String(f.type || '').toUpperCase() || 'DOC'})`].filter(Boolean).join(' ');
        })
        .filter(Boolean)
        .join('\n');
      if (!docText.trim()) {
        setAiSuggestMsg('No PRD/TRD summaries found for this project yet.');
        return;
      }
      const suggest = await fetchAuthJSON(`${API}/okr-planning/ai-suggest`, {
        method: 'POST',
        body: JSON.stringify({
          project_id: plan.project_id,
          owner_id: plan.owner_id,
          quarter: plan.quarter,
          document_text: docText,
          context_hint: `Current plan title: ${plan.title || 'Untitled Plan'}`,
        }),
      });
      const objectives = Array.isArray(suggest?.suggestion?.objectives) ? suggest.suggestion.objectives : [];
      if (!objectives.length) {
        setAiSuggestMsg(suggest?.message || 'AI did not return objectives from project docs.');
        return;
      }
      await savePlan({ objectives });
      setAiSuggestMsg('AI suggestions applied. Review and edit before submit.');
    } catch (err) {
      setAiSuggestMsg(err?.message || 'AI suggest failed');
    } finally {
      setAiSuggesting(false);
    }
  }

  const currentMonth = new Date().getMonth() % 3 + 1; // 1–3 within current quarter

  return (
    <div className="flex flex-col h-full min-h-0 bg-dos-bg">
      {/* Header */}
      <div className="shrink-0 border-b border-dos-border bg-dos-surface px-5 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <TrendingUp size={15} className="text-dos-accent shrink-0" />
            <h1 className="text-sm font-bold text-dos-text">
              {canViewOthers ? 'OKR Planning' : 'Your OKRs'}
            </h1>
            <span className="text-[10px] text-dos-muted">Replaces your quarterly tracking spreadsheet</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {plan && plan.status === 'draft' && plan.owner_id === currentUserId && (
              <button
                type="button"
                onClick={submitPlanForReview}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-dos-warning/10 border border-dos-warning/40 text-dos-warning rounded-lg text-xs font-medium hover:bg-dos-warning/20 transition-colors"
              >
                Submit for Review
              </button>
            )}
            {plan && plan.status === 'submitted' && (
              <span className="flex items-center gap-1.5 px-3 py-1.5 bg-dos-warning/10 border border-dos-warning/30 text-dos-warning rounded-lg text-xs">
                Awaiting review
              </span>
            )}
            {plan && plan.status === 'approved' && (
              <span className="flex items-center gap-1.5 px-3 py-1.5 bg-dos-success/10 border border-dos-success/30 text-dos-success rounded-lg text-xs">
                Approved
              </span>
            )}
            <button
              type="button"
              onClick={() => captureSnapshot(currentMonth)}
              disabled={!effectivePlanId}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-dos-border rounded-lg text-xs text-dos-muted hover:text-dos-text hover:border-dos-accent/40 transition-colors disabled:opacity-40"
              title={`Capture Month ${currentMonth} snapshot`}
            >
              <Camera size={12} /> Snapshot M{currentMonth}
            </button>
            <button
              type="button"
              onClick={suggestFromProjectDocs}
              disabled={!plan || aiSuggesting}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-dos-accent/40 rounded-lg text-xs text-dos-accent hover:bg-dos-accent/10 transition-colors disabled:opacity-40"
              title="Use linked PRD/TRD docs to suggest OKRs"
            >
              <Zap size={12} /> {aiSuggesting ? 'Suggesting…' : 'AI Suggest (TRD/PRD)'}
            </button>
            {/* Admin/Super-admin: member avatar row to switch whose plan is viewed */}
            {canViewOthers && (
              <div className="flex items-center gap-1 overflow-x-auto max-w-xs">
                {members.map((m) => {
                  const isActive = (viewingUserId || currentUserId) === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      title={m.name + (m.id === currentUserId ? ' (me)' : '')}
                      onClick={() => { setViewingUserId(m.id); setSelectedPlanId(null); }}
                      className={`relative shrink-0 rounded-full transition-all ${isActive ? 'ring-2 ring-dos-accent ring-offset-1 ring-offset-dos-surface' : 'opacity-50 hover:opacity-80'}`}
                    >
                      <UserAvatar userId={m.id} name={m.name} size={26} />
                    </button>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors"
            >
              <Plus size={12} /> New Plan
            </button>
          </div>
        </div>

        {/* Plan selector tabs */}
        {plans.length > 0 && (
          <div className="flex items-center gap-1.5 mt-3 overflow-x-auto pb-0.5">
            {plans.map((p) => {
              const selected = effectivePlanId === p.id;
              const showDel = canDeletePlans;
              return (
                <div
                  key={p.id}
                  className={`flex items-center shrink-0 rounded-lg border transition-colors ${
                    selected ? 'border-dos-accent/40 bg-dos-accent/15' : 'border-dos-border/60 bg-dos-surface2/40 hover:border-dos-border'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPlanId(p.id)}
                    className={`flex items-center gap-1.5 py-1.5 text-xs font-medium whitespace-nowrap ${showDel ? 'pl-3 pr-1 rounded-l-md' : 'px-3 rounded-lg'} ${selected ? 'text-dos-accent' : 'text-dos-muted hover:text-dos-text'}`}
                  >
                    {p.quarter} {p.year}
                    {p.status === 'draft' && <span className="text-[9px] px-1 py-0.5 rounded bg-dos-muted/20 text-dos-muted">draft</span>}
                    {p.status === 'submitted' && <span className="text-[9px] px-1 py-0.5 rounded bg-dos-warning/20 text-dos-warning">review</span>}
                    {p.status === 'approved' && <span className="text-[9px] px-1 py-0.5 rounded bg-dos-success/20 text-dos-success">approved</span>}
                  </button>
                  {showDel && (
                    <button
                      type="button"
                      aria-label={`Delete plan ${p.quarter} ${p.year}`}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openDeletePlanConfirm(p.id);
                      }}
                      className="pr-2 pl-1 py-1.5 rounded-r-md text-dos-muted hover:text-dos-danger hover:bg-dos-danger/10 transition-colors"
                    >
                      <X size={13} strokeWidth={2} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {aiSuggestMsg && (
          <div className="mt-2 text-[11px] text-dos-muted">{aiSuggestMsg}</div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5">
        {!plan ? (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
            <Target size={36} className="text-dos-muted opacity-30" />
            <div>
              <div className="text-sm font-medium text-dos-text mb-1">No OKR plans yet</div>
              <div className="text-xs text-dos-muted mb-4">Create a plan to replace your quarterly tracking spreadsheet.</div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 bg-dos-accent text-white rounded-lg text-sm font-medium hover:bg-dos-accent/90"
              >
                Create your first plan
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Editable plan title */}
            <EditablePlanTitle plan={plan} onSave={(title) => savePlan({ title })} />

            {/* Employee: submit for review CTA banner */}
            {plan.status === 'draft' && plan.owner_id === currentUserId && (
              <div className="flex items-center justify-between gap-3 mb-4 p-3 bg-dos-warning/5 border border-dos-warning/30 rounded-xl">
                <div>
                  <div className="text-xs font-medium text-dos-warning">Draft — not yet submitted</div>
                  <div className="text-[11px] text-dos-muted mt-0.5">Add your objectives and key results, then submit for review when ready.</div>
                </div>
                <button
                  type="button"
                  onClick={submitPlanForReview}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-dos-warning/10 border border-dos-warning/40 text-dos-warning rounded-lg text-xs font-medium hover:bg-dos-warning/20 transition-colors"
                >
                  Submit for Review
                </button>
              </div>
            )}

            {/* Plan summary bar */}
            <div className="flex items-center gap-5 mb-5 p-4 bg-dos-surface border border-dos-border rounded-2xl">
              {/* Score ring */}
              <div className="text-center shrink-0">
                <div className="text-2xl font-bold" style={{ color: progressColor(overallScore) }}>{overallScore}%</div>
                <div className="text-[10px] text-dos-muted uppercase tracking-wider mt-0.5">Overall Score</div>
              </div>
              <div className="w-px h-10 bg-dos-border shrink-0" />
              {/* Per-objective mini stats */}
              <div className="flex items-center gap-4 flex-wrap flex-1">
                {plan.objectives.map((obj) => (
                  <div key={obj.id} className="text-center">
                    <div className="text-sm font-bold" style={{ color: progressColor(obj.weighted_score || 0) }}>{obj.weighted_score || 0}%</div>
                    <div className="text-[10px] text-dos-muted truncate max-w-24">{obj.title.split(' ').slice(0, 3).join(' ')}…</div>
                  </div>
                ))}
              </div>
              <div className="ml-auto text-right shrink-0">
                <div className="text-[11px] text-dos-muted">{plan.quarter} {plan.year}</div>
                <div className="text-xs font-medium text-dos-text mt-0.5">{plan.objectives.length} objectives · {plan.objectives.reduce((s, o) => s + (o.key_results || []).length, 0)} key results</div>
              </div>
            </div>

            {/* Objectives */}
            {plan.objectives.map((obj) => (
              <ObjectiveSection
                key={obj.id}
                obj={obj}
                nodes={allNodes}
                members={members}
                planId={plan.id}
                onUpdatePlan={savePlan}
                onAddKR={updateObjectiveKRs}
                onDeleteObj={deleteObjective}
                onRefetch={refetch}
              />
            ))}

            {/* Add objective */}
            {addingObjective ? (
              <div className="border border-dos-accent/40 rounded-2xl p-4 space-y-3">
                <input
                  autoFocus
                  className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2.5 text-sm text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                  placeholder="Objective title…"
                  value={newObjectiveTitle}
                  onChange={(e) => setNewObjectiveTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addObjective(); if (e.key === 'Escape') setAddingObjective(false); }}
                />
                <div className="flex items-center gap-2">
                  <input
                    className="flex-1 bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                    placeholder="Category (e.g. Engineering, Business Ops)"
                    value={newObjectiveCategory}
                    onChange={(e) => setNewObjectiveCategory(e.target.value)}
                  />
                  <button type="button" onClick={addObjective} disabled={!newObjectiveTitle.trim()} className="px-4 py-2 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 disabled:opacity-50">
                    Add
                  </button>
                  <button type="button" onClick={() => setAddingObjective(false)} className="px-3 py-2 text-xs text-dos-muted hover:text-dos-text">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingObjective(true)}
                className="flex items-center gap-2 text-sm text-dos-muted hover:text-dos-text transition-colors py-2"
              >
                <Plus size={14} /> Add Objective
              </button>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={!!deletePlanDialog}
        onClose={() => { if (!deletePlanLoading) setDeletePlanDialog(null); }}
        onConfirm={executeDeletePlan}
        title="Delete OKR plan?"
        description={
          deletePlanDialog
            ? `All objectives and key results for ${deletePlanDialog.label} will be permanently removed. This cannot be undone.`
            : ''
        }
        error={deletePlanError}
        confirmLabel="Delete plan"
        cancelLabel="Cancel"
        danger
        loading={deletePlanLoading}
      />

      {showCreateModal && (
        <CreatePlanModal
          members={members}
          projects={projects}
          currentUserId={currentUserId}
          defaultOwnerId={effectiveViewUserId}
          canChangeOwner={canViewOthers}
          onClose={() => setShowCreateModal(false)}
          onCreated={(plan) => { setShowCreateModal(false); setSelectedPlanId(plan.id); refetch(); }}
        />
      )}

    </div>
  );
}
