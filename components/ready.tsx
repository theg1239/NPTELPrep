'use client';
import { useEffect, useLayoutEffect } from 'react';
import { copySelection } from '@/lib/copy';
import { watchFigures } from '@/lib/figures';

let hydrated = false;
let restoringUntil = 0;

/** True after initial hydration, so later client navigations can render long lists in chunks. */
export function isHydrated() {
  return hydrated;
}

/** True just after Back/Forward, when the full list is needed to restore scroll position. */
export function isRestoring() {
  return typeof performance !== 'undefined' && performance.now() < restoringUntil;
}

/** Tells the script in `lib/early.ts` that the page works, copies questions cleanly and retries broken figures. */
export function Ready() {
  useLayoutEffect(() => {
    window.dispatchEvent(new Event('hydrated'));
    // The router mounts after everything inside it.
    const timer = setTimeout(() => window.dispatchEvent(new Event('ready')));
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    hydrated = true;
    const onPop = () => {
      restoringUntil = performance.now() + 1000;
    };
    window.addEventListener('popstate', onPop);
    document.addEventListener('copy', copySelection);
    const stopFigures = watchFigures();
    return () => {
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('copy', copySelection);
      stopFigures();
    };
  }, []);
  return null;
}
