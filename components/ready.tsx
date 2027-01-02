'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { preparePrint } from '@/lib/print';
import { copySelection } from '@/lib/copy';
import { watchFigures } from '@/lib/figures';
import { followTranslator } from '@/lib/translated';

let hydrated = false;
let arriving = false;
let restoringUntil = 0;

/** True after initial hydration, so later client navigations can render long lists in chunks. */
export function isHydrated() {
  return hydrated;
}

/** True from Back/Forward until its page has arrived, when the full list is needed to restore scroll position. */
export function isRestoring() {
  if (typeof window === 'undefined') return false;
  // The router draws a page it still has in its own listener, before the one below has run.
  return arriving || window.event?.type === 'popstate' || performance.now() < restoringUntil;
}

/**
 * How far down this page was when it was left. The router saves that for a link. A sheet saves it as
 * `place`, as Safari and Firefox lose it when the sheet leads to another page.
 */
export function savedPlace(state: unknown) {
  if (typeof state !== 'object' || !state) return undefined;
  const { __vinext_scrollY: left, place }: { __vinext_scrollY?: unknown; place?: unknown } = state;
  const y = Number(left ?? place);
  return Number.isFinite(y) ? y : undefined;
}

/** Tells the script in `lib/early.ts` that the page works, copies questions cleanly, retries broken figures and works in translated pages. */
export function Ready() {
  const path = usePathname();
  const shown = useRef(path);
  // The router stops looking for the old place after about a second, before a slow page is there.
  useLayoutEffect(() => {
    shown.current = path;
    if (!arriving) return;
    arriving = false;
    restoringUntil = performance.now() + 1000;
    const place = savedPlace(history.state);
    if (place !== undefined) window.scrollTo(window.scrollX, place);
  }, [path]);
  useLayoutEffect(() => {
    followTranslator(Node.prototype);
    window.dispatchEvent(new Event('hydrated'));
    // The router mounts after everything inside it.
    const timer = setTimeout(() => window.dispatchEvent(new Event('ready')));
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    hydrated = true;
    const onPop = () => {
      arriving = location.pathname !== shown.current;
      restoringUntil = performance.now() + 1000;
      // The sheet closed again, and the page under it can be scrolled from here on.
      if (!arriving && history.state?.place !== undefined)
        history.replaceState({ ...history.state, place: undefined }, '');
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('beforeprint', preparePrint);
    document.addEventListener('copy', copySelection);
    const stopFigures = watchFigures();
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('beforeprint', preparePrint);
      document.removeEventListener('copy', copySelection);
      stopFigures();
    };
  }, []);
  return null;
}
