import { createContext, useContext, useLayoutEffect, useRef } from 'react';

export const SessionDraftContext = createContext<{
  register(key: symbol, dirty: boolean, active: boolean): void;
  activeDrafts: Set<symbol>;
} | null>(null);

export function useSessionDraft(dirty: boolean, active = true) {
  const context = useContext(SessionDraftContext);
  const token = useRef(Symbol());
  useLayoutEffect(() => {
    if (active) token.current = Symbol();
  }, [active]);
  useLayoutEffect(() => {
    if (!context || (!active && !dirty)) return;
    const key = token.current;
    context.register(key, dirty, active);
    return () => context.register(key, false, false);
  }, [context, dirty, active]);
}
