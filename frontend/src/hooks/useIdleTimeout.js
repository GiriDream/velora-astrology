import { useCallback, useEffect, useRef, useState } from 'react';

const LAST_ACTIVITY_KEY = 'velora_last_activity';
const SESSION_HINT_KEY = 'velora_session_hint';
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'pointerdown'];

export const IDLE_TIMEOUT_MINUTES = Math.max(1, Number(import.meta.env.VITE_IDLE_TIMEOUT_MINUTES) || 20);
const IDLE_TIMEOUT_MS = IDLE_TIMEOUT_MINUTES * 60 * 1000;
const WARNING_BEFORE_MS = Math.min(2 * 60 * 1000, Math.floor(IDLE_TIMEOUT_MS / 3));

function writeSharedActivity(ts) {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
  } catch {
    /* storage unavailable */
  }
}

/**
 * Tracks user inactivity while signed in, warns before automatic logout with a live countdown,
 * syncs activity/logout across open tabs, and triggers logout immediately on wake from sleep
 * if the idle threshold has passed.
 */
export function useIdleTimeout({ enabled, onTimeout, onExternalLogout }) {
  const [warningOpen, setWarningOpen] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(() => Math.ceil(WARNING_BEFORE_MS / 1000));

  const lastActivityRef = useRef(Date.now());
  const lastStorageSyncRef = useRef(0);
  const lastThrottleRef = useRef(0);
  const warningOpenRef = useRef(false);
  const firedRef = useRef(false);
  const timerRef = useRef(null);

  const onTimeoutRef = useRef(onTimeout);
  const onExternalLogoutRef = useRef(onExternalLogout);
  useEffect(() => { onTimeoutRef.current = onTimeout; }, [onTimeout]);
  useEffect(() => { onExternalLogoutRef.current = onExternalLogout; }, [onExternalLogout]);

  const clearScheduled = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const evaluateRef = useRef(() => {});

  useEffect(() => {
    if (!enabled) {
      clearScheduled();
      warningOpenRef.current = false;
      firedRef.current = false;
      setWarningOpen(false);
      return undefined;
    }

    const now = Date.now();
    lastActivityRef.current = now;
    lastStorageSyncRef.current = now;
    warningOpenRef.current = false;
    firedRef.current = false;
    setWarningOpen(false);
    writeSharedActivity(now);

    const scheduleNext = (delayMs) => {
      clearScheduled();
      timerRef.current = setTimeout(() => {
        evaluateRef.current();
      }, Math.max(250, delayMs));
    };

    const evaluate = () => {
      if (!enabled || firedRef.current) return;
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = IDLE_TIMEOUT_MS - elapsed;

      if (remaining <= 0) {
        firedRef.current = true;
        warningOpenRef.current = false;
        setWarningOpen(false);
        clearScheduled();
        onTimeoutRef.current?.();
        return;
      }

      if (remaining <= WARNING_BEFORE_MS) {
        if (!warningOpenRef.current) {
          warningOpenRef.current = true;
          setWarningOpen(true);
        }
        setRemainingSeconds(Math.max(1, Math.ceil(remaining / 1000)));
        scheduleNext(500);
        return;
      }

      if (warningOpenRef.current) {
        warningOpenRef.current = false;
        setWarningOpen(false);
      }
      scheduleNext(Math.min(remaining - WARNING_BEFORE_MS, 30_000));
    };

    evaluateRef.current = evaluate;

    const handleActivity = () => {
      // Once the countdown warning is shown, require explicit confirmation ("Stay signed in")
      // so accidental mouse movement does not silently dismiss the security prompt.
      if (warningOpenRef.current || firedRef.current) return;
      const ts = Date.now();
      if (ts - lastThrottleRef.current < 1000) return;
      lastThrottleRef.current = ts;
      lastActivityRef.current = ts;
      if (ts - lastStorageSyncRef.current >= 5000) {
        lastStorageSyncRef.current = ts;
        writeSharedActivity(ts);
      }
    };

    const handleStorage = (e) => {
      if (e.key === SESSION_HINT_KEY && !e.newValue) {
        firedRef.current = true;
        warningOpenRef.current = false;
        setWarningOpen(false);
        clearScheduled();
        onExternalLogoutRef.current?.();
        return;
      }
      if (e.key === LAST_ACTIVITY_KEY && e.newValue) {
        const synced = Number(e.newValue);
        if (Number.isFinite(synced) && synced > lastActivityRef.current) {
          lastActivityRef.current = synced;
          if (warningOpenRef.current && Date.now() - synced < IDLE_TIMEOUT_MS - WARNING_BEFORE_MS) {
            warningOpenRef.current = false;
            setWarningOpen(false);
            evaluate();
          }
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        evaluate();
      }
    };

    ACTIVITY_EVENTS.forEach((evt) => window.addEventListener(evt, handleActivity, { passive: true }));
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);
    evaluate();

    return () => {
      clearScheduled();
      ACTIVITY_EVENTS.forEach((evt) => window.removeEventListener(evt, handleActivity));
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, clearScheduled]);

  const staySignedIn = useCallback(() => {
    const ts = Date.now();
    lastActivityRef.current = ts;
    lastThrottleRef.current = ts;
    lastStorageSyncRef.current = ts;
    warningOpenRef.current = false;
    firedRef.current = false;
    writeSharedActivity(ts);
    setWarningOpen(false);
    evaluateRef.current();
  }, []);

  return {
    warningOpen,
    remainingSeconds,
    staySignedIn,
    idleMinutes: IDLE_TIMEOUT_MINUTES,
  };
}
