import { useState, useEffect } from 'react';

/**
 * Drop-in replacement for useState that persists to localStorage.
 * State survives page navigation and browser refreshes.
 *
 * Usage: const [result, setResult] = usePageState('okr_result', null);
 */
export function usePageState(key, defaultValue) {
  const storageKey = `dos:${key}`;

  const [state, setState] = useState(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored !== null ? JSON.parse(stored) : defaultValue;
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
