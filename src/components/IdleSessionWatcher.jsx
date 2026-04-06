import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X } from 'lucide-react';
import {
  clearSession,
  getAccessToken,
  redirectToLoginAfterSessionExpired,
} from '../lib/apiClient';
import { queryClient } from '../lib/queryClient';

const WARN_BEFORE_MS = 2 * 60 * 1000; // show dialog 2 minutes before logout
const ACTIVITY_THROTTLE_MS = 2000;
const TICK_MS = 1000;

function parseIdleMinutes() {
  const raw = import.meta.env.VITE_IDLE_LOGOUT_MINUTES;
  if (raw === '' || raw === undefined || raw === null) return 30;
  const n = Number.parseInt(String(raw), 10);
  if (Number.isNaN(n) || n <= 0) return 0;
  return Math.min(n, 24 * 60); // cap at 24h worth of minutes
}

const IDLE_MINUTES = parseIdleMinutes();
const IDLE_MS = IDLE_MINUTES * 60 * 1000;

const ACTIVITY_EVENTS = ['mousedown', 'mousemove', 'keydown', 'click', 'scroll', 'touchstart', 'wheel'];

/**
 * After VITE_IDLE_LOGOUT_MINUTES of no input (default 30), shows a warning, then signs out.
 * Set VITE_IDLE_LOGOUT_MINUTES=0 to disable.
 */
export default function IdleSessionWatcher() {
  const lastActivityRef = useRef(Date.now());
  const lastThrottleRef = useRef(0);
  const logoutDoneRef = useRef(false);
  const [warningOpen, setWarningOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const performLogout = useCallback(() => {
    if (logoutDoneRef.current) return;
    logoutDoneRef.current = true;
    setWarningOpen(false);
    clearSession();
    queryClient.clear();
    redirectToLoginAfterSessionExpired();
  }, []);

  const staySignedIn = useCallback(() => {
    lastActivityRef.current = Date.now();
    lastThrottleRef.current = Date.now();
    setWarningOpen(false);
  }, []);

  useEffect(() => {
    if (!IDLE_MS) return undefined;

    const bump = () => {
      const now = Date.now();
      if (now - lastThrottleRef.current < ACTIVITY_THROTTLE_MS) return;
      lastThrottleRef.current = now;
      lastActivityRef.current = now;
    };

    const opts = { capture: true, passive: true };
    ACTIVITY_EVENTS.forEach((name) => document.addEventListener(name, bump, opts));
    return () => ACTIVITY_EVENTS.forEach((name) => document.removeEventListener(name, bump, opts));
  }, []);

  useEffect(() => {
    if (!IDLE_MS) return undefined;
    if (!getAccessToken()) return undefined;

    const id = window.setInterval(() => {
      if (!getAccessToken()) return;
      const idle = Date.now() - lastActivityRef.current;
      if (idle >= IDLE_MS) {
        performLogout();
        return;
      }
      if (idle >= IDLE_MS - WARN_BEFORE_MS) {
        setWarningOpen(true);
        setSecondsLeft(Math.max(1, Math.ceil((IDLE_MS - idle) / 1000)));
      } else {
        setWarningOpen(false);
      }
    }, TICK_MS);

    return () => window.clearInterval(id);
  }, [performLogout]);

  useEffect(() => {
    if (!warningOpen || !IDLE_MS) return undefined;
    function onKey(e) {
      if (e.key === 'Escape') staySignedIn();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [warningOpen, staySignedIn]);

  if (!IDLE_MS || !warningOpen) return null;

  const mm = Math.floor(secondsLeft / 60);
  const ss = secondsLeft % 60;
  const timeLabel = mm > 0 ? `${mm}m ${ss}s` : `${ss}s`;

  return (
    <div className="fixed inset-0 z-[250] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/45 backdrop-blur-sm" aria-hidden />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-session-title"
        aria-describedby="idle-session-desc"
        className="relative w-full max-w-md rounded-2xl border border-dos-border bg-dos-surface shadow-2xl ring-1 ring-black/5"
      >
        <div className="flex items-start justify-between gap-3 border-b border-dos-border px-5 py-4">
          <div>
            <h2 id="idle-session-title" className="text-sm font-semibold text-dos-text">
              Still there?
            </h2>
            <p id="idle-session-desc" className="mt-2 text-xs text-dos-muted leading-relaxed">
              You have been inactive. For your security you will be signed out in{' '}
              <span className="font-mono font-semibold text-dos-text">{timeLabel}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={staySignedIn}
            className="shrink-0 rounded-lg p-1 text-dos-muted hover:bg-dos-surface2 hover:text-dos-text"
            aria-label="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-dos-border/60 bg-dos-surface2/20 px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={performLogout}
            className="rounded-xl px-4 py-2.5 text-xs font-medium text-dos-muted hover:bg-dos-surface2 hover:text-dos-text transition-colors"
          >
            Log out now
          </button>
          <button
            type="button"
            onClick={staySignedIn}
            className="rounded-xl bg-dos-accent px-4 py-2.5 text-xs font-semibold text-white hover:bg-dos-accent/90 transition-colors"
          >
            Stay signed in
          </button>
        </div>
      </div>
    </div>
  );
}
