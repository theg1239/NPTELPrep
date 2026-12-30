'use client';
import { useEffect, useLayoutEffect } from 'react';
import { copySelection } from '@/lib/copy';
import { watchFigures } from '@/lib/figures';

/** Tells the script in `lib/early.ts` that the page works, copies questions cleanly and retries broken figures. */
export function Ready() {
  useLayoutEffect(() => {
    window.dispatchEvent(new Event('hydrated'));
    // The router mounts after everything inside it.
    const timer = setTimeout(() => window.dispatchEvent(new Event('ready')));
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    document.addEventListener('copy', copySelection);
    const stopFigures = watchFigures();
    return () => {
      document.removeEventListener('copy', copySelection);
      stopFigures();
    };
  }, []);
  return null;
}
