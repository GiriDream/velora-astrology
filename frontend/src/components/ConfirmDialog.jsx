import React, { useEffect, useRef } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';

/**
 * Accessible confirmation dialog (focus is moved inside, Escape cancels,
 * background click cancels unless an action is running).
 */
export default function ConfirmDialog({
  open, title, children, confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  danger = false, busy = false, onConfirm, onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    cancelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-rise"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="glass-card w-full max-w-md p-6 space-y-4 !bg-cosmos-900/95"
      >
        <div className="flex items-start gap-3">
          {danger && (
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300">
              <AlertTriangle className="w-[18px] h-[18px]" />
            </span>
          )}
          <div className="space-y-1.5">
            <h2 id="confirm-title" className="text-xl font-semibold text-slate-100">{title}</h2>
            <div className="text-sm text-slate-300 leading-relaxed">{children}</div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={busy} className="btn-ghost !py-2 !px-4 !text-sm">
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={danger
              ? 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-60'
              : 'btn-primary !py-2 !px-4'}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
