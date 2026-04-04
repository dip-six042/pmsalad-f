// ─────────────────────────────────────────────────────────────────────────────
// useTerminology — personalised task vs ticket vocabulary
//
// Default system language is "task". Users can switch to "ticket" in Settings.
// "dependency" and "approval" are never affected by this preference.
//
// Usage:
//   const { T, Ts, TC, TsC } = useTerminology();
//   T   = singular lowercase  → "task" or "ticket"
//   Ts  = plural lowercase    → "tasks" or "tickets"
//   TC  = singular capitalised→ "Task" or "Ticket"
//   TsC = plural capitalised  → "Tasks" or "Tickets"
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useEffect } from 'react';

const PREF_KEY = 'dos_term_pref';
const CHANGE_EVENT = 'dos_term_pref_change';

/** Call this (and only this) to persist a new preference. */
export function setTermPref(pref) {
  localStorage.setItem(PREF_KEY, pref === 'ticket' ? 'ticket' : 'task');
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
}

export function getTermPref() {
  return localStorage.getItem(PREF_KEY) === 'ticket' ? 'ticket' : 'task';
}

export function useTerminology() {
  const [pref, setPref] = useState(getTermPref);

  useEffect(() => {
    const handler = () => setPref(getTermPref());
    window.addEventListener(CHANGE_EVENT, handler);
    return () => window.removeEventListener(CHANGE_EVENT, handler);
  }, []);

  const isTicket = pref === 'ticket';
  return {
    T:   isTicket ? 'ticket'  : 'task',
    Ts:  isTicket ? 'tickets' : 'tasks',
    TC:  isTicket ? 'Ticket'  : 'Task',
    TsC: isTicket ? 'Tickets' : 'Tasks',
  };
}
