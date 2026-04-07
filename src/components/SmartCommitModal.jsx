// ============================================================================
// SmartCommitModal — Old-Lovable-style shell + current-version intelligence
// Tabs: Flow | People | Attach
// ============================================================================
import React, { useState, useMemo, useEffect } from 'react';
import { X, ArrowRight, Trash2, Plus, CheckCircle, AlertCircle, ChevronDown, ChevronUp, Info } from 'lucide-react';

// ── Visual palette matching ExecutionMap node types ──────────────────────────
const CHIP_STYLE = {
  task:          { bg: 'rgba(59,130,246,0.12)',  border: 'rgba(59,130,246,0.35)',  text: '#93C5FD', label: 'Task' },
  dependency:    { bg: 'rgba(20,184,166,0.12)',  border: 'rgba(20,184,166,0.35)',  text: '#5EEAD4', label: 'Dep' },
  approval_need: { bg: 'rgba(245,158,11,0.12)',  border: 'rgba(245,158,11,0.35)',  text: '#FCD34D', label: 'Approval' },
};

const REL_STYLE = {
  precedes: { bg: 'rgba(59,130,246,0.12)',  text: '#93C5FD',  border: 'rgba(59,130,246,0.3)' },
  gates:    { bg: 'rgba(245,158,11,0.12)',  text: '#FCD34D',  border: 'rgba(245,158,11,0.3)' },
  blocks:   { bg: 'rgba(239,68,68,0.12)',   text: '#FCA5A5',  border: 'rgba(239,68,68,0.3)' },
  enables:  { bg: 'rgba(34,197,94,0.12)',   text: '#86EFAC',  border: 'rgba(34,197,94,0.3)' },
};

const ATTACH_CONF = {
  high:   { text: '#86EFAC', bg: 'rgba(34,197,94,0.12)' },
  medium: { text: '#FCD34D', bg: 'rgba(245,158,11,0.12)' },
  low:    { text: '#9CA3AF', bg: 'rgba(107,114,128,0.12)' },
};

// ── Item chip (type-coloured pill) ───────────────────────────────────────────
function ItemChip({ item, idx, onClick, hasDuplicate }) {
  const style = CHIP_STYLE[item?.item_type] || CHIP_STYLE.task;
  return (
    <button
      onClick={onClick}
      style={{
        background: style.bg,
        border: `1px solid ${style.border}`,
        color: style.text,
        borderRadius: 8,
        padding: '4px 10px',
        fontSize: 11,
        fontWeight: 600,
        maxWidth: 150,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        flexShrink: 0,
        cursor: onClick ? 'pointer' : 'default',
        transition: 'opacity 0.15s',
      }}
      className="hover:opacity-80"
      title={item?.title || `Item ${idx}`}
    >
      {hasDuplicate && <span style={{ color: '#FBBF24', fontSize: 9 }}>⚠</span>}
      <span
        style={{
          display: 'block',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis',
          maxWidth: 120,
        }}
      >
        {item?.title || `Item ${idx}`}
      </span>
    </button>
  );
}

// ── RelBadge ─────────────────────────────────────────────────────────────────
function RelBadge({ rel }) {
  const s = REL_STYLE[rel] || REL_STYLE.precedes;
  return (
    <span
      style={{
        background: s.bg,
        border: `1px solid ${s.border}`,
        color: s.text,
        borderRadius: 5,
        padding: '2px 8px',
        fontSize: 10,
        fontWeight: 600,
        whiteSpace: 'nowrap',
      }}
    >
      {rel}
    </span>
  );
}

// ── FLOW TAB ─────────────────────────────────────────────────────────────────
function FlowTab({ items, workflowOrder, connections, onConnectionsChange }) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [addFrom, setAddFrom] = useState('');
  const [addTo, setAddTo] = useState('');
  const [addRel, setAddRel] = useState('precedes');

  const orderedItems = useMemo(
    () => (workflowOrder || []).map((idx) => ({ idx, item: items[idx] })).filter((x) => x.item),
    [items, workflowOrder]
  );

  const removeConnection = (i) => onConnectionsChange(connections.filter((_, ci) => ci !== i));

  const addConnection = () => {
    const fi = parseInt(addFrom);
    const ti = parseInt(addTo);
    if (isNaN(fi) || isNaN(ti) || fi === ti) return;
    onConnectionsChange([...connections, { from_idx: fi, to_idx: ti, relationship: addRel }]);
    setAddFrom(''); setAddTo(''); setAddRel('precedes'); setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* WORKFLOW ORDER */}
      <div>
        <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-3">
          Workflow Order
        </div>
        {orderedItems.length === 0 ? (
          <p className="text-xs text-dos-muted italic">No workflow order generated.</p>
        ) : (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            {orderedItems.map(({ idx, item }, i) => (
              <React.Fragment key={idx}>
                <ItemChip
                  item={item}
                  idx={idx}
                  hasDuplicate={item?.potential_duplicates?.length > 0}
                />
                {i < orderedItems.length - 1 && (
                  <ArrowRight size={13} className="text-dos-muted shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {/* CONNECTIONS */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest">
            Connections ({connections?.length || 0})
          </div>
          <button
            onClick={() => setShowAddForm((v) => !v)}
            className="flex items-center gap-1 text-[11px] text-dos-accent hover:text-dos-accent/80 transition-colors"
          >
            <Plus size={12} />
            Add connection
          </button>
        </div>

        {/* Add connection form */}
        {showAddForm && (
          <div className="mb-3 p-3 bg-dos-surface2 border border-dos-border rounded-xl">
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={addFrom}
                onChange={(e) => setAddFrom(e.target.value)}
                className="flex-1 text-xs bg-dos-surface border border-dos-border rounded-lg px-2 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent min-w-0"
              >
                <option value="">From…</option>
                {items.map((item, idx) => (
                  <option key={idx} value={idx}>{item?.title || `Item ${idx}`}</option>
                ))}
              </select>
              <ArrowRight size={12} className="text-dos-muted shrink-0" />
              <select
                value={addTo}
                onChange={(e) => setAddTo(e.target.value)}
                className="flex-1 text-xs bg-dos-surface border border-dos-border rounded-lg px-2 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent min-w-0"
              >
                <option value="">To…</option>
                {items.map((item, idx) => (
                  <option key={idx} value={idx}>{item?.title || `Item ${idx}`}</option>
                ))}
              </select>
              <select
                value={addRel}
                onChange={(e) => setAddRel(e.target.value)}
                className="text-xs bg-dos-surface border border-dos-border rounded-lg px-2 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent"
              >
                {['precedes', 'gates', 'blocks', 'enables'].map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <button
                onClick={addConnection}
                disabled={!addFrom || !addTo}
                className="text-xs px-3 py-1.5 rounded-lg bg-dos-accent text-white disabled:opacity-40 hover:bg-dos-accent/80 transition-all shrink-0"
              >
                Add
              </button>
              <button
                onClick={() => setShowAddForm(false)}
                className="text-xs text-dos-muted hover:text-dos-text transition-colors shrink-0"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {!connections?.length ? (
          <p className="text-xs text-dos-muted italic">No dependency connections proposed.</p>
        ) : (
          <div className="border border-dos-border rounded-xl overflow-hidden">
            {connections.map((c, ci) => {
              const fromItem = items[c.from_idx];
              const toItem = items[c.to_idx];
              return (
                <div
                  key={ci}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-dos-surface2/50 transition-colors"
                  style={{ borderBottom: ci < connections.length - 1 ? '1px solid rgba(37,43,59,0.6)' : 'none' }}
                >
                  <ItemChip item={fromItem} idx={c.from_idx} />
                  <ArrowRight size={12} className="text-dos-muted shrink-0" />
                  <ItemChip item={toItem} idx={c.to_idx} />
                  <div className="ml-2 shrink-0">
                    <select
                      value={c.relationship}
                      onChange={(e) => {
                        const updated = connections.map((conn, i) =>
                          i === ci ? { ...conn, relationship: e.target.value } : conn
                        );
                        onConnectionsChange(updated);
                      }}
                      className="text-[10px] font-bold rounded-md px-2 py-1 border focus:outline-none focus:border-dos-accent cursor-pointer"
                      style={{
                        background: REL_STYLE[c.relationship]?.bg || REL_STYLE.precedes.bg,
                        color: REL_STYLE[c.relationship]?.text || REL_STYLE.precedes.text,
                        borderColor: REL_STYLE[c.relationship]?.border || REL_STYLE.precedes.border,
                      }}
                    >
                      {['precedes', 'gates', 'blocks', 'enables'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    onClick={() => removeConnection(ci)}
                    className="ml-auto w-7 h-7 rounded-lg flex items-center justify-center text-dos-muted hover:text-dos-danger hover:bg-dos-danger/10 transition-all shrink-0"
                    title="Remove"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ── PEOPLE TAB ────────────────────────────────────────────────────────────────
function MatchedCard({ person }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3.5 bg-dos-success/5 border border-dos-success/30 rounded-xl">
      <div className="w-9 h-9 rounded-full bg-dos-success/20 flex items-center justify-center text-dos-success font-bold text-sm shrink-0">
        {person.matched_to_name?.[0]?.toUpperCase() || '?'}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-dos-text">{person.matched_to_name}</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-dos-success/15 text-dos-success border border-dos-success/30 uppercase tracking-wide">
            Matched
          </span>
        </div>
        <div className="text-xs text-dos-muted mt-0.5">
          {person.matched_to_title} · {person.matched_to_dept}
        </div>
        {person.reason && (
          <div className="text-[11px] text-dos-muted/70 mt-1 leading-snug italic">
            "{person.reason.slice(0, 90)}{person.reason.length > 90 ? '…' : ''}"
          </div>
        )}
        <div className="text-[10px] text-dos-muted mt-1.5">
          Assigned to {person.item_indices?.length || 0} extracted item{person.item_indices?.length !== 1 ? 's' : ''}
        </div>
      </div>
      <CheckCircle size={16} className="text-dos-success shrink-0 mt-1" />
    </div>
  );
}

function UnresolvedCard({ person, peopleResolutions, newPeople, onResolutionChange, onNewPeopleChange }) {
  const indices = person.item_indices || [];
  const currentResId = indices.map((i) => peopleResolutions[i]).find(Boolean);
  const currentNew = newPeople[indices[0]] || {};
  const [nameVal, setNameVal] = useState(currentNew.name || person.name || '');
  const [emailVal, setEmailVal] = useState(currentNew.email || '');

  const isResolved = !!currentResId;
  const selectedMatch = person.fuzzy_candidates?.find((m) => m.id === currentResId);

  const selectFuzzy = (matchId) => {
    const alreadySelected = indices.every((i) => peopleResolutions[i] === matchId);
    const updates = {};
    indices.forEach((i) => { updates[i] = alreadySelected ? undefined : matchId; });
    onResolutionChange({ ...peopleResolutions, ...updates });
    // Clear manual entry if selecting a match
    if (!alreadySelected) {
      const newUpdates = {};
      indices.forEach((i) => { newUpdates[i] = null; });
      onNewPeopleChange({ ...newPeople, ...newUpdates });
    }
  };

  const applyManual = () => {
    if (!nameVal.trim()) return;
    const updates = {};
    indices.forEach((i) => { updates[i] = { name: nameVal.trim(), email: emailVal.trim() }; });
    onNewPeopleChange({ ...newPeople, ...updates });
    // Clear fuzzy match selection
    const resUpdates = {};
    indices.forEach((i) => { resUpdates[i] = undefined; });
    onResolutionChange({ ...peopleResolutions, ...resUpdates });
  };

  return (
    <div className={`px-4 py-4 border rounded-xl transition-colors ${
      isResolved ? 'border-dos-success/30 bg-dos-success/5' : 'border-dos-warning/40 bg-dos-warning/5'
    }`}>
      {/* Header */}
      <div className="flex items-start gap-3 mb-3">
        <div className="w-9 h-9 rounded-full bg-dos-warning/20 flex items-center justify-center text-dos-warning font-bold text-sm shrink-0">
          {person.name?.[0]?.toUpperCase() || '?'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-dos-text">{person.name}</span>
            {isResolved ? (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-dos-success/15 text-dos-success border border-dos-success/30 uppercase tracking-wide">
                Resolved
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-dos-warning/15 text-dos-warning border border-dos-warning/30 uppercase tracking-wide">
                Unresolved
              </span>
            )}
          </div>
          <div className="text-xs text-dos-muted mt-0.5">
            Mentioned for {indices.length} item{indices.length !== 1 ? 's' : ''} — not in org roster
          </div>
          {isResolved && selectedMatch && (
            <div className="text-xs text-dos-success mt-0.5">
              → Mapped to {selectedMatch.name} ({selectedMatch.score}% match)
            </div>
          )}
        </div>
        <AlertCircle size={16} className={`shrink-0 mt-1 ${isResolved ? 'text-dos-success' : 'text-dos-warning'}`} />
      </div>

      {/* Inline editing: name + email */}
      <div className="space-y-2 mb-3">
        <div>
          <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Full Name</label>
          <input
            type="text"
            value={nameVal}
            onChange={(e) => setNameVal(e.target.value)}
            onBlur={applyManual}
            placeholder="Full name…"
            className="w-full text-xs bg-dos-surface border border-dos-border rounded-lg px-2.5 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent placeholder:text-dos-muted/50"
          />
        </div>
        <div>
          <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Email (optional)</label>
          <input
            type="email"
            value={emailVal}
            onChange={(e) => setEmailVal(e.target.value)}
            onBlur={applyManual}
            placeholder="email@company.com"
            className="w-full text-xs bg-dos-surface border border-dos-border rounded-lg px-2.5 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent placeholder:text-dos-muted/50"
          />
        </div>
      </div>

      {/* Fuzzy match suggestions */}
      {person.fuzzy_candidates?.length > 0 && (
        <div>
          <div className="text-[10px] text-dos-muted mb-2">Or match to existing member:</div>
          <div className="flex flex-wrap gap-1.5">
            {person.fuzzy_candidates.map((m) => {
              const sel = indices.every((i) => peopleResolutions[i] === m.id);
              return (
                <button
                  key={m.id}
                  onClick={() => selectFuzzy(m.id)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-all ${
                    sel
                      ? 'bg-dos-success/15 border-dos-success/40 text-dos-success'
                      : 'bg-dos-surface border-dos-border text-dos-muted hover:border-dos-accent hover:text-dos-text'
                  }`}
                >
                  {m.name} · {m.title} ({m.score}%)
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function PeopleTab({ peopleMatches, peopleResolutions, newPeople, onResolutionChange, onNewPeopleChange }) {
  const matched = (peopleMatches || []).filter((p) => p.matched);
  const unresolved = (peopleMatches || []).filter((p) => !p.matched);

  return (
    <div className="space-y-6">
      {matched.length > 0 && (
        <div>
          <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-3">
            Matched ({matched.length})
          </div>
          <div className="space-y-2">
            {matched.map((p, i) => <MatchedCard key={i} person={p} />)}
          </div>
        </div>
      )}

      {unresolved.length > 0 && (
        <div>
          <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-3">
            Unresolved ({unresolved.length})
          </div>
          <div className="space-y-3">
            {unresolved.map((p, i) => (
              <UnresolvedCard
                key={i}
                person={p}
                peopleResolutions={peopleResolutions}
                newPeople={newPeople}
                onResolutionChange={onResolutionChange}
                onNewPeopleChange={onNewPeopleChange}
              />
            ))}
          </div>
        </div>
      )}

      {matched.length === 0 && unresolved.length === 0 && (
        <p className="text-xs text-dos-muted italic">No named people found in extracted items.</p>
      )}
    </div>
  );
}

// ── ATTACH TAB ────────────────────────────────────────────────────────────────
function AttachCard({ sug, item, attachStates, attachOverrides, onStateChange, onOverrideChange, existingNodes }) {
  const state = attachStates[sug.item_idx] || null; // null | 'accepted' | 'modified' | 'skipped'
  const override = attachOverrides[sug.item_idx] || {};
  const [modifying, setModifying] = useState(false);
  const conf = ATTACH_CONF[sug.confidence] || ATTACH_CONF.low;

  const typeStyle = CHIP_STYLE[item?.item_type] || CHIP_STYLE.task;

  return (
    <div className={`border rounded-xl overflow-hidden transition-colors ${
      state === 'accepted' ? 'border-dos-success/40 bg-dos-success/5'
      : state === 'skipped' ? 'border-dos-muted/30 bg-dos-muted/5 opacity-60'
      : state === 'modified' ? 'border-dos-accent/40 bg-dos-accent/5'
      : 'border-dos-border bg-dos-surface2'
    }`}>
      {/* Item header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-dos-border/50">
        <div className="flex items-center gap-2 min-w-0">
          <span
            style={{ background: typeStyle.bg, border: `1px solid ${typeStyle.border}`, color: typeStyle.text, borderRadius: 5, padding: '2px 7px', fontSize: 9, fontWeight: 700 }}
          >
            {typeStyle.label.toUpperCase()}
          </span>
          <span className="text-sm font-medium text-dos-text truncate">{item?.title}</span>
        </div>
        <span style={{ background: conf.bg, color: conf.text, borderRadius: 5, padding: '2px 7px', fontSize: 9, fontWeight: 700 }}>
          {(sug.confidence || 'low').toUpperCase()}
        </span>
      </div>

      {/* Recommendation details */}
      <div className="px-4 py-3 space-y-1.5">
        {sug.likely_phase && (
          <div className="text-xs text-dos-muted">
            <span className="text-dos-muted/60">Phase: </span>
            <span className="text-dos-text font-medium">{sug.likely_phase}</span>
          </div>
        )}
        {(state !== 'modified' ? sug.likely_after_title : override.likely_after_title || sug.likely_after_title) && (
          <div className="text-xs text-dos-muted flex items-center gap-1.5">
            <span className="text-dos-muted/60 shrink-0">After:</span>
            <span className="px-2 py-0.5 rounded bg-dos-accent/10 text-dos-accent border border-dos-accent/20 text-[11px] truncate max-w-[180px]">
              {state === 'modified' ? (override.likely_after_title || sug.likely_after_title) : sug.likely_after_title}
            </span>
          </div>
        )}
        {(state !== 'modified' ? sug.likely_before_title : override.likely_before_title || sug.likely_before_title) && (
          <div className="text-xs text-dos-muted flex items-center gap-1.5">
            <span className="text-dos-muted/60 shrink-0">Before:</span>
            <span className="px-2 py-0.5 rounded bg-dos-muted/10 text-dos-muted border border-dos-muted/20 text-[11px] truncate max-w-[180px]">
              {state === 'modified' ? (override.likely_before_title || sug.likely_before_title) : sug.likely_before_title}
            </span>
          </div>
        )}
        {sug.reasoning && !modifying && (
          <p className="text-[11px] text-dos-muted/80 leading-relaxed mt-1 italic">
            {sug.reasoning.slice(0, 120)}{sug.reasoning.length > 120 ? '…' : ''}
          </p>
        )}

        {/* Modify inline form */}
        {modifying && (
          <div className="mt-2 space-y-2 pt-2 border-t border-dos-border/50">
            <div>
              <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Attach after (existing node)</label>
              <select
                value={override.likely_after_id || sug.likely_after_id || ''}
                onChange={(e) => {
                  const node = existingNodes?.find((n) => n.id === e.target.value);
                  onOverrideChange(sug.item_idx, {
                    ...override,
                    likely_after_id: e.target.value || null,
                    likely_after_title: node?.title || null,
                  });
                }}
                className="w-full text-xs bg-dos-surface border border-dos-border rounded-lg px-2 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent"
              >
                <option value="">— none —</option>
                {(existingNodes || []).map((n) => (
                  <option key={n.id} value={n.id}>{n.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">Place before (existing node)</label>
              <select
                value={override.likely_before_id || sug.likely_before_id || ''}
                onChange={(e) => {
                  const node = existingNodes?.find((n) => n.id === e.target.value);
                  onOverrideChange(sug.item_idx, {
                    ...override,
                    likely_before_id: e.target.value || null,
                    likely_before_title: node?.title || null,
                  });
                }}
                className="w-full text-xs bg-dos-surface border border-dos-border rounded-lg px-2 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent"
              >
                <option value="">— none —</option>
                {(existingNodes || []).map((n) => (
                  <option key={n.id} value={n.id}>{n.title}</option>
                ))}
              </select>
            </div>
            <button
              onClick={() => { onStateChange(sug.item_idx, 'modified'); setModifying(false); }}
              className="text-xs px-3 py-1.5 rounded-lg bg-dos-accent text-white hover:bg-dos-accent/80 transition-all"
            >
              Apply changes
            </button>
          </div>
        )}
      </div>

      {/* Action buttons */}
      {!modifying && (
        <div className="flex gap-2 px-4 pb-3">
          <button
            onClick={() => onStateChange(sug.item_idx, state === 'accepted' ? null : 'accepted')}
            className={`flex-1 text-xs py-1.5 rounded-lg font-medium transition-all ${
              state === 'accepted'
                ? 'bg-dos-success text-white'
                : 'bg-dos-success/10 text-dos-success border border-dos-success/30 hover:bg-dos-success/20'
            }`}
          >
            {state === 'accepted' ? '✓ Accepted' : 'Accept'}
          </button>
          <button
            onClick={() => { setModifying(true); onStateChange(sug.item_idx, 'modified'); }}
            className={`flex-1 text-xs py-1.5 rounded-lg font-medium transition-all ${
              state === 'modified'
                ? 'bg-dos-accent text-white'
                : 'bg-dos-accent/10 text-dos-accent border border-dos-accent/30 hover:bg-dos-accent/20'
            }`}
          >
            Modify
          </button>
          <button
            onClick={() => onStateChange(sug.item_idx, state === 'skipped' ? null : 'skipped')}
            className={`flex-1 text-xs py-1.5 rounded-lg font-medium transition-all ${
              state === 'skipped'
                ? 'bg-dos-muted/30 text-dos-muted'
                : 'bg-dos-surface border border-dos-border text-dos-muted hover:text-dos-text hover:border-dos-muted'
            }`}
          >
            Skip
          </button>
        </div>
      )}
    </div>
  );
}

function AttachTab({ items, attachSuggestions, attachStates, attachOverrides, onStateChange, onOverrideChange, existingNodes }) {
  return (
    <div className="space-y-3">
      <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-1">
        Graph Placement — {items?.length || 0} Items
      </div>
      <p className="text-xs text-dos-muted leading-relaxed">
        AI-recommended placement based on current project state and meeting history. Review and adjust before committing.
      </p>
      {!attachSuggestions?.length ? (
        <p className="text-xs text-dos-muted italic">No placement recommendations available.</p>
      ) : (
        attachSuggestions.map((sug) => {
          const item = items[sug.item_idx];
          if (!item) return null;
          return (
            <AttachCard
              key={sug.item_idx}
              sug={sug}
              item={item}
              attachStates={attachStates}
              attachOverrides={attachOverrides}
              onStateChange={onStateChange}
              onOverrideChange={onOverrideChange}
              existingNodes={existingNodes}
            />
          );
        })
      )}
    </div>
  );
}

// ── EXISTING TASK UPDATES TAB ─────────────────────────────────────────────────
function UpdateCard({ update, accepted, onToggle, onApply }) {
  const [expanded, setExpanded] = useState(false);
  const changes = update.suggested_changes || {};
  const hasChanges = Object.values(changes).some((v) => v != null && v !== '');

  return (
    <div className={`border rounded-xl overflow-hidden transition-colors ${
      accepted ? 'border-dos-success/40 bg-dos-success/5' : 'border-dos-border bg-dos-surface2'
    }`}>
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="w-8 h-8 rounded-lg bg-dos-accent/10 flex items-center justify-center shrink-0">
          <Info size={14} className="text-dos-accent" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-dos-text truncate">{update.title}</div>
          <div className="text-[11px] text-dos-muted mt-0.5">
            {update.source_excerpt ? `"${update.source_excerpt.slice(0, 80)}…"` : 'Referenced in meeting'}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-dos-surface border border-dos-border text-dos-muted">
            {Math.round((update.confidence || 0) * 100)}%
          </span>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-dos-muted hover:text-dos-text hover:bg-dos-surface transition-all"
          >
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {expanded && hasChanges && (
        <div className="px-4 pb-3 space-y-2 border-t border-dos-border/50 pt-3">
          {changes.status && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-dos-muted w-20 shrink-0">Status →</span>
              <span className="px-2 py-0.5 rounded bg-dos-accent/10 text-dos-accent border border-dos-accent/20 font-medium">{changes.status}</span>
            </div>
          )}
          {changes.description && (
            <div className="text-xs text-dos-muted">
              <span className="font-medium text-dos-text">Description: </span>
              {changes.description.slice(0, 120)}{changes.description.length > 120 ? '…' : ''}
            </div>
          )}
          {changes.new_subtask && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-dos-muted w-20 shrink-0">Add subtask</span>
              <span className="text-dos-text">"{changes.new_subtask}"</span>
            </div>
          )}
          {changes.priority && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-dos-muted w-20 shrink-0">Priority →</span>
              <span className="text-dos-text">{changes.priority}</span>
            </div>
          )}
          {changes.notes && (
            <div className="text-[11px] text-dos-muted italic">{changes.notes}</div>
          )}
        </div>
      )}

      <div className="flex gap-2 px-4 pb-3">
        <button
          onClick={() => onToggle(update.node_id)}
          className={`flex-1 text-xs py-1.5 rounded-lg font-medium transition-all ${
            accepted
              ? 'bg-dos-success text-white'
              : 'bg-dos-success/10 text-dos-success border border-dos-success/30 hover:bg-dos-success/20'
          }`}
        >
          {accepted ? '✓ Will apply' : 'Apply update'}
        </button>
        <button
          onClick={() => onToggle(update.node_id, false)}
          className="flex-1 text-xs py-1.5 rounded-lg font-medium bg-dos-surface border border-dos-border text-dos-muted hover:text-dos-text transition-all"
        >
          Skip
        </button>
      </div>
    </div>
  );
}

function UpdatesTab({ existingTaskUpdates, acceptedUpdates, onToggle }) {
  if (!existingTaskUpdates?.length) {
    return (
      <div className="space-y-3">
        <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-1">
          Existing Task Updates
        </div>
        <p className="text-xs text-dos-muted italic">No existing tasks referenced in this meeting.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-1">
        Existing Task Updates ({existingTaskUpdates.length})
      </div>
      <p className="text-xs text-dos-muted leading-relaxed">
        AI detected references to existing tasks. Review and confirm suggested updates.
      </p>
      {existingTaskUpdates.map((update) => (
        <UpdateCard
          key={update.node_id}
          update={update}
          accepted={!!acceptedUpdates[update.node_id]}
          onToggle={(nodeId, accept = true) => onToggle(nodeId, accept)}
        />
      ))}
    </div>
  );
}

// ── MAIN MODAL ────────────────────────────────────────────────────────────────
export default function SmartCommitModal({
  open,
  items = [],
  workflowOrder = [],
  connections: initialConnections = [],
  attachSuggestions = [],
  peopleMatches = [],
  projectName = 'Project',
  existingNodes = [],
  fingerprint,
  existingTaskUpdates = [],
  projects = [],
  onConfirm,
  onCancel,
}) {
  const [activeTab, setActiveTab] = useState('flow');
  const [connections, setConnections] = useState(initialConnections);
  const [peopleResolutions, setPeopleResolutions] = useState({});
  const [newPeople, setNewPeople] = useState({});
  const [attachStates, setAttachStates] = useState({});
  const [attachOverrides, setAttachOverrides] = useState({});
  const [acceptedUpdates, setAcceptedUpdates] = useState({});
  // Per-item project override for cross-project items
  const [projectOverrides, setProjectOverrides] = useState({});

  // Reset when modal opens
  useEffect(() => {
    if (open) {
      setActiveTab('flow');
      setConnections(initialConnections);
      setPeopleResolutions({});
      setNewPeople({});
      setAttachStates({});
      setAttachOverrides({});
      setAcceptedUpdates({});
      setProjectOverrides({});
    }
  }, [open]); // eslint-disable-line

  if (!open) return null;

  const unresolvedCount = (peopleMatches || []).filter((p) => {
    if (p.matched) return false;
    const hasResolution = (p.item_indices || []).some((i) => peopleResolutions[i]);
    const hasNewPerson = (p.item_indices || []).some((i) => newPeople[i]?.name);
    return !hasResolution && !hasNewPerson;
  }).length;

  const resolvedCount = (peopleMatches || []).length - unresolvedCount;

  const handleAttachStateChange = (itemIdx, state) => {
    setAttachStates((prev) => ({ ...prev, [itemIdx]: state }));
  };

  const handleAttachOverrideChange = (itemIdx, override) => {
    setAttachOverrides((prev) => ({ ...prev, [itemIdx]: override }));
  };

  const buildFinalAttachSuggestions = () => {
    return attachSuggestions.map((sug) => {
      const state = attachStates[sug.item_idx];
      if (state === 'skipped') return { ...sug, skipped: true };
      if (state === 'modified') return { ...sug, ...attachOverrides[sug.item_idx], modified: true };
      return { ...sug, accepted: state === 'accepted' };
    });
  };

  const handleUpdateToggle = (nodeId, accept = true) => {
    setAcceptedUpdates((prev) => ({ ...prev, [nodeId]: accept }));
  };

  const handleConfirm = () => {
    onConfirm({
      approved_items: items,
      people_resolutions: peopleResolutions,
      new_people: newPeople,
      connections,
      attach_suggestions: buildFinalAttachSuggestions(),
      fingerprint,
      project_overrides: projectOverrides,
      accepted_task_updates: Object.entries(acceptedUpdates)
        .filter(([, v]) => v)
        .map(([nodeId]) => {
          const upd = existingTaskUpdates.find((u) => u.node_id === nodeId);
          return upd ? { node_id: nodeId, changes: upd.suggested_changes } : null;
        })
        .filter(Boolean),
    });
  };

  const acceptedUpdateCount = Object.values(acceptedUpdates).filter(Boolean).length;
  const crossProjectCount = items.filter((item) =>
    item?.scope_hint === 'cross_project' || item?.project_reference
  ).length;

  const tabs = [
    { id: 'flow',    label: 'Flow',    badge: connections.length },
    { id: 'people',  label: 'People',  badge: unresolvedCount > 0 ? unresolvedCount : null, alert: unresolvedCount > 0 },
    { id: 'attach',  label: 'Attach',  badge: attachSuggestions.length },
    ...(existingTaskUpdates.length > 0
      ? [{ id: 'updates', label: 'Updates', badge: existingTaskUpdates.length }]
      : []),
    ...(crossProjectCount > 0
      ? [{ id: 'routing', label: 'Routing', badge: crossProjectCount }]
      : []),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-dos-surface border border-dos-border rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[88vh]">

        {/* ── Header ── */}
        <div className="px-6 pt-6 pb-4 border-b border-dos-border shrink-0">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-bold text-dos-text">
                Smart Commit to <span className="text-dos-accent">{projectName}</span>
              </h2>
              <p className="text-xs text-dos-muted mt-1 leading-relaxed max-w-xl">
                AI recommended a workflow. Review connections and resolve people before pushing to Execution Map.
              </p>
            </div>
            <button
              onClick={onCancel}
              className="w-7 h-7 rounded-md flex items-center justify-center text-dos-muted hover:text-dos-text hover:bg-dos-surface2 transition-all shrink-0 ml-4"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* ── Tabs ── */}
        <div className="flex border-b border-dos-border px-6 shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 -mb-px transition-all ${
                activeTab === tab.id
                  ? 'border-dos-accent text-dos-accent'
                  : 'border-transparent text-dos-muted hover:text-dos-text'
              }`}
            >
              {tab.label}
              {tab.badge != null && tab.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    tab.alert ? 'bg-dos-warning/20 text-dos-warning' : 'bg-dos-surface2 text-dos-muted'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ── Tab body ── */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {activeTab === 'flow' && (
            <FlowTab
              items={items}
              workflowOrder={workflowOrder}
              connections={connections}
              onConnectionsChange={setConnections}
            />
          )}
          {activeTab === 'people' && (
            <PeopleTab
              peopleMatches={peopleMatches}
              peopleResolutions={peopleResolutions}
              newPeople={newPeople}
              onResolutionChange={setPeopleResolutions}
              onNewPeopleChange={setNewPeople}
            />
          )}
          {activeTab === 'attach' && (
            <AttachTab
              items={items}
              attachSuggestions={attachSuggestions}
              attachStates={attachStates}
              attachOverrides={attachOverrides}
              onStateChange={handleAttachStateChange}
              onOverrideChange={handleAttachOverrideChange}
              existingNodes={existingNodes}
            />
          )}
          {activeTab === 'updates' && (
            <UpdatesTab
              existingTaskUpdates={existingTaskUpdates}
              acceptedUpdates={acceptedUpdates}
              onToggle={handleUpdateToggle}
            />
          )}
          {activeTab === 'routing' && (
            <div className="space-y-4">
              <div className="text-[10px] font-bold text-dos-muted uppercase tracking-widest mb-1">
                Cross-Project Routing
              </div>
              <p className="text-xs text-dos-muted leading-relaxed">
                Some items may belong to different projects. Review and confirm the project assignment for each.
              </p>
              {items.map((item, idx) => {
                if (!item?.scope_hint?.includes('cross') && !item?.project_reference) return null;
                return (
                  <div key={idx} className="border border-dos-border rounded-xl p-4 bg-dos-surface2 space-y-2">
                    <div className="text-sm font-medium text-dos-text">{item.title}</div>
                    {item.project_reference && (
                      <div className="text-xs text-dos-muted">
                        AI suggests: <span className="text-dos-accent">{item.project_reference}</span>
                      </div>
                    )}
                    <div>
                      <label className="text-[10px] text-dos-muted uppercase tracking-wider block mb-1">
                        Assign to project
                      </label>
                      <select
                        value={projectOverrides[idx] || ''}
                        onChange={(e) => setProjectOverrides((prev) => ({ ...prev, [idx]: e.target.value || null }))}
                        className="w-full text-xs bg-dos-surface border border-dos-border rounded-lg px-2.5 py-1.5 text-dos-text focus:outline-none focus:border-dos-accent"
                      >
                        <option value="">— keep default —</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              }).filter(Boolean)}
            </div>
          )}
        </div>

        {/* ── Footer ── */}
        <div className="px-6 py-4 border-t border-dos-border shrink-0">
          <div className="flex items-center justify-between gap-4">
            {/* Counts summary */}
            <div className="flex items-center gap-3 text-xs text-dos-muted flex-wrap">
              <span>
                <span className="text-dos-text font-medium">{items.length}</span> nodes
              </span>
              <span className="text-dos-border">·</span>
              <span>
                <span className="text-dos-text font-medium">{connections.length}</span> connections
              </span>
              <span className="text-dos-border">·</span>
              <span>
                <span className={`font-medium ${unresolvedCount > 0 ? 'text-dos-warning' : 'text-dos-text'}`}>
                  {resolvedCount}
                </span>{' '}
                resolved
              </span>
              {unresolvedCount > 0 && (
                <>
                  <span className="text-dos-border">·</span>
                  <span className="text-dos-warning font-medium">{unresolvedCount} needs info</span>
                </>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-2 shrink-0">
              <button onClick={onCancel} className="btn-secondary text-xs px-4 py-2">
                Cancel
              </button>
              <button
                onClick={handleConfirm}
                className="btn-primary text-xs px-5 py-2 flex items-center gap-1.5"
              >
                Push {items.length} to Execution Map
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
