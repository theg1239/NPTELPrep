'use client';
import { useLayoutEffect } from 'react';

/** Tells the script in `lib/early.ts` that the page works. */
export function Ready() {
  useLayoutEffect(() => {
    window.dispatchEvent(new Event('hydrated'));
    // The router mounts after everything inside it.
    const timer = setTimeout(() => window.dispatchEvent(new Event('ready')));
    return () => clearTimeout(timer);
  }, []);
  return null;
}
