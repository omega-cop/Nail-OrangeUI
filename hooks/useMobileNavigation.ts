import { useLayoutEffect, useRef } from 'react';
import type { View } from '../types';

export function useMobileNavigation(view: View, salesTab: 'bills' | 'bookings') {
  const navigation = useRef<HTMLElement>(null);
  const content = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    if (!navigation.current || !content.current || !document.scrollingElement) return;
    const nav = navigation.current;
    const main = content.current;
    const root = document.scrollingElement;

    const mobile = matchMedia('(max-width: 1023px)');
    let source: Element = root;
    const positions = new WeakMap<Element, number>();
    let distance = 0;
    let frame = 0;
    let pending: Element | undefined;

    function position(element: Element) {
      return Math.max(0, Math.min(element.scrollTop, Math.max(0, element.scrollHeight - element.clientHeight)));
    }

    function syncControlOffset(hidden: boolean) {
      if (hidden) {
        main.style.setProperty('--nav-control-shift', nav.offsetHeight + 'px');
        main.style.setProperty('--nav-safe-bottom', getComputedStyle(nav).bottom);
      } else {
        main.style.removeProperty('--nav-control-shift');
        main.style.removeProperty('--nav-safe-bottom');
      }
    }

    function setHidden(hidden: boolean) {
      if (nav.inert === hidden) return;
      syncControlOffset(hidden);
      nav.toggleAttribute('data-scroll-hidden', hidden);
      nav.inert = hidden;
    }

    const resize = new ResizeObserver(() => {
      if (nav.inert) syncControlOffset(true);
    });
    resize.observe(nav);

    function reset() {
      distance = 0;
      positions.set(source, position(source));
      setHidden(false);
    }

    function update() {
      frame = 0;
      const element = pending;
      if (!mobile.matches || !element) return;
      if (element !== source) {
        source = element;
        distance = 0;
      }
      const next = position(element);
      const delta = next - (positions.get(element) ?? 0);
      positions.set(element, next);

      if (next <= 0) {
        reset();
      } else if (delta) {
        distance = Math.sign(delta) === Math.sign(distance) ? distance + delta : delta;
        if (distance >= 24 && !nav.querySelector(':focus-visible')) {
          setHidden(true);
          distance = 0;
        } else if (distance <= -12) {
          setHidden(false);
          distance = 0;
        }
      }
    }

    function onScroll(event: Event) {
      if (!mobile.matches) return;
      const target = event.target;
      if (target === document || target === root) pending = root;
      else if (target instanceof Element && main.contains(target) &&
        !target.closest('[role="dialog"], dialog, .fixed')) {
        if (target.scrollHeight <= target.clientHeight) return;
        pending = target;
      } else return;
      if (!frame) frame = requestAnimationFrame(update);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Tab' && nav.inert) reset();
    }

    reset();
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('keydown', onKeyDown);
    nav.addEventListener('click', reset);
    mobile.addEventListener('change', reset);

    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener('scroll', onScroll, true);
      document.removeEventListener('keydown', onKeyDown);
      nav.removeEventListener('click', reset);
      mobile.removeEventListener('change', reset);
      setHidden(false);
    };
  }, [view, salesTab]);

  return { navigation, content };
}
