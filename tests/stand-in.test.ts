import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
import { standIn } from '@/lib/stand-in';

const faces = [
  ...readFileSync('app/globals.css', 'utf8').matchAll(/@font-face \{\s*font-family: ([^;]+);/g),
].map(([, family = '']) => family);

function open(firefox: boolean) {
  // Only some of these fonts are on any one device.
  const fonts = faces.map(family => ({
    family,
    load: vi.fn(() =>
      family.includes('Android') ? Promise.reject(new Error()) : Promise.resolve()
    ),
  }));
  runInNewContext(standIn, { CSS: { supports: () => firefox }, document: { fonts } });
  return fonts.filter(font => font.load.mock.calls.length).map(font => font.family);
}

it('readies the stand-in fonts in Firefox, which would not use them while Source downloads', () => {
  expect(faces).toContain('Source');
  expect(open(true)).toEqual(faces.filter(family => family.startsWith('Stand-in')));
  expect(open(true)).toHaveLength(4);
});

it('leaves the fonts to the other browsers, which ask for them by themselves', () => {
  expect(open(false)).toEqual([]);
});
