import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
import { retry, stay } from '@/lib/stay';

const here = 'https://nptelprep.in/courses/106106126';
/** Brings a byte every eight seconds. It ends after six, and goes quiet after fewer. */
function slowly(parts: number, signal?: AbortSignal | null) {
  let sent = 0;
  return new ReadableStream<Uint8Array>({
    start(body) {
      signal?.addEventListener('abort', () => body.error(new Error('Aborted')));
      const timer = setInterval(() => {
        if (sent++ < parts) body.enqueue(new Uint8Array(1));
        else clearInterval(timer);
        if (sent === 6 && parts === 6) body.close();
      }, 8000);
    },
  });
}
function page(onLine: boolean, connected = onLine, modern = true) {
  const navigation = new EventTarget(),
    listeners = new EventTarget();
  const shown = new Set<string>();
  const box = {
    textContent: '',
    classList: { add: shown.add.bind(shown), remove: shown.delete.bind(shown) },
  };
  const location = {
    origin: 'https://nptelprep.in',
    href: here,
    pathname: '/courses/106106126',
    assign: vi.fn(),
    replace: vi.fn(),
    reload: vi.fn(),
  };
  const back = vi.fn();
  const window: { fetch: typeof fetch; navigation?: EventTarget } = {
    fetch: (to, init) =>
      new Promise((resolve, reject) => {
        const parts = /^\/slow\/(\d+)/.exec(String(to))?.[1];
        if (parts) resolve(new Response(slowly(Number(parts), init?.signal)));
        init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
      }),
    ...(modern && { navigation }),
  };
  runInNewContext(stay, {
    window,
    navigation,
    navigator: { onLine },
    location,
    document: { getElementById: () => box },
    addEventListener: listeners.addEventListener.bind(listeners),
    dispatchEvent: back,
    PageTransitionEvent: Event,
    AbortController,
    AbortSignal,
    URL,
    setTimeout,
    clearTimeout,
    fetch: async () => {
      if (!connected) throw new TypeError('Failed to fetch');
    },
  });
  function leave(url: string, options: object = {}) {
    const event = Object.assign(new Event('navigate', { cancelable: true }), {
      navigationType: 'push',
      userInitiated: false,
      downloadRequest: null,
      destination: { url, sameDocument: false },
      ...options,
    });
    return navigation.dispatchEvent(event);
  }
  function click(link: object) {
    const event = new Event('click', { cancelable: true });
    Object.defineProperty(event, 'target', { value: { closest: () => link } });
    return listeners.dispatchEvent(event);
  }
  return { leave, click, location, box, shown, back, fetch: window.fetch };
}

it('keeps the page and says so when there is no connection', async () => {
  const { leave, box, shown, back } = page(false);
  expect(leave(here + '/week/2')).toBe(false);
  expect(box.textContent).toMatch(/offline/);
  expect(shown).toContain('up');
  await vi.waitFor(() => expect(back).toHaveBeenCalledOnce());
  const saving = { navigationType: 'replace', destination: { url: here, sameDocument: true } };
  leave(here, saving);
  expect(shown).toContain('up');
  leave(here + '/week/1', { destination: { url: here + '/week/1', sameDocument: true } });
  expect(shown).not.toContain('up');
});

it('keeps the page when the phone thinks it is connected but nothing arrives', async () => {
  const { leave, location, box } = page(true, false);
  expect(leave(here + '/week/2')).toBe(false);
  await vi.waitFor(() => expect(box.textContent).toMatch(/Could not connect/));
  expect(location.assign).not.toHaveBeenCalled();
});

it('goes on to the page once the connection is known to work', async () => {
  const { leave, location, box } = page(true);
  expect(leave(here + '/week/2')).toBe(false);
  await vi.waitFor(() => expect(location.assign).toHaveBeenCalledWith(here + '/week/2'));
  expect(leave(here + '/week/2')).toBe(true);
  expect(leave(here, { navigationType: 'reload' })).toBe(false);
  await vi.waitFor(() => expect(location.reload).toHaveBeenCalledOnce());
  expect(box.textContent).toBe('');
});

it('does not hold up a link the reader opened, or go to a page they have since left', async () => {
  const { leave, location } = page(true);
  expect(leave(here + '/week/2', { userInitiated: true })).toBe(true);
  expect(leave('https://accounts.google.com/')).toBe(true);
  leave(here + '/week/2');
  leave(here + '/week/1', { destination: { url: here + '/week/1', sameDocument: true } });
  await new Promise(resolve => setTimeout(resolve, 10));
  expect(location.assign).not.toHaveBeenCalled();
});

it('stops links in older browsers, and links that open a new tab, only while offline', () => {
  const link = { target: '', hash: '', pathname: '/about' };
  expect(page(false, false, false).click(link)).toBe(false);
  expect(page(true, true, false).click(link)).toBe(true);
  expect(page(false).click({ ...link, target: '_blank' })).toBe(false);
  // The router may still have this page, so it gets to try.
  expect(page(false).click(link)).toBe(true);
  const below = { target: '', hash: '#q2', pathname: '/courses/106106126' };
  expect(page(false, false, false).click(below)).toBe(true);
});

it('gives up on a page request that gets no answer, and leaves other requests alone', async () => {
  vi.useFakeTimers();
  try {
    const { fetch } = page(true);
    const ended = vi.fn();
    fetch('/courses/106106126/week/2?_rsc=abc').catch(ended);
    const left = new AbortController();
    const dropped = vi.fn();
    fetch('/about?_rsc=abc', { signal: left.signal }).catch(dropped);
    const other = vi.fn();
    fetch('/course-index.json?weeks').catch(other);
    left.abort();
    await vi.advanceTimersByTimeAsync(9_000);
    expect(dropped).toHaveBeenCalledOnce();
    expect(ended).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(ended).toHaveBeenCalledOnce();
    expect(other).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});

it('lets a page take its time while it still arrives, and gives up on one that stops', async () => {
  vi.useFakeTimers();
  try {
    const whole = vi.fn(),
      stopped = vi.fn();
    const { fetch } = page(true);
    void fetch('/slow/6?_rsc=abc')
      .then(answer => answer.arrayBuffer())
      .then(({ byteLength }) => whole(byteLength));
    fetch('/slow/2?_rsc=abc').catch(stopped);
    await vi.advanceTimersByTimeAsync(25_000);
    expect(stopped).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(stopped).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(whole).toHaveBeenCalledWith(6);
  } finally {
    vi.useRealTimers();
  }
});

it('loads the page again, once, when the router puts its own error page there', () => {
  const root = { dataset: {}, id: '' };
  const reload = vi.fn();
  const kept = new Map<string, string>();
  let changed = () => {};
  runInNewContext(retry, {
    self: {},
    document: Object.assign(new EventTarget(), {
      documentElement: root,
      getElementsByTagName: () => [],
      getElementById: () => null,
    }),
    addEventListener: () => {},
    location: { origin: 'https://nptelprep.in', reload },
    sessionStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: unknown) => kept.set(key, String(value)),
    },
    MutationObserver: class {
      constructor(callback: () => void) {
        changed = callback;
      }
      observe() {}
    },
    PerformanceObserver: class {
      observe() {}
    },
    setTimeout: () => 0,
    clearTimeout,
    setInterval: () => 0,
    clearInterval,
  });
  changed();
  expect(reload).not.toHaveBeenCalled();
  root.id = '__next_error__';
  changed();
  changed();
  expect(reload).toHaveBeenCalledOnce();
});

it('does not show a stalled-page error once the HTML has arrived while scripts are still loading', () => {
  vi.useFakeTimers();
  try {
    const dataset: Record<string, string> = {};
    const doc = new EventTarget();
    const rsc = { done: false };
    let offline = false;
    const win = new EventTarget();
    const selfObj = { [Symbol.for('vinext.navigationRuntime')]: { bootstrap: { rsc } } };
    runInNewContext(retry, {
      self: selfObj,
      document: Object.assign(doc, {
        documentElement: { dataset, id: '' },
        getElementsByTagName: () => ({ length: 50 }),
        getElementById: (id: string) => (id === 'offline' && offline ? {} : null),
      }),
      addEventListener: win.addEventListener.bind(win),
      HTMLScriptElement: class {},
      MutationObserver: class {
        observe() {}
      },
      PerformanceObserver: class {
        observe() {}
      },
      location: { origin: 'https://nptelprep.in', reload: vi.fn() },
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout,
    });
    // Document finishes streaming (offline toast + RSC done) before slow module scripts finish.
    offline = true;
    rsc.done = true;
    vi.advanceTimersByTime(18_000);
    expect('scriptError' in dataset).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it('still shows a stalled-page error when the HTML stops growing before finishing', () => {
  vi.useFakeTimers();
  try {
    const dataset: Record<string, string> = {};
    const doc = new EventTarget();
    const win = new EventTarget();
    runInNewContext(retry, {
      self: {},
      document: Object.assign(doc, {
        documentElement: { dataset, id: '' },
        getElementsByTagName: () => ({ length: 50 }),
        getElementById: () => null,
      }),
      addEventListener: win.addEventListener.bind(win),
      HTMLScriptElement: class {},
      MutationObserver: class {
        observe() {}
      },
      PerformanceObserver: class {
        observe() {}
      },
      location: { origin: 'https://nptelprep.in', reload: vi.fn() },
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout,
    });
    vi.advanceTimersByTime(12_000);
    expect('scriptError' in dataset).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});

it('offers to load the page again when a script gets no answer, until it comes after all', () => {
  vi.useFakeTimers();
  try {
    const dataset: Record<string, string> = {};
    const win = new EventTarget();
    let arrive = () => {};
    runInNewContext(retry, {
      self: {},
      document: Object.assign(new EventTarget(), {
        documentElement: { dataset, id: '' },
        getElementsByTagName: () => ({ length: 50 }),
        getElementById: () => ({}),
      }),
      addEventListener: win.addEventListener.bind(win),
      MutationObserver: class {
        observe() {}
      },
      PerformanceObserver: class {
        constructor(callback: () => void) {
          arrive = callback;
        }
        observe() {}
        disconnect() {}
      },
      location: { origin: 'https://nptelprep.in', reload: vi.fn() },
      setInterval,
      clearInterval,
      setTimeout,
      clearTimeout,
    });
    // A slow connection that still brings something is left alone.
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(15_000);
      arrive();
    }
    expect('late' in dataset).toBe(false);
    vi.advanceTimersByTime(21_000);
    expect('late' in dataset).toBe(true);
    win.dispatchEvent(new Event('hydrated'));
    expect('late' in dataset).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect('late' in dataset).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
