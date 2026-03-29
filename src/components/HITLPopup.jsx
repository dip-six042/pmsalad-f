import React from 'react';

export default function HITLPopup({ open, title, items = [], onConfirm, onCancel }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-dos-surface border border-dos-border rounded-2xl p-6 max-w-lg w-full mx-4 shadow-2xl">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 rounded-lg bg-dos-warning/20 flex items-center justify-center text-dos-warning text-sm">⚠</div>
          <div>
            <h3 className="text-sm font-semibold">{title || 'Confirm AI Action'}</h3>
            <p className="text-xs text-dos-muted">Human-in-the-loop verification required</p>
          </div>
        </div>
        {items.length > 0 && (
          <div className="mb-4 max-h-48 overflow-y-auto space-y-2">
            {items.map((item, i) => (
              <div key={i} className="flex items-center gap-2 px-3 py-2 bg-dos-surface2 rounded-lg text-sm">
                <span className="text-dos-accent">•</span>
                {item}
              </div>
            ))}
          </div>
        )}
        <div className="text-xs text-dos-muted mb-4 px-1">
          This action will write to the project graph. Verify the items above before confirming.
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="btn-secondary">Cancel</button>
          <button onClick={onConfirm} className="btn-primary">Confirm & Commit</button>
        </div>
      </div>
    </div>
  );
}
