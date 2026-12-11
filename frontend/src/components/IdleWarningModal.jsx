import React, { useEffect, useRef } from 'react';
import { Clock, LogOut } from 'lucide-react';

function formatCountdown(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/**
 * Accessible warning modal displayed shortly before an automatic inactivity sign-out.
 */
export default function IdleWarningModal({
  open,
  remainingSeconds,
  idleMinutes,
  onStaySignedIn,
  onSignOutNow,
}) {
  const stayBtnRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    stayBtnRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onStaySignedIn();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onStaySignedIn]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-rise">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-warning-title"
        className="glass-card w-full max-w-md p-6 space-y-4 !bg-cosmos-900/95 border border-amber-400/40"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300">
            <Clock className="w-5 h-5" />
          </span>
          <div className="space-y-1.5">
            <h2 id="idle-warning-title" className="text-xl font-semibold text-slate-100">
              Session timing out soon
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              For your security, Velora Astrology automatically signs you out after {idleMinutes} minutes of inactivity.
            </p>
            <div className="inline-flex items-center gap-2 rounded-lg bg-amber-500/10 border border-amber-400/30 px-3 py-1.5 text-sm font-semibold text-amber-200 tabular-nums">
              Signing out in {formatCountdown(remainingSeconds)}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onSignOutNow}
            className="btn-ghost !py-2 !px-4 !text-sm inline-flex items-center gap-1.5 text-rose-300 hover:border-rose-400/50"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out now
          </button>
          <button
            ref={stayBtnRef}
            type="button"
            onClick={onStaySignedIn}
            className="btn-primary !py-2 !px-4 !text-sm"
          >
            Stay signed in
          </button>
        </div>
      </div>
    </div>
  );
}
