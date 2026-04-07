import { useState, useEffect } from 'react';

/**
 * Drop-in replacement for useState that persists to localStorage.
 * State survives page navigation and browser refreshes.
 *
 * Usage: const [result, setResult] = usePageState('okr_result', null);
 * Optional third arg: legacy key (without `dos:`) to read once if the new key is unset.
 */
export function usePageState(key, defaultValue, legacyKey = null) {
  const storageKey = `dos:${key}`;
  const legacyStorageKey = legacyKey ? `dos:${legacyKey}` : null;

  const [state, setState] = useState(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored !== null) return JSON.parse(stored);
      if (legacyStorageKey) {
        const old = localStorage.getItem(legacyStorageKey);
        if (old !== null) return JSON.parse(old);
      }
      return defaultValue;
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Ignore if localStorage is full
    }
  }, [state, storageKey]);

  return [state, setState];
}
