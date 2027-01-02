import { globSync, readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { inlineStyle, withoutStyles } from '@/worker/styles';

async function inline(href: string, answer: () => Promise<Response>) {
  const before = vi.fn(),
    setAttribute = vi.fn();
  const assets = { fetch: vi.fn(answer), connect: vi.fn() };
  const link = { getAttribute: () => href, before, setAttribute };
  await inlineStyle(link, assets);
  await inlineStyle(link, assets);
  return { before, setAttribute, asked: assets.fetch.mock.calls.length };
}

it('puts a style in the page, reads it once, and leaves its link for React', async () => {
  const { before, setAttribute, asked } = await inline(
    '/_next/static/css/a.css',
    async () => new Response('b{color:red}')
  );
  expect(before).toHaveBeenLastCalledWith('<style data-precedence="inline">b{color:red}</style>', {
    html: true,
  });
  expect(setAttribute).toHaveBeenLastCalledWith('disabled', '');
  expect(asked).toBe(1);
});

it('keeps the link when the style cannot be read, and asks again for the next page', async () => {
  for (const answer of [
    async () => new Response(null, { status: 404 }),
    async () => {
      throw new Error('offline');
    },
  ]) {
    const { before, setAttribute, asked } = await inline('/_next/static/css/lost.css', answer);
    expect(before).not.toHaveBeenCalled();
    expect(setAttribute).not.toHaveBeenCalled();
    expect(asked).toBe(2);
  }
});

it('does not ask for the styles ahead as well', () => {
  const font = '</source.woff2>; rel=preload; as="font"; crossorigin="anonymous"';
  const style = '</_next/static/css/a.css>; rel=preload; as="style"';
  expect(withoutStyles(font + ', ' + style)).toBe(font);
  expect(withoutStyles(style)).toBe('');
});

// A page's own stylesheet stays in the tab after a link to another page.
it('gives page stylesheets names that no other page uses', () => {
  const shared = globSync('{app,components,lib}/**/*.{tsx,css}');
  const sheets = globSync('app/**/*.css').filter(file => file !== 'app/globals.css');
  expect(sheets).not.toHaveLength(0);
  for (const sheet of sheets) {
    const folder = sheet.slice(0, sheet.lastIndexOf('/') + 1);
    const others = shared
      .filter(file => !file.startsWith(folder))
      .map(file => readFileSync(file, 'utf8'))
      .join('\n');
    const parents: string[] = [];
    for (const [part] of readFileSync(sheet, 'utf8')
      .replace(/\/\*[^]*?\*\//g, '')
      .matchAll(/[^{};]*[{};]/g)) {
      if (part.endsWith('}')) parents.pop();
      if (!part.endsWith('{')) continue;
      const rule = part.slice(0, -1).trim();
      if (!rule.startsWith('@') && parents.every(parent => parent.startsWith('@')))
        for (const selector of rule.split(/,(?![^(]*\))/)) {
          const first = /^\s*\.([\w-]+)/.exec(selector)?.[1];
          expect(first, sheet + ': ' + selector).toBeDefined();
          expect(
            new RegExp(`(?:\\.|className="(?:[^"]* )?)${first}(?![\\w-])`).test(others),
            `${sheet}: .${first} is used elsewhere`
          ).toBe(false);
        }
      parents.push(rule);
    }
  }
});

// The font draws them beside the letter, so that saḥ reads as sah.
it('leaves letters with a separate accent to the font of the device', () => {
  const [face = ''] = readFileSync('app/globals.css', 'utf8').match(/@font-face[^}]*/) ?? [];
  const ranges = Array.from(
    face.matchAll(/U\+([\dA-F]+)-([\dA-F]+)/g),
    ([, from = '', to = '']) => [parseInt(from, 16), parseInt(to, 16)]
  );
  const covers = (letter: string) =>
    ranges.some(([from = 0, to = 0]) => {
      const code = letter.codePointAt(0) ?? 0;
      return code >= from && code <= to;
    });
  expect(['a', 'é', 'π', '’', '₹'].every(covers)).toBe(true);
  expect(['\u0302', '\u0323', '\u0307'].some(covers)).toBe(false);
});
