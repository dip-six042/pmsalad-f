// ============================================================================
// ProjectOKRTab — OKR Planning embedded inside a project.
//
// Default view: stakeholder list — click a person to open their OKR view.
// Lead (owner/PM/tech-lead/team-lead): can create plans, add objectives,
//   add KRs, assign DRIs, link tickets for anyone.
// Contributor: sees only the objectives/KRs they are DRI on.
// ============================================================================
import React, { useState, useRef, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus, Target, ChevronDown, ChevronRight,
  X, Check, Trash2, Camera, ArrowLeft, Link2, Search, Sparkles, Upload,
} from 'lucide-react';
import { useWorkspaceData, BOOTSTRAP_QUERY_KEY } from '../data/useWorkspaceData';
import { fetchAuthJSON, API } from '../lib/apiClient';
import { useApp } from '../context/AppContext';
import { useWorkspacePersona } from '../hooks/useWorkspacePersona';
import { ORG_FULL_ACCESS_ROLES } from '../lib/workspaceRole';
import { useTerminology } from '../hooks/useTerminology';
import UserAvatar from './UserAvatar';
import ConfirmDialog from './ConfirmDialog';

// ── Helpers ───────────────────────────────────────────────────────────────────
function pColor(pct) {
  if (pct >= 80) return '#22C55E';
  if (pct >= 50) return '#F59E0B';
  return '#EF4444';
}
function sLabel(pct) {
  if (pct >= 80) return { label: 'On Track', color: 'text-dos-success', bg: 'bg-dos-success/10' };
  if (pct >= 40) return { label: 'At Risk',   color: 'text-dos-warning', bg: 'bg-dos-warning/10' };
  return              { label: 'Behind',      color: 'text-dos-danger',  bg: 'bg-dos-danger/10'  };
}

function Bar({ pct, h = 4 }) {
  return (
    <div className="w-full bg-dos-surface2 rounded-full overflow-hidden" style={{ height: h }}>
      <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: pColor(pct) }} />
    </div>
  );
}

// ── Doc upload constants ──────────────────────────────────────────────────────
const DOC_TYPES = [
  { ext: '.txt',  label: 'TXT' },
  { ext: '.md',   label: 'MD' },
  { ext: '.csv',  label: 'CSV' },
  { ext: '.xlsx', label: 'XLSX' },
  { ext: '.xls',  label: 'XLS' },
  { ext: '.docx', label: 'DOCX' },
  { ext: '.pdf',  label: 'PDF' },
];
const ACCEPT = DOC_TYPES.map((t) => t.ext).join(',');

// ── AI Suggest Modal ──────────────────────────────────────────────────────────
function AISuggestModal({ currentUserId, projectId, quarter, planTitle, onApply, onClose, currentPlanExists, members = [], stakeholders = [] }) {
  const [docText, setDocText] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [projectDocsLoading, setProjectDocsLoading] = useState(false);
  const [projectDocsHint, setProjectDocsHint] = useState('');
  const fileInputRef = useRef(null);
  const binaryFilesRef = useRef([]);

  function buildProjectDocText(files) {
    return (files || [])
      .filter((f) => ['prd', 'trd', 'architecture', 'strategy', 'brd'].includes(f.type))
      .map((f) => {
        const summary = String(f.summary || '').trim();
        if (summary) return [f.display_title, summary].filter(Boolean).join(': ');
        return [f.display_title || f.filename, `(${String(f.type || '').toUpperCase() || 'DOC'})`].filter(Boolean).join(' ');
      })
      .filter(Boolean)
      .join('\n');
  }

  async function loadProjectDocSummaries() {
    if (!projectId) return;
    setProjectDocsLoading(true);
    setProjectDocsHint('');
    try {
      const contentRes = await fetchAuthJSON(`${API}/project-content/${projectId}`);
      const files = contentRes?.files || [];
      const fromProject = buildProjectDocText(files);
      setDocText((prev) => {
        if (prev.trim()) return `${prev}\n\n--- From linked project docs ---\n${fromProject}`.trim();
        return fromProject || prev;
      });
      setProjectDocsHint(
        fromProject.trim()
          ? 'Included PRD/TRD (and related) summaries from Project Content.'
          : 'No PRD/TRD summaries in Project Content yet — upload in project settings or paste below.'
      );
    } catch {
      setProjectDocsHint('Could not load project content.');
    } finally {
      setProjectDocsLoading(false);
    }
  }

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;
    (async () => {
      setProjectDocsLoading(true);
      setProjectDocsHint('');
      try {
        const contentRes = await fetchAuthJSON(`${API}/project-content/${projectId}`);
        if (cancelled) return;
        const files = contentRes?.files || [];
        const fromProject = buildProjectDocText(files);
        setDocText((prev) => (prev.trim() ? prev : (fromProject || '')));
        setProjectDocsHint(
          fromProject.trim()
            ? 'Prefilled from Project Content (PRD/TRD summaries). You can edit or add uploads below.'
            : 'No PRD/TRD summaries in Project Content yet — upload there or paste text below.'
        );
      } catch {
        if (!cancelled) setProjectDocsHint('Could not load project content.');
      } finally {
        if (!cancelled) setProjectDocsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [projectId]);

  async function readFile(file) {
    const isBinary = ['xlsx', 'xls', 'docx', 'pdf'].some((ext) => file.name.toLowerCase().endsWith(ext));
    if (isBinary) {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve({ base64: e.target.result.split(',')[1], type: file.name.split('.').pop() });
        reader.readAsDataURL(file);
      });
    }
    const text = await file.text();
    return { text: text.slice(0, 12000) };
  }

  async function processFiles(files) {
    const results = [];
    for (const [idx, file] of files.entries()) {
      const data = await readFile(file);
      results.push({ id: `${Date.now()}_${idx}_${file.name}`, name: file.name, size: file.size, ...data });
    }
    setUploadedFiles((prev) => [...prev, ...results.map((r) => ({
      id: r.id,
      name: r.name,
      size: r.size,
      type: r.name.split('.').pop(),
    }))]);
    const texts = results.filter((r) => r.text).map((r) => `=== ${r.name} ===\n${r.text}`).join('\n\n');
    if (texts) setDocText((prev) => (prev ? `${prev}\n\n${texts}` : texts));
    const binaries = results
      .filter((r) => r.base64)
      .map((r) => ({ id: r.id, base64: r.base64, type: r.type }));
    if (binaries.length) binaryFilesRef.current = binaryFilesRef.current.concat(binaries);
  }

  function handleFileChange(e) {
    const files = Array.from(e.target.files || []);
    if (files.length) processFiles(files);
    e.target.value = '';
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) processFiles(files);
  }

  async function getSuggestions() {
    if (!docText.trim() && !uploadedFiles.length) return;
    setSuggesting(true);
    setError('');
    setSuggestion(null);
    try {
      const binaries = binaryFilesRef.current || [];
      const res = await fetchAuthJSON(`${API}/okr-planning/ai-suggest`, {
        method: 'POST',
        body: JSON.stringify({
          document_text: docText || undefined,
          document_files: binaries.length ? binaries : undefined,
          quarter: quarter || '1',
          project_id: projectId || undefined,
          owner_id: currentUserId,
          context_hint: planTitle ? `Current plan title: ${planTitle}` : undefined,
        }),
      });
      const objectives = Array.isArray(res?.suggestion?.objectives) ? res.suggestion.objectives : [];
      if (objectives.length) setSuggestion(res.suggestion);
      else setError(res?.message || 'No suggestions returned — try adding more content or pasting text.');
    } catch (e) {
      setError(e.message || 'AI suggest failed');
    } finally {
      setSuggesting(false);
    }
  }

  const canSuggest = docText.trim().length > 0 || uploadedFiles.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-dos-surface border border-dos-border rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-dos-border shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-dos-accent" />
            <h3 className="text-sm font-semibold text-dos-text">AI OKR Suggestion</h3>
            <span className="text-[10px] text-dos-muted">from your docs</span>
          </div>
          <button onClick={onClose} className="text-dos-muted hover:text-dos-text"><X size={14} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {projectId && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] text-dos-muted uppercase tracking-wider">Project docs</span>
                <button
                  type="button"
                  onClick={loadProjectDocSummaries}
                  disabled={projectDocsLoading}
                  className="text-[10px] px-2 py-1 rounded-md border border-dos-border text-dos-muted hover:text-dos-accent hover:border-dos-accent/40 disabled:opacity-50"
                >
                  {projectDocsLoading ? 'Loading…' : 'Reload from Project Content'}
                </button>
              </div>
              {projectDocsHint && (
                <p className="text-[10px] text-dos-muted leading-snug">{projectDocsHint}</p>
              )}
            </div>
          )}
          {/* Drag-and-drop upload zone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`relative flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl px-4 py-5 cursor-pointer transition-all ${
              dragging ? 'border-dos-accent bg-dos-accent/8' : 'border-dos-border hover:border-dos-accent/40 hover:bg-dos-surface2/60'
            }`}
          >
            <input ref={fileInputRef} type="file" accept={ACCEPT} multiple className="hidden" onChange={handleFileChange} />
            <Upload size={18} className={dragging ? 'text-dos-accent' : 'text-dos-muted'} />
            <div className="text-center">
              <div className="text-xs font-medium text-dos-text">Drop files or click to upload</div>
              <div className="text-[10px] text-dos-muted mt-0.5">PRD · TRD · OKR spreadsheet · planning doc</div>
              <div className="flex items-center justify-center gap-1 mt-1.5 flex-wrap">
                {DOC_TYPES.map((t) => (
                  <span key={t.ext} className="text-[9px] px-1.5 py-0.5 rounded bg-dos-surface2 border border-dos-border text-dos-muted font-mono">{t.label}</span>
                ))}
              </div>
            </div>
          </div>

          {uploadedFiles.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {uploadedFiles.map((f, i) => (
                <div key={f.id || i} className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-dos-accent/10 border border-dos-accent/20 text-dos-accent text-[10px]">
                  <span className="font-mono font-semibold uppercase">{f.type}</span>
                  <span className="text-dos-text/80 truncate max-w-[120px]">{f.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setUploadedFiles((prev) => prev.filter((x) => x.id !== f.id));
                      binaryFilesRef.current = (binaryFilesRef.current || []).filter((x) => x.id !== f.id);
                    }}
                    className="text-dos-muted hover:text-dos-danger ml-0.5"
                  >
                    <X size={9} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10px] text-dos-muted uppercase tracking-wider">Or paste text directly</label>
              {docText && <button onClick={() => setDocText('')} className="text-[10px] text-dos-muted hover:text-dos-danger">Clear</button>}
            </div>
            <textarea
              value={docText}
              onChange={(e) => setDocText(e.target.value)}
              placeholder="Paste your PRD, TRD, planning doc, or exported spreadsheet text here…"
              rows={5}
              className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-dos-text placeholder-dos-muted focus:outline-none focus:border-dos-accent/50 resize-none"
            />
            {docText && <div className="text-[9px] text-dos-muted mt-1 text-right">{docText.length.toLocaleString()} chars</div>}
          </div>

          {error && <div className="text-xs text-dos-danger bg-dos-danger/5 border border-dos-danger/20 rounded-lg px-3 py-2">{error}</div>}

          {suggestion && (
            <div className="border border-dos-accent/20 rounded-xl overflow-hidden">
              <div className="bg-dos-accent/5 px-3 py-2 text-[10px] font-semibold text-dos-accent flex items-center gap-1.5">
                <Sparkles size={10} /> {suggestion.plan_title}
              </div>
              <div className="divide-y divide-dos-border max-h-60 overflow-y-auto">
                {(suggestion.objectives || []).map((obj, i) => (
                  <div key={i} className="px-3 py-2.5">
                    <div className="text-xs font-medium text-dos-text mb-1.5">{obj.title}</div>
                    {(obj.key_results || []).map((kr, j) => {
                      // Resolve suggested_owner name to a member for display
                      const ownerName = kr.suggested_owner?.trim() || '';
                      const resolvedMember = ownerName
                        ? [...(stakeholders || [])].map((s) => members.find((m) => m.id === s.member_id)).filter(Boolean).find(
                            (m) => m.name.toLowerCase().includes(ownerName.toLowerCase()) || ownerName.toLowerCase().includes(m.name.toLowerCase().split(' ')[0])
                          )
                        : null;
                      const displayOwner = resolvedMember?.name || ownerName || null;
                      return (
                        <div key={j} className="text-[10px] text-dos-muted pl-3 flex items-start gap-1.5 mb-1">
                          <span className="text-dos-accent/60 shrink-0 mt-0.5">·</span>
                          <span className="flex-1">{kr.title}</span>
                          {kr.target_value && <span className="shrink-0 text-dos-muted/60 font-mono mr-2">{kr.target_value} {kr.unit}</span>}
                          {displayOwner && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-dos-surface2 border border-dos-border text-[9px] text-dos-muted font-medium">
                              {displayOwner}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="px-3 py-2 border-t border-dos-border bg-dos-surface2/40 text-[10px] text-dos-muted">
                Review and confirm — owners are pre-assigned and you can edit after applying.
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-dos-border shrink-0">
          <button onClick={onClose} className="px-3 py-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors">Cancel</button>
          {suggestion ? (
            <>
              <button onClick={() => setSuggestion(null)} className="px-3 py-1.5 text-xs text-dos-muted border border-dos-border rounded-lg hover:border-dos-muted transition-colors">
                Retry
              </button>
              <button
                onClick={() => onApply(suggestion)}
                className="px-4 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors"
              >
                {currentPlanExists ? 'Add to current plan' : 'Create plan'}
              </button>
            </>
          ) : (
            <button
              onClick={getSuggestions}
              disabled={!canSuggest || suggesting}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 disabled:opacity-50 transition-colors"
            >
              {suggesting ? (
                <><div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Generating…</>
              ) : (
                <><Sparkles size={12} /> Generate OKRs</>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Ticket Link Modal ─────────────────────────────────────────────────────────
// Full-screen modal so nothing gets clipped.
function LinkTicketModal({ allNodes, alreadyLinked, onLink, onClose }) {
  const [q, setQ] = useState('');
  const { T, TC } = useTerminology();
  const filtered = allNodes.filter((n) => {
    if (alreadyLinked.includes(n.id)) return false;
    if (!q.trim()) return true;
    const term = q.toLowerCase();
    return (n.title || '').toLowerCase().includes(term) || (n.ticket_id || '').toLowerCase().includes(term);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md bg-dos-surface border border-dos-border rounded-2xl shadow-2xl flex flex-col max-h-[70vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-dos-border shrink-0">
          <div className="flex items-center gap-2">
            <Link2 size={13} className="text-dos-accent" />
            <span className="text-sm font-semibold text-dos-text">Link a {T}</span>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-dos-surface2 text-dos-muted"><X size={13} /></button>
        </div>
        <div className="px-4 py-2.5 border-b border-dos-border shrink-0">
          <div className="flex items-center gap-2 bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2">
            <Search size={12} className="text-dos-muted shrink-0" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="flex-1 bg-transparent text-xs text-dos-text placeholder-dos-muted focus:outline-none"
              placeholder={`Search by title or ${T} ID…`}
            />
          </div>
        </div>
        <div className="overflow-y-auto flex-1">
          {filtered.length === 0 && (
            <div className="px-4 py-6 text-center text-xs text-dos-muted">
              {q ? `No ${T}s match your search.` : `All available ${T}s are already linked.`}
            </div>
          )}
          {filtered.map((n) => {
            const isDone = n.status === 'resolved' || n.workflow_status === 'done';
            const isBlocked = n.status === 'blocked';
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => { onLink(n.id); onClose(); }}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-dos-surface2 text-left transition-colors border-b border-dos-border/40 last:border-0"
              >
                <div className={`w-2 h-2 rounded-full shrink-0 ${isDone ? 'bg-dos-success' : isBlocked ? 'bg-dos-danger' : 'bg-dos-blue'}`} />
                <div className="flex-1 min-w-0">
                  <div className="text-xs text-dos-text truncate">{n.title}</div>
                  {n.ticket_id && <div className="text-[10px] text-dos-muted font-mono mt-0.5">{n.ticket_id}</div>}
                </div>
                <span className={`text-[9px] font-semibold uppercase shrink-0 ${isDone ? 'text-dos-success' : isBlocked ? 'text-dos-danger' : 'text-dos-muted'}`}>
                  {isDone ? 'Done' : isBlocked ? 'Blocked' : String(n.status || '').replace('_', ' ')}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── KR Row ────────────────────────────────────────────────────────────────────
// remainingWeight: the % (0-100) still unallocated in this objective (excluding this KR's own weight)
function KRRow({ kr, allNodes, members, objId, isLead, onUpdate, onRefetch, remainingWeight = 0, linkedItemsLabel = 'Linked tasks' }) {
  const [expanded, setExpanded]       = useState(false);
  const [showLink, setShowLink]       = useState(false);
  const [editField, setEditField]     = useState(null);
  const [editVal, setEditVal]         = useState('');
  const [showConfirm, setShowConfirm]       = useState(false);
  const [confirmVal, setConfirmVal]         = useState('');
  const [showMeasure, setShowMeasure]       = useState(false);
  const [measureVal, setMeasureVal]         = useState('');
  const { T } = useTerminology();

  const linked = allNodes.filter((n) => (kr.linked_node_ids || []).includes(n.id));

  // Use server-computed pct when available; fall back to live count
  const pct = kr.progress_pct != null
    ? kr.progress_pct
    : (linked.length > 0
      ? Math.round(linked.filter((n) => n.status === 'resolved' || n.workflow_status === 'done').length / linked.length * 100)
      : 0);
  const st = sLabel(pct);

  // Use dedicated link endpoints so AI relevance fires in background
  async function linkNode(nodeId) {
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
        body: JSON.stringify({ value: parseFloat(confirmVal) }),
      });
      setShowConfirm(false);
      setConfirmVal('');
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
    if (!editField) return;
    const u = {};
    if (editField === 'target_value') {
      u.target_value = parseFloat(editVal) || 0;
    } else if (editField === 'weight') {
      // Use dedicated weight endpoint so siblings are redistributed
      const currentPct = Math.round((kr.weight || 0) * 100);
      const maxPct = currentPct + remainingWeight;
      const clamped = Math.min(maxPct, Math.max(0, parseFloat(editVal) || 0));
      setEditField(null);
      try {
        await fetchAuthJSON(`${API}/okr-planning/key-results/${kr.id}/weight`, {
          method: 'PATCH',
          body: JSON.stringify({ weight: clamped / 100 }),
        });
        onRefetch?.();
      } catch (err) { console.error('[setWeight]', err); }
      return;
    } else if (editField === 'current_value_override') {
      u.current_value_override = parseFloat(editVal) || null;
    } else {
      u[editField] = editVal;
    }
    setEditField(null);
    await onUpdate(objId, kr.id, u);
  }

  return (
    <>
      <div className="border border-dos-border rounded-xl overflow-hidden">
        {/* Summary row */}
        <div
          className="flex items-center gap-3 px-4 py-3 hover:bg-dos-surface2/40 cursor-pointer transition-colors"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded
            ? <ChevronDown size={11} className="text-dos-muted shrink-0" />
            : <ChevronRight size={11} className="text-dos-muted shrink-0" />}

          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-dos-text truncate">{kr.title}</div>
            <div className="mt-1.5"><Bar pct={pct} /></div>
            {(kr.progress_mode === 'metric' || kr.progress_mode === 'hybrid') && (
              <div className="mt-1 space-y-0.5">
                <div className="flex items-center gap-1.5 text-[10px] text-dos-muted">
                  <span className="w-10 shrink-0">Effort</span>
                  <div className="w-[42%]"><Bar pct={kr.effort_pct ?? 0} h={3} /></div>
                  <span className="w-5 text-right">{kr.effort_pct ?? 0}%</span>
                </div>
                {kr.metric_pct != null ? (
                  <div className="flex items-center gap-1.5 text-[10px] text-dos-muted">
                    <span className="w-10 shrink-0">Metric</span>
                    <div className="w-[42%]"><Bar pct={kr.metric_pct} h={3} /></div>
                    <span className="w-5 text-right">{kr.metric_pct}%</span>
                  </div>
                ) : (
                  <div className="text-[10px] text-dos-muted/60 pl-11">
                    {(kr.effort_pct ?? 0) >= 100 ? 'Enter metric result to finalize' : 'Metric entered after tasks complete'}
                  </div>
                )}
              </div>
            )}
            {kr.pending_target_confirmation && !kr.target_confirmed && (
              <div className="mt-1 flex items-center gap-1 text-[10px] text-amber-400">
                <span>⚠</span><span>All tasks done — confirm metric</span>
              </div>
            )}
          </div>

          <div className={`px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${st.color} ${st.bg}`}>
            {st.label}
          </div>

          <div className="text-xs font-bold shrink-0" style={{ color: pColor(pct), minWidth: 32, textAlign: 'right' }}>
            {pct}%
          </div>

        </div>

        {/* Expanded detail */}
        {expanded && (
          <div className="border-t border-dos-border/50 bg-dos-surface2/20 px-4 py-4 space-y-4">

            {/* Lead edit bar */}
            {isLead && (
              <div className="flex items-center gap-3 flex-wrap text-[11px] text-dos-muted">
                {editField ? (
                  <div className="flex items-center gap-2">
                    <span className="capitalize">{editField.replace(/_/g, ' ')}:</span>
                    <input
                      autoFocus
                      className="w-20 bg-dos-surface border border-dos-accent/50 rounded px-2 py-0.5 text-xs text-dos-text focus:outline-none"
                      value={editVal}
                      onChange={(e) => setEditVal(e.target.value)}
                      onBlur={commitEdit}
                      onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(); if (e.key === 'Escape') setEditField(null); }}
                    />
                    <button onClick={commitEdit} className="text-dos-success"><Check size={11} /></button>
                    <button onClick={() => setEditField(null)} className="text-dos-danger"><X size={11} /></button>
                  </div>
                ) : (
                  <>
                    <button
                      onClick={() => kr.weight_locked
                        ? onUpdate(objId, kr.id, { weight_locked: false })
                        : startEdit('weight', Math.round((kr.weight || 0) * 100))
                      }
                      className="hover:text-dos-text"
                      title={kr.weight_locked ? 'Click to unlock' : 'Edit weight'}
                    >
                      {kr.weight_locked ? '🔒' : ''} Weight: {Math.round((kr.weight || 0) * 100)}%
                      {!kr.weight_locked && remainingWeight > 0 && <span className="ml-1 opacity-50">(+{remainingWeight}% free)</span>}
                    </button>
                    <span className="text-dos-border">·</span>
                    <button onClick={() => startEdit('target_value', kr.target_value)} className="hover:text-dos-text">
                      Target: {kr.target_value}
                    </button>
                    {!linked.length && (
                      <>
                        <span className="text-dos-border">·</span>
                        <button onClick={() => startEdit('current_value_override', kr.current_value ?? 0)} className="hover:text-dos-text">
                          Set value manually
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
            )}

            {/* AI classification */}
            {kr.causal_tightness != null && (
              <div className="text-[10px] text-dos-muted/70">
                ⚡ {kr.causal_tightness >= 0.7 ? 'Metric-driven' : kr.causal_tightness <= 0.3 ? 'Task-driven' : 'Balanced'} KR
                · {Math.round(kr.causal_tightness * 100)}% causal
                {kr.causal_rationale && <span className="ml-1 text-dos-muted/50">— {kr.causal_rationale}</span>}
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
                    className="text-[11px] text-dos-muted hover:text-dos-text flex items-center gap-1"
                  >
                    <Camera size={11} />
                    {kr.current_value != null ? `Update measurement (current: ${kr.current_value}${kr.target_unit ? ` ${kr.target_unit}` : ''})` : 'Record measurement'}
                  </button>
                )}
              </div>
            )}

            {/* Pending metric confirmation */}
            {kr.pending_target_confirmation && !kr.target_confirmed && (
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 space-y-2">
                <div className="text-[11px] text-amber-400 font-medium">⚠ All tasks resolved — enter the measured result to finalize this KR</div>
                {showConfirm ? (
                  <form onSubmit={handleConfirmTarget} className="flex items-center gap-2">
                    <input
                      autoFocus type="number" step="any"
                      value={confirmVal} onChange={(e) => setConfirmVal(e.target.value)}
                      placeholder="Measured value"
                      className="w-28 bg-dos-surface border border-dos-border rounded px-2 py-1 text-xs text-dos-text focus:outline-none focus:ring-1 focus:ring-amber-400"
                    />
                    {kr.target_unit && <span className="text-[11px] text-dos-muted">{kr.target_unit}</span>}
                    <button type="submit" className="px-2.5 py-1 bg-amber-500/20 text-amber-300 text-[11px] rounded hover:bg-amber-500/30">Confirm</button>
                    <button type="button" onClick={() => setShowConfirm(false)} className="text-dos-muted hover:text-dos-text"><X size={11} /></button>
                  </form>
                ) : (
                  <button type="button" onClick={() => setShowConfirm(true)} className="text-[11px] px-2.5 py-1 bg-amber-500/20 text-amber-300 rounded hover:bg-amber-500/30">
                    Enter result
                  </button>
                )}
              </div>
            )}

            {/* Linked tasks */}
            <div>
              <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-2 flex items-center gap-1.5">
                <Link2 size={10} />
                {linkedItemsLabel}
                {linked.length > 0 && (
                  <span className="font-normal normal-case opacity-60">
                    — {linked.filter((n) => n.status === 'resolved' || n.workflow_status === 'done').length}/{linked.length} done
                  </span>
                )}
              </div>

              {linked.length === 0 && (
                <p className="text-xs text-dos-muted italic">
                  No tickets linked yet. Link tickets from the Workspace to track progress automatically.
                </p>
              )}

              <div className="space-y-1.5">
                {linked.map((n) => {
                  const done     = n.status === 'resolved' || n.workflow_status === 'done';
                  const blocked  = n.status === 'blocked';
                  const relevance = kr.task_relevance?.[n.id];
                  return (
                    <div key={n.id} className="flex items-center gap-2.5 text-xs py-1 px-2 rounded-lg hover:bg-dos-surface2/60 transition-colors">
                      <div className={`w-2 h-2 rounded-full shrink-0 ${done ? 'bg-dos-success' : blocked ? 'bg-dos-danger' : 'bg-dos-blue'}`} />
                      <span className={`flex-1 truncate ${done ? 'line-through text-dos-muted' : 'text-dos-text'}`}>
                        {n.ticket_id && <span className="font-mono text-dos-muted mr-1.5 text-[10px]">{n.ticket_id}</span>}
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
                      <button
                        type="button"
                        onClick={() => unlinkNode(n.id)}
                        className="text-dos-muted hover:text-dos-danger transition-colors shrink-0"
                        title="Unlink"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowLink(true)}
                className="mt-2 flex items-center gap-1.5 text-xs text-dos-accent hover:text-dos-accent/80 font-medium transition-colors"
              >
                <Plus size={11} /> Link a {T}
              </button>
            </div>

            {/* Monthly snapshots */}
            {(kr.monthly_snapshots || []).length > 0 && (
              <div>
                <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-2">Monthly snapshots</div>
                <div className="flex items-center gap-6">
                  {[1, 2, 3].map((m) => {
                    const snap = (kr.monthly_snapshots || []).find((s) => s.month === m);
                    return (
                      <div key={m} className="text-center">
                        <div className="text-[10px] text-dos-muted">M{m}</div>
                        <div className="text-xs font-mono text-dos-text">{snap ? snap.value : '—'}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {showLink && (
        <LinkTicketModal
          allNodes={allNodes}
          alreadyLinked={kr.linked_node_ids || []}
          onLink={linkNode}
          onClose={() => setShowLink(false)}
        />
      )}
    </>
  );
}

// ── Objective block ───────────────────────────────────────────────────────────
function ObjBlock({ obj, allNodes, members, isLead, canAddKR, onAddKR, onDeleteObj, onRefetch, linkedItemsLabel = 'Linked tasks', memberId = null }) {
  const [collapsed, setCollapsed] = useState(false);
  const [addingKR, setAddingKR]   = useState(false);
  const [newTitle, setNewTitle]   = useState('');
  const [newKRMode, setNewKRMode] = useState('completion');

  const score = obj.weighted_score || 0;
  const st    = sLabel(score);

  // Total weight allocated across all KRs in this objective
  const totalAllocatedPct = Math.round((obj.key_results || []).reduce((s, kr) => s + (kr.weight || 0), 0) * 100);
  const overAllocated = totalAllocatedPct > 100;

  async function handleAddKR() {
    if (!newTitle.trim()) return;
    // Auto-balance: spread remaining weight evenly across new + existing KRs
    const existing = obj.key_results || [];
    const totalExisting = existing.length + 1;
    const autoWeight = Math.max(0.05, parseFloat((1 / totalExisting).toFixed(2)));
    const rebalanced = existing.map((kr) => ({ ...kr, weight: autoWeight }));
    const newKR = {
      id: `kr_${Date.now()}`,
      title: newTitle.trim(),
      target_value: 1, baseline: 0, unit: 'tasks',
      weight: autoWeight,
      weight_locked: false,
      linked_node_ids: [], monthly_snapshots: [],
      dri_id: memberId || null, due_date: null, current_value_override: null,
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
    setNewTitle('');
    setNewKRMode('completion');
    setAddingKR(false);
    await onAddKR(obj.id, [...rebalanced, newKR]);
  }

  async function handleUpdateKR(objId, krId, fields) {
    await onAddKR(objId, obj.key_results.map((kr) => kr.id === krId ? { ...kr, ...fields } : kr));
  }

  return (
    <div className="border border-dos-border rounded-2xl overflow-hidden">
      {/* Objective header */}
      <div
        className="flex items-center justify-between px-4 py-3 bg-dos-surface2/30 cursor-pointer hover:bg-dos-surface2/60 transition-colors"
        onClick={() => setCollapsed((v) => !v)}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {collapsed ? <ChevronRight size={12} className="text-dos-muted shrink-0" /> : <ChevronDown size={12} className="text-dos-muted shrink-0" />}
          <Target size={12} className="text-dos-accent shrink-0" />
          <span className="text-xs font-semibold text-dos-text truncate">{obj.title}</span>
          {obj.category && (
            <span className="text-[10px] text-dos-muted bg-dos-surface2 border border-dos-border px-1.5 py-0.5 rounded shrink-0">
              {obj.category}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0 ml-3">
          <span className="text-sm font-bold" style={{ color: pColor(score) }}>{score}%</span>
          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${st.color} ${st.bg}`}>{st.label}</span>
          {isLead && (
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${overAllocated ? 'text-dos-danger bg-dos-danger/10' : totalAllocatedPct === 100 ? 'text-dos-success bg-dos-success/10' : 'text-dos-muted bg-dos-surface2'}`}>
              {totalAllocatedPct}%
            </span>
          )}
          {isLead && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onDeleteObj(obj.id); }}
              className="p-1 rounded-md hover:bg-dos-danger/10 text-dos-muted hover:text-dos-danger transition-colors"
            >
              <Trash2 size={11} />
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="px-4 py-3 space-y-2.5">
          {(obj.key_results || []).length === 0 && !addingKR && (
            <p className="text-xs text-dos-muted italic py-1">No key results yet. Add one below.</p>
          )}
          {(obj.key_results || []).map((kr) => {
            const otherPct = Math.round((obj.key_results || []).filter((k) => k.id !== kr.id).reduce((s, k) => s + (k.weight || 0), 0) * 100);
            const remainingWeight = Math.max(0, 100 - otherPct);
            return (
              <KRRow
                key={kr.id}
                kr={kr}
                allNodes={allNodes}
                members={members}
                objId={obj.id}
                isLead={isLead}
                onUpdate={handleUpdateKR}
                onRefetch={onRefetch}
                remainingWeight={remainingWeight}
                linkedItemsLabel={linkedItemsLabel}
              />
            );
          })}

          {(isLead || canAddKR) && (
            addingKR ? (
              <div className="flex items-center gap-2 pt-1">
                <select
                  value={newKRMode}
                  onChange={(e) => setNewKRMode(e.target.value)}
                  className="bg-dos-surface2 border border-dos-border rounded px-1.5 py-2 text-[11px] text-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent shrink-0"
                  title="Progress mode"
                >
                  <option value="completion">By Tasks</option>
                  <option value="metric">By Metric</option>
                  <option value="hybrid">Hybrid</option>
                </select>
                <input
                  autoFocus
                  className="flex-1 bg-dos-surface2 border border-dos-accent/40 rounded-lg px-3 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
                  placeholder="Key result title…"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAddKR(); if (e.key === 'Escape') setAddingKR(false); }}
                />
                <button type="button" onClick={handleAddKR} className="p-1.5 rounded-lg bg-dos-accent/10 text-dos-accent hover:bg-dos-accent/20">
                  <Check size={12} />
                </button>
                <button type="button" onClick={() => setAddingKR(false)} className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted">
                  <X size={12} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAddingKR(true)}
                className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors pt-1"
              >
                <Plus size={12} /> Add key result
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

// ── Create Plan Modal ─────────────────────────────────────────────────────────
function CreatePlanModal({ projectId, projectName, currentUserId, onClose, onCreated }) {
  const [title, setTitle] = useState(() => (projectName || String(projectId || '')).trim());
  const [quarter, setQuarter] = useState('Q2');
  const [year, setYear]       = useState(new Date().getFullYear());
  const [saving, setSaving]   = useState(false);

  async function submit(e) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const res = await fetchAuthJSON(`${API}/okr-planning`, {
        method: 'POST',
        body: JSON.stringify({ title: trimmed, quarter, year, scope: 'team', project_id: projectId, created_by: currentUserId }),
      });
      onCreated(res.plan);
    } finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-dos-surface border border-dos-border rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-dos-border">
          <h3 className="text-sm font-semibold text-dos-text">New OKR Plan</h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-dos-surface2 text-dos-muted"><X size={13} /></button>
        </div>
        <form onSubmit={submit} className="p-5 space-y-4">
          <div>
            <label htmlFor="okr-create-plan-title" className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Plan name</label>
            <input
              id="okr-create-plan-title"
              autoFocus
              required
              className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2.5 text-sm text-dos-text placeholder:text-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
              placeholder="Name this OKR plan"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Quarter</label>
              <select className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none" value={quarter} onChange={(e) => setQuarter(e.target.value)}>
                {['Q1','Q2','Q3','Q4'].map((q) => <option key={q}>{q}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1">Year</label>
              <input type="number" min="2024" max="2030" className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-2.5 py-2 text-xs text-dos-text focus:outline-none" value={year} onChange={(e) => setYear(parseInt(e.target.value, 10))} />
            </div>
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

// ── People list view ──────────────────────────────────────────────────────────
function PeopleList({ stakeholders, members, plan, onSelect, isLead, onNewPlan, onSnapshot, onAISuggest, plans, selectedPlanId, setSelectedPlanId, onDeletePlan }) {
  // Collect contributors (exclude CEO-level super_admin from the contributor grid)
  const contributors = stakeholders
    .map((s) => ({ ...s, member: members.find((m) => m.id === s.member_id) }))
    .filter((s) => s.member && s.member.role_type !== 'ceo');

  // Per-person KR stats derived from plan
  function personStats(memberId) {
    if (!plan) return { krCount: 0, score: 0 };
    let krCount = 0, totalPct = 0;
    (plan.objectives || []).forEach((obj) => {
      (obj.key_results || []).forEach((kr) => {
        if (kr.dri_id === memberId) { krCount++; totalPct += (kr.progress_pct || 0); }
      });
    });
    return { krCount, score: krCount ? Math.round(totalPct / krCount) : 0 };
  }

  return (
    <div className="space-y-5">
      {/* Plan selector + actions */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {plans.map((p) => {
            const selected = selectedPlanId === p.id;
            const showDel = isLead && onDeletePlan;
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
                  className={`py-1.5 text-xs font-medium whitespace-nowrap text-left max-w-[14rem] truncate ${showDel ? 'pl-3 pr-1 rounded-l-md' : 'px-3 rounded-lg'} ${selected ? 'text-dos-accent' : 'text-dos-muted hover:text-dos-text'}`}
                >
                  {p.title}
                </button>
                {showDel && (
                  <button
                    type="button"
                    aria-label={`Delete plan: ${p.title}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onDeletePlan(p.id);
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
        {isLead && (
          <div className="flex items-center gap-2 shrink-0">
            {plan && (
              <button
                onClick={onSnapshot}
                className="flex items-center gap-1.5 px-3 py-1.5 border border-dos-border rounded-lg text-xs text-dos-muted hover:text-dos-text hover:border-dos-accent/40 transition-colors"
              >
                <Camera size={12} /> Snapshot
              </button>
            )}
            <button
              onClick={onAISuggest}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-dos-accent/40 bg-dos-accent/10 text-dos-accent rounded-lg text-xs font-medium hover:bg-dos-accent/20 transition-colors"
            >
              <Sparkles size={12} /> AI Suggest
            </button>
            <button
              onClick={onNewPlan}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors"
            >
              <Plus size={12} /> New Plan
            </button>
          </div>
        )}
      </div>

      {/* Plan summary (lead sees everyone's score) */}
      {plan && isLead && (
        <div className="flex items-center gap-4 p-4 bg-dos-surface border border-dos-border rounded-xl">
          <div className="text-center shrink-0">
            <div className="text-xl font-bold" style={{ color: pColor(plan.objectives?.reduce((s, o) => s + (o.weighted_score || 0), 0) / Math.max(1, plan.objectives?.length || 1)) }}>
              {plan.objectives?.length
                ? Math.round(plan.objectives.reduce((s, o) => s + (o.weighted_score || 0), 0) / plan.objectives.length)
                : 0}%
            </div>
            <div className="text-[10px] text-dos-muted mt-0.5 uppercase tracking-wider">Overall</div>
          </div>
          <div className="w-px h-8 bg-dos-border shrink-0" />
          <div className="text-xs text-dos-muted flex-1">
            {plan.objectives?.length || 0} objectives · {plan.objectives?.reduce((s, o) => s + (o.key_results?.length || 0), 0) || 0} key results
          </div>
        </div>
      )}

      {/* No plan yet */}
      {!plan && (
        <div className="text-center py-10">
          <Target size={32} className="text-dos-muted opacity-30 mx-auto mb-3" />
          <div className="text-sm font-medium text-dos-text mb-1">No OKR plan yet</div>
          {isLead
            ? <div className="text-xs text-dos-muted">Create a plan to assign objectives and key results to the team.</div>
            : <div className="text-xs text-dos-muted">The project lead hasn't set up an OKR plan for this project yet.</div>}
        </div>
      )}

      {/* Stakeholder grid */}
      {contributors.length > 0 && (
        <div>
          <div className="text-[10px] uppercase tracking-wider text-dos-muted font-semibold mb-3">
            {plan ? 'Click a person to view their OKRs' : 'Contributors'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {contributors.map((s) => {
              const stats   = personStats(s.member_id);
              const isOwner = ['owner', 'technical_lead', 'product_manager'].includes(s.role);
              return (
                <button
                  key={s.member_id}
                  type="button"
                  onClick={() => plan && onSelect(s.member_id)}
                  className={`text-left p-4 rounded-xl border transition-all group ${plan ? 'hover:border-dos-accent/40 hover:bg-dos-surface2/60 cursor-pointer' : 'cursor-default opacity-70'} border-dos-border bg-dos-surface`}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <UserAvatar userId={s.member.id} name={s.member.name} size={32} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-dos-text truncate">{s.member.name}</div>
                      <div className="text-[10px] text-dos-muted truncate">{s.member.job_title || s.member.role_type}</div>
                    </div>
                    {isOwner && (
                      <span className="ml-auto text-[9px] font-bold uppercase text-dos-accent bg-dos-accent/10 border border-dos-accent/20 px-1.5 py-0.5 rounded shrink-0">
                        Lead
                      </span>
                    )}
                  </div>
                  {plan ? (
                    stats.krCount > 0 ? (
                      <div className="space-y-1.5">
                        <Bar pct={stats.score} h={5} />
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-dos-muted">{stats.krCount} key result{stats.krCount !== 1 ? 's' : ''}</span>
                          <span className="font-bold" style={{ color: pColor(stats.score) }}>{stats.score}%</span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-dos-muted italic">No KRs assigned yet</div>
                    )
                  ) : (
                    <div className="text-[10px] text-dos-muted capitalize">{s.role?.replace('_', ' ')}</div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Member OKR view ───────────────────────────────────────────────────────────
function MemberOKRView({ member, plan, plans = [], selectedPlanId, setSelectedPlanId, allNodes, members, isLead, onAddKR, onDeleteObj, onAddObj, onBack, onAISuggest, onDeletePlan, onRefetch, linkedItemsLabel = 'Linked tasks' }) {
  const [addingObj, setAddingObj]   = useState(false);
  const [newObjTitle, setNewObjTitle]     = useState('');
  const [newObjCategory, setNewObjCategory] = useState('');

  // Always filter to objectives that have at least one KR assigned to this member,
  // or empty objectives (so the owner can assign KRs to them).
  // This prevents other members' objectives from leaking into the viewed person's page.
  const visibleObjs = (plan?.objectives || []).filter((obj) =>
    (obj.key_results || []).length === 0 ||
    (obj.key_results || []).some((kr) => kr.dri_id === member.id)
  );

  // Always show only this member's KRs within each objective — even for the lead.
  // This keeps each person's view clean and separated.
  function getKRsForObj(obj) {
    return (obj.key_results || []).filter((kr) => kr.dri_id === member.id);
  }

  async function handleAddObj() {
    if (!newObjTitle.trim()) return;
    if (!plan && !isLead) return;
    const newObj = {
      id: `obj_${Date.now()}`,
      title: newObjTitle.trim(),
      category: newObjCategory || '',
      key_results: [],
    };
    setNewObjTitle(''); setNewObjCategory(''); setAddingObj(false);
    await onAddObj([...(plan?.objectives || []), newObj]);
  }

  const memberKRCount = (plan?.objectives || []).reduce((s, o) =>
    s + (o.key_results || []).filter((kr) => kr.dri_id === member.id).length, 0);

  const memberScore = memberKRCount
    ? Math.round(
        (plan?.objectives || []).reduce((s, o) =>
          s + (o.key_results || []).filter((kr) => kr.dri_id === member.id).reduce((ss, kr) => ss + (kr.progress_pct || 0), 0), 0)
        / memberKRCount
      )
    : 0;

  return (
    <div className="space-y-5">
      {/* Header — lead gets back button; contributor gets plan selector */}
      {isLead ? (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors"
          >
            <ArrowLeft size={12} /> Back
          </button>
          <div className="w-px h-4 bg-dos-border" />
          <div className="flex items-center gap-2.5">
            <UserAvatar userId={member.id} name={member.name} size={28} />
            <div>
              <div className="text-sm font-semibold text-dos-text">{member.name}</div>
              <div className="text-[10px] text-dos-muted">{member.job_title || member.role_type} · {plan?.title}</div>
            </div>
          </div>
          {memberKRCount > 0 && (
            <div className="ml-auto flex items-center gap-2 shrink-0">
              <span className="text-[10px] text-dos-muted">{memberKRCount} KR{memberKRCount !== 1 ? 's' : ''}</span>
              <span className="text-sm font-bold" style={{ color: pColor(memberScore) }}>{memberScore}%</span>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Target size={13} className="text-dos-accent" />
              <span className="text-sm font-semibold text-dos-text">Your OKRs</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {memberKRCount > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-dos-muted">{memberKRCount} KR{memberKRCount !== 1 ? 's' : ''}</span>
                  <span className="text-sm font-bold" style={{ color: pColor(memberScore) }}>{memberScore}%</span>
                </div>
              )}
              {onAISuggest && (
                <button
                  type="button"
                  onClick={onAISuggest}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 border border-dos-accent/40 bg-dos-accent/10 text-dos-accent rounded-lg text-xs font-medium hover:bg-dos-accent/20 transition-colors"
                >
                  <Sparkles size={11} /> AI Suggest
                </button>
              )}
            </div>
          </div>
          {/* Plan tabs for contributors — switch between plans for this project */}
          {plans.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {plans.map((p) => {
                const selected = selectedPlanId === p.id;
                const showDel = !!onDeletePlan;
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
                      className={`py-1.5 text-xs font-medium whitespace-nowrap text-left max-w-[14rem] truncate ${showDel ? 'pl-3 pr-1 rounded-l-md' : 'px-3 rounded-lg'} ${selected ? 'text-dos-accent' : 'text-dos-muted hover:text-dos-text'}`}
                    >
                      {p.title}
                    </button>
                    {showDel && (
                      <button
                        type="button"
                        aria-label={`Delete plan: ${p.title}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onDeletePlan(p.id);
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
          {plans.length === 1 && plan && (
            <div className="flex items-center gap-2 flex-wrap">
              <div className="text-[10px] text-dos-muted">{plan.title}</div>
              {onDeletePlan && (
                <button
                  type="button"
                  aria-label={`Delete plan: ${plan.title}`}
                  onClick={() => onDeletePlan(plan.id)}
                  className="p-1 rounded-md text-dos-muted hover:text-dos-danger hover:bg-dos-danger/10 transition-colors"
                >
                  <X size={13} strokeWidth={2} />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Objectives */}
      {visibleObjs.length === 0 && (
        <div className="card text-center py-10">
          <div className="text-xs text-dos-muted max-w-md mx-auto leading-relaxed">
            {!plan && !isLead && (
              <>No OKR plan for this project yet. Your lead will add objectives you can own.</>
            )}
            {!plan && isLead && (
              <>No OKR plan yet. Add an objective below to create the plan, or use AI Suggest.</>
            )}
            {plan && (
              <>No objectives yet. Add one below or use AI Suggest.</>
            )}
          </div>
        </div>
      )}

      {visibleObjs.map((obj) => {
        const filteredObj = { ...obj, key_results: getKRsForObj(obj) };
        return (
          <ObjBlock
            key={obj.id}
            obj={filteredObj}
            allNodes={allNodes}
            members={members}
            isLead={isLead}
            canAddKR={!isLead}
            onAddKR={onAddKR}
            onDeleteObj={onDeleteObj}
            onRefetch={onRefetch}
            linkedItemsLabel={linkedItemsLabel}
            memberId={member.id}
          />
        );
      })}

      {/* Add objective — leads may create first objective without a plan; contributors need a plan */}
      {(plan || isLead) && (
        addingObj ? (
          <div className="border border-dos-accent/40 rounded-2xl p-4 space-y-3">
            <input
              autoFocus
              className="w-full bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2.5 text-sm text-dos-text placeholder-dos-muted focus:outline-none focus:ring-1 focus:ring-dos-accent"
              placeholder="Objective title…"
              value={newObjTitle} onChange={(e) => setNewObjTitle(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAddObj(); if (e.key === 'Escape') setAddingObj(false); }}
            />
            <div className="flex items-center gap-2">
              <input
                className="flex-1 bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-xs text-dos-text placeholder-dos-muted focus:outline-none"
                placeholder="Category (optional)"
                value={newObjCategory} onChange={(e) => setNewObjCategory(e.target.value)}
              />
              <button type="button" onClick={handleAddObj} disabled={!newObjTitle.trim()} className="px-4 py-2 bg-dos-accent text-white rounded-lg text-xs font-medium disabled:opacity-50">Add</button>
              <button type="button" onClick={() => setAddingObj(false)} className="px-3 py-2 text-xs text-dos-muted hover:text-dos-text">Cancel</button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAddingObj(true)} className="flex items-center gap-2 text-sm text-dos-muted hover:text-dos-text transition-colors py-1">
            <Plus size={14} /> Add Objective
          </button>
        )
      )}
    </div>
  );
}

// ── Root component ────────────────────────────────────────────────────────────
export default function ProjectOKRTab({ project }) {
  const qc = useQueryClient();
  const { currentUserId } = useApp();
  const { data: bootstrap } = useWorkspaceData();
  const { workspaceRole } = useWorkspacePersona();

  const members  = bootstrap?.team_members || [];
  const allNodes = bootstrap?.tasks        || [];

  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [selectedMemberId, setSelectedMemberId] = useState(null);
  const [showCreateModal, setShowCreateModal]   = useState(false);
  const [showAISuggest, setShowAISuggest]       = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft]     = useState('');
  const [deletePlanDialog, setDeletePlanDialog] = useState(null); // { id, title } | null
  const [deletePlanLoading, setDeletePlanLoading] = useState(false);
  const [deletePlanError, setDeletePlanError] = useState('');

  // Only the owner of THIS project (or CEO) can see everyone's OKRs and manage plans.
  // Team leads, PMs, and all other members who are NOT the project owner see only their own OKRs.
  const isLead = ORG_FULL_ACCESS_ROLES.includes(workspaceRole) || project?.owner_id === currentUserId;

  // ── Fetch plans for this project ────────────────────────────────────────────
  const { data: plansData, refetch } = useQuery({
    queryKey: ['okr-plans-project', project?.id],
    queryFn: () => fetchAuthJSON(`${API}/okr-planning?project_id=${project.id}`),
    enabled: !!project?.id,
    staleTime: 15_000,
  });

  const plans           = plansData?.plans || [];
  const effectivePlanId = selectedPlanId || plans[0]?.id || null;
  const plan            = plans.find((p) => p.id === effectivePlanId) || null;

  // ── Linkable tasks: this project's tasks + contributor's own external tasks ─
  const projectNodeIds = new Set([
    ...(project?.node_ids || []),
    ...(project?.tasks || []).map((n) => n.id),
  ]);
  const projectNodes     = allNodes.filter((n) => projectNodeIds.has(n.id));
  const myExternalNodes  = isLead ? [] : allNodes.filter((n) => n.owner_id === currentUserId && !projectNodeIds.has(n.id));
  const linkableNodes    = [...projectNodes, ...myExternalNodes];

  // ── Mutations ───────────────────────────────────────────────────────────────
  async function savePlan(updates) {
    if (!effectivePlanId) return;
    await fetchAuthJSON(`${API}/okr-planning/${effectivePlanId}`, {
      method: 'PUT', body: JSON.stringify(updates),
    });
    refetch();
    qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
  }

  async function updateObjectiveKRs(objId, updatedKRs) {
    if (!plan) return;
    await savePlan({ objectives: plan.objectives.map((o) => o.id === objId ? { ...o, key_results: updatedKRs } : o) });
  }

  async function deleteObjective(objId) {
    if (!plan) return;
    await savePlan({ objectives: plan.objectives.filter((o) => o.id !== objId) });
  }

  async function addObjectives(updatedObjectives) {
    if (effectivePlanId) {
      await savePlan({ objectives: updatedObjectives });
      return;
    }
    const now = new Date();
    const quarter = `Q${Math.floor(now.getMonth() / 3) + 1}`;
    const year = now.getFullYear();
    const res = await fetchAuthJSON(`${API}/okr-planning`, {
      method: 'POST',
      body: JSON.stringify({
        title: `${project?.name || ''} OKR Plan`.trim() || 'OKR Plan',
        quarter,
        year,
        scope: 'team',
        project_id: project?.id,
        created_by: currentUserId,
        owner_id: currentUserId,
      }),
    });
    const newPlanId = res.plan?.id;
    if (newPlanId) {
      await fetchAuthJSON(`${API}/okr-planning/${newPlanId}`, {
        method: 'PUT',
        body: JSON.stringify({ objectives: updatedObjectives }),
      });
      setSelectedPlanId(newPlanId);
      refetch();
      qc.invalidateQueries({ queryKey: [BOOTSTRAP_QUERY_KEY] });
    }
  }

  async function captureSnapshot() {
    if (!effectivePlanId) return;
    const month = new Date().getMonth() % 3 + 1;
    await fetchAuthJSON(`${API}/okr-planning/${effectivePlanId}/snapshot`, {
      method: 'POST', body: JSON.stringify({ month }),
    });
    refetch();
  }

  function openDeletePlanConfirm(planId) {
    if (!planId) return;
    const p = plans.find((x) => x.id === planId);
    setDeletePlanDialog({ id: planId, title: p?.title || 'OKR plan' });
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

  async function applyAISuggestion(suggestion) {
    // Build a name → member ID lookup from project stakeholders
    const stakeholderMembers = (project?.stakeholders || [])
      .map((s) => members.find((m) => m.id === s.member_id))
      .filter(Boolean);

    function resolveDriId(suggestedOwner) {
      if (!suggestedOwner || !suggestedOwner.trim()) return null;
      const lc = suggestedOwner.toLowerCase().trim();
      // Try exact name match first, then partial first-name match, then job title/role
      return (
        stakeholderMembers.find((m) => m.name.toLowerCase() === lc)?.id ||
        stakeholderMembers.find((m) => m.name.toLowerCase().includes(lc) || lc.includes(m.name.toLowerCase().split(' ')[0]))?.id ||
        stakeholderMembers.find((m) => (m.job_title || '').toLowerCase().includes(lc) || (m.role_type || '').toLowerCase().includes(lc))?.id ||
        null
      );
    }

    const ts = Date.now();
    const newObjectives = (suggestion.objectives || []).map((obj, i) => ({
      id: `obj_ai_${ts}_${i}`,
      title: obj.title,
      category: obj.category || 'General',
      key_results: (obj.key_results || []).map((kr, j) => ({
        id: `kr_ai_${ts}_${i}_${j}`,
        title: kr.title,
        target_value: kr.target_value || 100,
        unit: kr.unit || 'percent',
        weight: kr.weight || 0.5,
        dri_id: resolveDriId(kr.suggested_owner),
        linked_node_ids: [],
        monthly_snapshots: [],
      })),
    }));
    if (plan) {
      await savePlan({ objectives: [...(plan.objectives || []), ...newObjectives] });
    } else {
      // Create a new plan then add objectives (plan is null here)
      const now = new Date();
      const quarter = `Q${Math.floor(now.getMonth() / 3) + 1}`;
      const year = now.getFullYear();
      const res = await fetchAuthJSON(`${API}/okr-planning`, {
        method: 'POST',
        body: JSON.stringify({
          title: suggestion.plan_title || `${project?.name || ''} OKR Plan`,
          quarter, year, scope: 'team',
          project_id: project?.id,
          created_by: currentUserId,
          owner_id: currentUserId,
        }),
      });
      const newPlanId = res.plan?.id;
      if (newPlanId) {
        await fetchAuthJSON(`${API}/okr-planning/${newPlanId}`, {
          method: 'PUT',
          body: JSON.stringify({ objectives: newObjectives }),
        });
        setSelectedPlanId(newPlanId);
      }
    }
    setShowAISuggest(false);
    refetch();
  }

  // ── Derived configurable labels ─────────────────────────────────────────────
  const linkedItemsLabel = plan?.linked_items_label || 'Linked tasks';
  // Default: "{project name} OKR Planning"; customisable by leads
  const sectionTitle = plan?.section_label || `${project?.name || ''} OKR Planning`.trim();

  async function commitTitleEdit() {
    if (!titleDraft.trim() || !effectivePlanId) { setEditingTitle(false); return; }
    await savePlan({ section_label: titleDraft.trim() });
    setEditingTitle(false);
  }

  // ── Route between views ─────────────────────────────────────────────────────
  const stakeholders = project?.stakeholders || [];

  // Contributors go straight into their own view
  const viewMemberId = isLead ? selectedMemberId : currentUserId;
  const viewMember   = viewMemberId ? members.find((m) => m.id === viewMemberId) : null;

  return (
    <div className="space-y-4">
      {/* Section title — auto-generated as "{project name} OKR Planning"; editable by leads */}
      <div className="flex items-center gap-2">
        {isLead && editingTitle ? (
          <div className="flex items-center gap-2 flex-1">
            <input
              autoFocus
              className="flex-1 bg-dos-surface2 border border-dos-accent/50 rounded-lg px-3 py-1.5 text-sm font-semibold text-dos-text focus:outline-none"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitleEdit}
              onKeyDown={(e) => { if (e.key === 'Enter') commitTitleEdit(); if (e.key === 'Escape') setEditingTitle(false); }}
            />
            <button onClick={commitTitleEdit} className="text-dos-success p-1"><Check size={12} /></button>
            <button onClick={() => setEditingTitle(false)} className="text-dos-danger p-1"><X size={12} /></button>
          </div>
        ) : (
          <div className="flex items-center gap-2 group">
            <Target size={14} className="text-dos-accent shrink-0" />
            <h2
              className={`text-sm font-semibold text-dos-text ${isLead ? 'cursor-pointer hover:text-dos-accent transition-colors' : ''}`}
              onClick={isLead ? () => { setEditingTitle(true); setTitleDraft(sectionTitle); } : undefined}
              title={isLead ? 'Click to rename' : undefined}
            >
              {sectionTitle}
            </h2>
            {isLead && (
              <span className="text-[10px] text-dos-muted opacity-0 group-hover:opacity-50 transition-opacity select-none">✎</span>
            )}
          </div>
        )}
      </div>

      {viewMember ? (
        <MemberOKRView
          member={viewMember}
          plan={plan}
          plans={plans}
          selectedPlanId={effectivePlanId}
          setSelectedPlanId={setSelectedPlanId}
          allNodes={linkableNodes}
          members={members}
          isLead={isLead}
          onAddKR={updateObjectiveKRs}
          onDeleteObj={deleteObjective}
          onAddObj={addObjectives}
          onBack={() => setSelectedMemberId(null)}
          onAISuggest={() => setShowAISuggest(true)}
          onDeletePlan={isLead ? openDeletePlanConfirm : undefined}
          onRefetch={refetch}
          linkedItemsLabel={linkedItemsLabel}
        />
      ) : (
        <PeopleList
          stakeholders={stakeholders}
          members={members}
          plan={plan}
          plans={plans}
          selectedPlanId={effectivePlanId}
          setSelectedPlanId={setSelectedPlanId}
          isLead={isLead}
          onSelect={(id) => setSelectedMemberId(id)}
          onNewPlan={() => setShowCreateModal(true)}
          onAISuggest={() => setShowAISuggest(true)}
          onSnapshot={captureSnapshot}
          onDeletePlan={isLead ? openDeletePlanConfirm : undefined}
        />
      )}

      <ConfirmDialog
        open={!!deletePlanDialog}
        onClose={() => { if (!deletePlanLoading) setDeletePlanDialog(null); }}
        onConfirm={executeDeletePlan}
        title="Delete OKR plan?"
        description={
          deletePlanDialog
            ? `All objectives and key results in “${deletePlanDialog.title}” will be permanently removed. This cannot be undone.`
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
          projectId={project.id}
          projectName={project.name}
          currentUserId={currentUserId}
          onClose={() => setShowCreateModal(false)}
          onCreated={(p) => { setShowCreateModal(false); setSelectedPlanId(p.id); refetch(); }}
        />
      )}

      {showAISuggest && (
        <AISuggestModal
          currentUserId={currentUserId}
          projectId={project?.id}
          quarter={plan?.quarter?.replace('Q', '') || '2'}
          planTitle={plan?.title}
          currentPlanExists={!!plan}
          members={members}
          stakeholders={project?.stakeholders || []}
          onApply={applyAISuggestion}
          onClose={() => setShowAISuggest(false)}
        />
      )}
    </div>
  );
}
