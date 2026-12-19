import { useCallback, useEffect, useRef, useState } from 'react';

export function usePersistedState<T>(key: string, read: () => T) {
  const [value, setValue] = useState(read);
  const current = useRef(value);

  const persist = useCallback((update: (previous: T) => T): boolean => {
    const next = update(current.current);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch (error) {
      console.error('Error saving local workspace data', error);
      return false;
    }
    current.current = next;
    setValue(next);
    return true;
  }, [key]);

  useEffect(() => {
    // Keep defaults (including generated catalog IDs) stable across reloads.
    persist(previous => previous);
  }, [persist]);

  return [value, persist] as const;
}
