'use client';
import { useEffect, useLayoutEffect } from 'react';
import { copySelection } from '@/lib/copy';

/** Tells the script in `lib/early.ts` that the page works, and copies questions as they read. */
export function Ready() {
  useLayoutEffect(() => {
    window.dispatchEvent(new Event('hydrated'));
    // The router mounts after everything inside it.
    const timer = setTimeout(() => window.dispatchEvent(new Event('ready')));
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    document.addEventListener('copy', copySelection);
    return () => document.removeEventListener('copy', copySelection);
  }, []);
  return null;
}
