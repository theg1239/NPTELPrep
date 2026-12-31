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
