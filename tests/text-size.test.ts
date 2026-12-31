import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import { textSize } from '@/lib/text-size';

const phone = 'Mozilla/5.0 (Linux; Android 10; K) Chrome/124.0.0.0 Mobile Safari/537.36';
const normal = 'width=device-width, initial-scale=1, interactive-widget=resizes-content';

type Meta = { name: string; content: string };
type Change = { target: unknown; addedNodes: Meta[] };
/** A phone whose browser makes long text in the page `enlarged` times larger. */
function open(enlarged: number, userAgent = phone) {
  const metas: Meta[] = [{ name: 'viewport', content: normal }];
  const text = { style: { cssText: '', position: '' }, append() {}, remove() {} };
  const style = { touchAction: '' };
  const head = {
    append(meta: Meta) {
      const at = metas.indexOf(meta);
      if (at >= 0) metas.splice(at, 1);
      metas.push(meta);
    },
  };
  let watch: (changes: Change[]) => void = () => {};
  runInNewContext(textSize, {
    navigator: { userAgent },
    document: {
      head,
      documentElement: { append() {}, style },
      createElement: (tag: string) => (tag === 'meta' ? { name: '', content: '' } : text),
      createRange: () => ({
        setStart() {},
        setEnd() {},
        getBoundingClientRect: () => ({ width: 38.4 * (text.style.position ? 1 : enlarged) }),
      }),
      querySelector: () => metas[0],
    },
    MutationObserver: class {
      constructor(heard: typeof watch) {
        watch = heard;
      }
      observe() {}
    },
  });
  return {
    metas,
    style,
    /** The router puts the next page's words in the same tag. */
    go(content: string) {
      const [page] = metas;
      if (!page) throw new Error('The page has no viewport');
      page.content = content;
      watch([{ target: page, addedNodes: [] }]);
    },
    tell: (changes: Change[]) => watch(changes),
  };
}

it('leaves the page alone at the normal text size and outside Android', () => {
  expect(open(1).metas).toHaveLength(1);
  expect(open(1.3, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)').metas).toHaveLength(1);
});

it('makes the whole page larger by the text size set on the phone', () => {
  const { metas, style } = open(1.3);
  expect(metas.at(-1)?.content).toBe('initial-scale=1.3, interactive-widget=resizes-content');
  expect(style.touchAction).toBe('manipulation');
});

it('keeps the size, and the rest the next page asks for, when a link is followed', () => {
  const { metas, go } = open(1.5);
  go(normal.replace('resizes-content', 'resizes-visual'));
  expect(metas).toHaveLength(2);
  expect(metas.at(-1)?.content).toBe('initial-scale=1.5, interactive-widget=resizes-visual');
});

it('does not answer its own change, or one to another tag', () => {
  const { metas, tell } = open(1.5);
  const [page, own] = metas;
  if (!page || !own) throw new Error('No viewport');
  page.content = 'unread';
  tell([
    { target: {}, addedNodes: [own] },
    { target: {}, addedNodes: [{ name: 'description', content: '' }] },
  ]);
  expect(own.content).toContain('initial-scale=1.5');
  expect(own.content).not.toBe('unread');
});
