// ============================================================================
// StatusModals — shared modals for status transitions
// Used by both KanbanBoard (drag) and TicketDetailPanel (dropdown)
// ============================================================================
import React, { useState } from 'react';
import { useTerminology } from '../hooks/useTerminology';

// Columns that trigger the "notify teammates?" popup
export const NOTIFY_COLS = {
  code_review:  'Code Review',
  ready_for_qa: 'Ready for QA',
};

// Pre-done columns: moving here submits task for completion review (owner-approval flow)
export const COMPLETION_REVIEW_COLS = new Set([
  'ready_for_deployment',
  'negotiating',
  'scheduled',
  'in_review',
  'peer_review',
  'pending_review',      // general template
  'pending_sign_off',    // operations template
]);

// Done-equivalent columns — owner-only
// Includes both success finals (done, closed_won, published, deployed, approved)
// and terminal failure finals (closed_lost, rejected) — all require workspace owner.
export const DONE_COLS = new Set([
  'done', 'closed_won', 'closed_lost', 'published', 'deployed', 'approved', 'rejected',
]);

// ── Notify Transition Modal ────────────────────────────────────────────────────
export function NotifyTransitionModal({ columnLabel, cardTitle, members, defaultRecipients = [], onConfirm, onSkip, onCancel }) {
  const [selected, setSelected] = useState(new Set(defaultRecipients.map((m) => m.id)));

  function toggle(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onCancel || onSkip} />
      <div className="relative w-full max-w-sm bg-dos-surface border border-dos-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-dos-border">
          <h3 className="text-sm font-semibold text-dos-text">Notify teammates?</h3>
          <p className="text-[11px] text-dos-muted mt-0.5">
            <span className="text-dos-text font-medium">{cardTitle}</span> → <span className="text-dos-accent">{columnLabel}</span>
          </p>
        </div>
        <div className="px-5 py-3 max-h-56 overflow-y-auto space-y-1.5">
          {members.map((m) => (
            <label key={m.id} className="flex items-center gap-3 py-1.5 cursor-pointer hover:bg-dos-surface2 rounded-lg px-2 transition-colors">
              <input
                type="checkbox"
                checked={selected.has(m.id)}
                onChange={() => toggle(m.id)}
                className="rounded border-dos-border accent-dos-accent"
              />
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-6 h-6 rounded-full bg-dos-accent/20 flex items-center justify-center text-[9px] font-bold text-dos-accent shrink-0">
                  {m.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-dos-text truncate">{m.name}</div>
                  <div className="text-[10px] text-dos-muted truncate">{m.job_title || m.role_type}</div>
                </div>
              </div>
            </label>
          ))}
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-dos-border">
          <button onClick={onSkip} className="px-3 py-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors">
            Skip
          </button>
          <button
            onClick={() => onConfirm([...selected])}
            className="px-4 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors"
          >
            Notify {selected.size > 0 ? `(${selected.size})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Completion Review Modal ────────────────────────────────────────────────────
// Shown when a contributor moves a card to the final pre-done stage.
export function CompletionReviewModal({ columnLabel, cardTitle, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative w-full max-w-sm bg-dos-surface border border-dos-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-dos-border">
          <h3 className="text-sm font-semibold text-dos-text">Submit for completion review?</h3>
          <p className="text-[11px] text-dos-muted mt-0.5">
            <span className="text-dos-text font-medium">{cardTitle}</span> → <span className="text-dos-accent">{columnLabel}</span>
          </p>
        </div>
        <div className="px-5 py-4 text-xs text-dos-muted leading-relaxed">
          Moving this task here marks it as ready for completion review. The workspace owner will be notified and must approve it before it can be marked Done.
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-dos-border">
          <button onClick={onCancel} className="px-3 py-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-4 py-1.5 bg-dos-accent text-white rounded-lg text-xs font-medium hover:bg-dos-accent/90 transition-colors"
          >
            Submit for review
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Done Blocked Toast ─────────────────────────────────────────────────────────
// Inline message shown when a contributor tries to drag to the Done column.
export function DoneBlockedToast({ onClose }) {
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 bg-dos-surface border border-dos-border rounded-xl shadow-xl px-4 py-3 text-xs text-dos-text max-w-sm">
      <span className="text-dos-danger text-base leading-none">⊘</span>
      <span>Only the workspace owner can move tasks to <strong>Done</strong>. Use the final review stage to submit for approval.</span>
      <button onClick={onClose} className="ml-1 shrink-0 text-dos-muted hover:text-dos-text">✕</button>
    </div>
  );
}

// ── Blocked Suggestion Modal ───────────────────────────────────────────────────
export function BlockedSuggestionModal({ card, members, onConfirm, onSkip, onCancel }) {
  const [reason, setReason]       = useState('');
  const [createDep, setCreateDep] = useState(false);
  const [depTitle, setDepTitle]   = useState('');
  const [depOwnerId, setDepOwnerId] = useState('');
  const { T, TC } = useTerminology();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onCancel || onSkip} />
      <div className="relative w-full max-w-md bg-dos-surface border border-dos-border rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-dos-border">
          <h3 className="text-sm font-semibold text-dos-danger">{TC} blocked</h3>
          <p className="text-[11px] text-dos-muted mt-0.5 truncate">{card?.title}</p>
        </div>
        <div className="px-5 py-4 space-y-4">
          <div>
            <label className="block text-[10px] text-dos-muted uppercase tracking-wider mb-1.5">What's blocking this? (optional)</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe the blocker…"
              rows={2}
              className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-dos-text placeholder-dos-muted focus:outline-none focus:border-dos-accent/50 resize-none transition-colors"
            />
          </div>
          <div className="border border-dos-border rounded-xl p-3 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={createDep}
                onChange={(e) => setCreateDep(e.target.checked)}
                className="rounded border-dos-border accent-dos-accent"
              />
              <div>
                <div className="text-xs font-medium text-dos-text">Create a dependency task in the graph</div>
                <div className="text-[10px] text-dos-muted">Inserts a prerequisite dependency assigned to whoever is blocking this {T}</div>
              </div>
            </label>
            {createDep && (
              <div className="space-y-2.5 pt-1">
                <input
                  autoFocus
                  value={depTitle}
                  onChange={(e) => setDepTitle(e.target.value)}
                  placeholder="Dependency title (e.g. 'Waiting on Redis provisioning')"
                  className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-dos-text placeholder-dos-muted focus:outline-none focus:border-dos-accent/50 transition-colors"
                />
                <select
                  value={depOwnerId}
                  onChange={(e) => setDepOwnerId(e.target.value)}
                  className="w-full text-xs bg-dos-surface2 border border-dos-border rounded-lg px-3 py-2 text-dos-text focus:outline-none focus:border-dos-accent/50"
                >
                  <option value="">Assign to (optional)…</option>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-dos-border">
          <button onClick={onSkip} className="px-3 py-1.5 text-xs text-dos-muted hover:text-dos-text transition-colors">Skip</button>
          <button
            onClick={() => onConfirm({ reason, createDep, depTitle: depTitle.trim(), depOwnerId })}
            className="px-4 py-1.5 bg-dos-danger text-white rounded-lg text-xs font-medium hover:bg-dos-danger/80 transition-colors"
          >
            Confirm Blocked
          </button>
        </div>
      </div>
    </div>
  );
}
