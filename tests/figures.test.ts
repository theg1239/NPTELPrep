import { afterEach, expect, it, vi } from 'vitest';
import { reloadFigure, watchFigures } from '@/lib/figures';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

class FakeImg extends EventTarget {
  isConnected = true;
  complete = true;
  naturalWidth = 0;
  attrs = new Map<string, string>();
  reloads = 0;
  constructor(src: string) {
    super();
    this.attrs.set('src', src);
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
    if (name === 'src') this.reloads++;
  }
}

it('reloads only figure images by clearing and restoring src', () => {
  const fig = new FakeImg('/figures/abc.webp');
  const other = new FakeImg('/share.png');
  expect(reloadFigure(other, fn => fn())).toBe(false);
  expect(reloadFigure(fig, fn => fn())).toBe(true);
  expect(fig.reloads).toBe(1);
  expect(fig.getAttribute('src')).toBe('/figures/abc.webp');
});

it('retries broken figures when the browser comes back online and bounds online blips', () => {
  vi.useFakeTimers();
  let onLine = false;
  const broken = new FakeImg('/figures/one.webp');
  const loaded = new FakeImg('/figures/two.webp');
  loaded.naturalWidth = 200;
  const doc = new EventTarget();
  const win = new EventTarget();

  vi.stubGlobal('HTMLImageElement', FakeImg);
  vi.stubGlobal('navigator', {
    get onLine() {
      return onLine;
    },
  });
  vi.stubGlobal(
    'document',
    Object.assign(doc, {
      visibilityState: 'visible',
      querySelectorAll: () => [broken, loaded],
    })
  );
  vi.stubGlobal('window', win);

  const stop = watchFigures();
  // Offline at start: nothing retried yet.
  vi.runAllTimers();
  expect(broken.reloads).toBe(0);
  expect(loaded.reloads).toBe(0);

  // Reconnect: broken figure reloads, already-loaded figure is untouched.
  onLine = true;
  win.dispatchEvent(new Event('online'));
  vi.runAllTimers();
  expect(broken.reloads).toBe(1);
  expect(loaded.reloads).toBe(0);

  // While online it is asked for again six times, each after twice the wait.
  const fail = () => {
    const e = new Event('error');
    Object.defineProperty(e, 'target', { value: broken });
    doc.dispatchEvent(e);
  };
  for (const [i, wait] of [1500, 3000, 6000, 12_000, 24_000, 48_000].entries()) {
    fail();
    vi.advanceTimersByTime(wait - 100);
    expect(broken.reloads).toBe(1 + i);
    vi.advanceTimersByTime(200);
    expect(broken.reloads).toBe(2 + i);
  }
  fail();
  vi.advanceTimersByTime(600_000);
  expect(broken.reloads).toBe(7);

  stop();
});
