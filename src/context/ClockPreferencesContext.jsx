import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const STORAGE_KEY = 'clock_preferences_v1';

const DEFAULT_PREFS = {
  showClock: true,
  showSeconds: false,
  clockFormat: '12', // '12' | '24'
  /** IANA zone, e.g. Africa/Lagos; empty = browser local */
  timezone: '',
};

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_PREFS, ...parsed };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function persistPrefs(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch { /* ignore */ }
}

const ClockPreferencesContext = createContext(null);

export function ClockPreferencesProvider({ children }) {
  const [prefs, setPrefsState] = useState(loadPrefs);

  const setPrefs = useCallback((updates) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...updates };
      persistPrefs(next);
      return next;
    });
  }, []);

  const value = useMemo(() => ({ prefs, setPrefs }), [prefs, setPrefs]);

  return (
    <ClockPreferencesContext.Provider value={value}>
      {children}
    </ClockPreferencesContext.Provider>
  );
}

export function useClockPreferences() {
  const ctx = useContext(ClockPreferencesContext);
  if (!ctx) {
    throw new Error('useClockPreferences must be used within ClockPreferencesProvider');
  }
  return ctx;
}

export { DEFAULT_PREFS, STORAGE_KEY };
