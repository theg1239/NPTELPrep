import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const shipped = (path: string) => readFileSync(new URL(`../public/${path}`, import.meta.url));

it('ships every icon it lists, with one Android can cut to its own shape', () => {
  const { icons }: { icons: { src: string; type: string; sizes: string; purpose?: string }[] } =
    JSON.parse(shipped('manifest.webmanifest').toString());
  for (const { src, type, sizes } of icons) {
    const icon = shipped(src);
    if (type === 'image/png')
      expect(`${icon.readUInt32BE(16)}x${icon.readUInt32BE(20)}`).toBe(sizes);
  }
  expect(icons.filter(icon => icon.purpose === 'maskable')).toHaveLength(1);
});
