import React, { useEffect } from 'react';
import { X, Trash2 } from 'lucide-react';

/**
 * In-app confirm dialog (replaces window.confirm). Matches dos-surface modal styling.
 */
export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  error,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
  loading = false,
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === 'Escape' && !loading) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={loading ? undefined : onClose}
        aria-hidden
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby={description ? 'confirm-dialog-desc' : undefined}
        className={`relative w-full max-w-md bg-dos-surface border rounded-2xl shadow-2xl overflow-hidden ${
          danger ? 'border-dos-danger/30' : 'border-dos-border'
        }`}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-dos-border">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                danger ? 'bg-dos-danger/10 border border-dos-danger/25' : 'bg-dos-surface2 border border-dos-border'
              }`}
            >
              <Trash2 size={17} className={danger ? 'text-dos-danger' : 'text-dos-muted'} strokeWidth={2} />
            </div>
            <div className="min-w-0 pt-0.5">
              <h3 id="confirm-dialog-title" className="text-sm font-semibold text-dos-text">
                {title}
              </h3>
              {description ? (
                <p id="confirm-dialog-desc" className="text-xs text-dos-muted mt-2 leading-relaxed">
                  {description}
                </p>
              ) : null}
              {error ? (
                <p className="text-xs text-dos-danger mt-2 leading-relaxed" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="p-1.5 rounded-lg hover:bg-dos-surface2 text-dos-muted transition-colors shrink-0 disabled:opacity-50"
            aria-label="Close"
          >
            <X size={15} />
          </button>
        </div>
        <div className="px-5 py-4 flex justify-end gap-2 border-t border-dos-border/60 bg-dos-surface2/20">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2.5 text-xs font-medium text-dos-muted hover:text-dos-text hover:bg-dos-surface2 rounded-xl transition-colors disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
              danger ? 'bg-dos-danger hover:bg-dos-danger/90 shadow-sm shadow-dos-danger/20' : 'bg-dos-accent hover:bg-dos-accent/90'
            }`}
          >
            {loading ? 'Deleting…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
