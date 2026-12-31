import { afterEach, expect, it, vi } from 'vitest';
import { skipFarRows } from '@/lib/far-rows';

afterEach(() => vi.unstubAllGlobals());

function page() {
  const frames: (() => void)[] = [],
    watched: Element[] = [];
  let see: (seen: { target: Element; isIntersecting: boolean }[]) => void = () => {},
    resized = () => {};
  const window = {
    innerWidth: 360,
    addEventListener: (_: string, act: () => void) => (resized = act),
    removeEventListener: () => (resized = () => {}),
  };
  vi.stubGlobal('window', window);
  vi.stubGlobal('document', { fonts: { ready: Promise.resolve() } });
  vi.stubGlobal('requestAnimationFrame', (act: () => void) => frames.push(act));
  vi.stubGlobal('cancelAnimationFrame', () => frames.splice(0));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(act: typeof see) {
        see = act;
      }
      observe(row: Element) {
        watched.push(row);
      }
      disconnect() {
        watched.splice(0);
      }
    }
  );
  function row() {
    const names = new Set<string>();
    const classList = {
      toggle: (name: string, on: boolean) => (on ? names.add(name) : names.delete(name)),
      remove: (name: string) => names.delete(name),
    };
    return { names, element: Object.assign(Object.create(null), { classList }) };
  }
  return {
    watched,
    row,
    see: (target: Element, isIntersecting: boolean) => see([{ target, isIntersecting }]),
    async draw() {
      for (const act of frames.splice(0)) act();
      await Promise.resolve();
    },
    turn(width: number) {
      window.innerWidth = width;
      resized();
    },
  };
}

it('skips a row only after it was laid out, and brings it back near the screen', async () => {
  const { watched, row, see, draw } = page(),
    { names, element } = row();
  const stop = skipFarRows([element]);
  expect(watched).toEqual([]);
  await draw();
  expect(watched).toEqual([element]);
  see(element, false);
  expect([...names]).toEqual(['far']);
  see(element, true);
  expect([...names]).toEqual([]);
  stop();
  expect(watched).toEqual([]);
});

it('lays every row out again when the phone is turned, not when its address bar moves', async () => {
  const { watched, row, see, draw, turn } = page(),
    { names, element } = row();
  skipFarRows([element]);
  await draw();
  see(element, false);
  turn(360);
  expect([...names]).toEqual(['far']);
  turn(740);
  expect([...names]).toEqual([]);
  expect(watched).toEqual([]);
  await draw();
  expect(watched).toEqual([element]);
});
