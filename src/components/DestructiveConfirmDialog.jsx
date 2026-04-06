import React, { useEffect, useRef } from 'react';
import { Trash2, X } from 'lucide-react';

/**
 * Centered destructive-action confirmation (delete, remove member, etc.)
 */
export default function DestructiveConfirmDialog({
  open,
  title,
  description,
  highlight,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  loading = false,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => cancelRef.current?.focus(), 50);
    function onKey(e) {
      if (e.key === 'Escape') onCancel?.();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm transition-opacity duration-200"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="destructive-dialog-title"
    >
      <div
        className="relative w-full max-w-md rounded-2xl border border-dos-danger/35 bg-dos-surface shadow-[0_24px_64px_rgba(0,0,0,0.35)] ring-1 ring-dos-accent/15 transition-transform duration-200 scale-100"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="absolute right-3 top-3 rounded-lg p-1.5 text-dos-muted hover:bg-dos-surface2 hover:text-dos-text transition-colors disabled:opacity-50"
          aria-label="Close"
        >
          <X size={16} />
        </button>
        <div className="p-6 pt-5">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-dos-danger/12 ring-2 ring-dos-danger/20">
              <Trash2 size={18} className="text-dos-danger" aria-hidden />
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <h2 id="destructive-dialog-title" className="text-sm font-bold text-dos-text leading-snug">
                {title}
              </h2>
              {description && (
                <p className="text-[11px] text-dos-muted mt-1.5 leading-relaxed">{description}</p>
              )}
            </div>
          </div>
          {highlight != null && highlight !== '' && (
            <div className="mt-4 rounded-xl border border-dos-border bg-dos-surface2/60 px-3 py-2.5 text-xs text-dos-text truncate">
              {highlight}
            </div>
          )}
          <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
            <button
              ref={cancelRef}
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-dos-border text-xs font-semibold text-dos-text hover:bg-dos-surface2 transition-colors disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-dos-danger text-white text-xs font-semibold hover:bg-dos-danger/90 transition-colors disabled:opacity-50 shadow-md shadow-dos-danger/20"
            >
              {loading ? 'Please wait…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
