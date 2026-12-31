type FigureImage = {
  isConnected: boolean;
  getAttribute(name: string): string | null;
  removeAttribute(name: string): unknown;
  setAttribute(name: string, value: string): unknown;
};

/** Reloads a broken `/figures/` image without changing its immutable URL. */
export function reloadFigure(
  img: FigureImage,
  schedule: (fn: () => void) => void = fn => {
    setTimeout(fn, 0);
  }
) {
  const src = img.getAttribute('src');
  if (!src?.startsWith('/figures/')) return false;
  img.removeAttribute('src');
  schedule(() => {
    if (img.isConnected) img.setAttribute('src', src);
  });
  return true;
}

/**
 * Browsers do not retry an `<img>` that failed while offline once the connection returns.
 * This reloads broken question figures on reconnect, on tab wake, and a few times by itself, each
 * after twice the wait, as a weak signal can last a minute without the phone calling it offline.
 */
export function watchFigures() {
  const tries = new WeakMap<Element, number>();
  const timers = new Set<ReturnType<typeof setTimeout>>();

  function retryBroken(reset: boolean) {
    if (!navigator.onLine) return;
    for (const img of document.querySelectorAll<HTMLImageElement>('img[src^="/figures/"]')) {
      if (!img.complete || img.naturalWidth > 0) continue;
      if (reset) tries.delete(img);
      reloadFigure(img);
    }
  }

  function onError(event: Event) {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.getAttribute('src')?.startsWith('/figures/'))
      return;
    if (!navigator.onLine) return;
    const count = (tries.get(img) ?? 0) + 1;
    if (count > 6) return;
    tries.set(img, count);
    const timer = setTimeout(
      () => {
        timers.delete(timer);
        if (img.isConnected && img.complete && img.naturalWidth === 0 && navigator.onLine)
          reloadFigure(img);
      },
      750 * 2 ** count
    );
    timers.add(timer);
  }

  function onOnline() {
    retryBroken(true);
  }

  function onVisible() {
    if (document.visibilityState === 'visible') retryBroken(true);
  }

  document.addEventListener('error', onError, true);
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  retryBroken(true);

  return () => {
    document.removeEventListener('error', onError, true);
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  };
}
