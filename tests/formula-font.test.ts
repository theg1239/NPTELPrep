import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
import { formulaFont } from '@/lib/formula-font';

const phone = 'Mozilla/5.0 (Linux; Android 10; K) Chrome/124.0.0.0 Mobile Safari/537.36';

function open(pathname: string, userAgent = phone) {
  const dataset: Record<string, string> = {},
    append = vi.fn(),
    load = vi.fn(async () => []);
  let loaded = () => {};
  runInNewContext(formulaFont, {
    navigator: { userAgent },
    location: { pathname },
    document: {
      documentElement: { dataset },
      createElement: () => ({}),
      head: { append },
      fonts: { load },
    },
    addEventListener: (_: string, heard: () => void) => (loaded = heard),
  });
  return { dataset, append, load, finish: () => loaded() };
}

it('asks for the font of formulas at once where there are questions', () => {
  for (const path of ['week/3', 'week/3/answers', 'quiz', 'flashcards']) {
    const { dataset, append } = open('/courses/108107112/' + path);
    expect(dataset).toHaveProperty('android');
    expect(append).toHaveBeenCalledWith(expect.objectContaining({ href: '/formula.woff2' }));
  }
});
it('gets it on other pages once they have loaded', () => {
  const { append, load, finish } = open('/courses/108107112');
  expect(append).not.toHaveBeenCalled();
  expect(load).not.toHaveBeenCalled();
  finish();
  expect(load).toHaveBeenCalledWith('1em Formula');
});
it('leaves phones and computers that have such a font alone', () => {
  const { dataset, append, load, finish } = open('/courses/108107112/week/3', 'iPhone');
  finish();
  expect(dataset).toEqual({});
  expect(append).not.toHaveBeenCalled();
  expect(load).not.toHaveBeenCalled();
});
