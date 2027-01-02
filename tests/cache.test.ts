import { it, expect } from 'vitest';
import { publicLoad, publicRequest, canStore } from '@/worker/cache';
import { isFigureKey } from '@/lib/validate';

const page = 'https://example.test/courses/106106126';
it('renders shared pages without cookies, and rejects a response that starts a session', () => {
  const request = new Request(page, { headers: { cookie: '_ga=abc; preference=123' } });
  expect(publicRequest(request)?.headers.get('cookie')).toBeNull();
  expect(canStore(new Response('public', { headers: { 'Content-Type': 'text/html' } }))).toBe(true);
  expect(
    canStore(new Response('private', { headers: { 'Set-Cookie': 'next-auth.session-token=123' } }))
  ).toBe(false);
});
it.each([
  'next-auth.session-token=signed',
  '_ga=x; __Secure-next-auth.session-token.0=signed',
  'next-auth.session-token.1=signed',
])('excludes signed session %s from cache reads and writes', cookie => {
  const request = new Request(page, { headers: { cookie } });
  expect(publicRequest(request)).toBeNull();
});
it.each(['/quiz/quick', '/quiz/timed', '/discussions', '/practice?week=1'])(
  'never caches %s',
  path => {
    expect(publicRequest(new Request(page + path))).toBeNull();
  }
);
it('bypasses tracked URLs for prefetch, HEAD and server component requests', () => {
  const tracked = page + '?utm_source=email&gclid=123&igsh=MzRl&mibextid=a&srsltid=b';
  expect(publicRequest(new Request(tracked))?.url).toBe(page);
  expect(publicRequest(new Request(tracked, { method: 'HEAD' }))).toBeNull();
  for (const name of [
    'purpose',
    'sec-purpose',
    'next-router-prefetch',
    'next-router-segment-prefetch',
    'rsc',
    'authorization',
  ]) {
    expect(publicRequest(new Request(tracked, { headers: { [name]: 'prefetch' } }))).toBeNull();
  }
});

it('accepts only the exact content-addressed WebP path', () => {
  const key = 'figures/' + 'a'.repeat(64) + '.webp';
  expect(isFigureKey(key)).toBe(true);
  for (const invalid of [
    key.slice(1),
    key + '/',
    key.toUpperCase(),
    'figures/%2f' + 'a'.repeat(63) + '.webp',
    'figures/' + 'a'.repeat(63) + '.webp',
    'figures/g' + 'a'.repeat(63) + '.webp',
  ])
    expect(isFigureKey(invalid)).toBe(false);
});

it('shares an in-app page load between signed-out visitors in the same layout state', () => {
  const load = (path: string, headers: Record<string, string> = {}) =>
    publicLoad(new Request(page + path, { headers: { rsc: '1', ...headers } }));
  const plain = load('/lectures?_rsc=abc', { cookie: '_ga=1' });
  expect(plain?.request.headers.get('cookie')).toBeNull();
  expect(plain?.key).not.toBe(publicRequest(new Request(page + '/lectures'))?.url);
  for (const name of ['x-vinext-rsc-state-fingerprint', 'x-vinext-mounted-layouts'])
    expect(load('/lectures?_rsc=abc', { [name]: 'other' })?.key).not.toBe(plain?.key);
  for (const path of [
    '/lectures',
    '/lectures?_rsc=abc&x=1',
    '/discussions?_rsc=abc',
    '/quiz?_rsc=abc',
  ])
    expect(load(path), path).toBeNull();
  for (const name of ['authorization', 'next-action', 'next-router-prefetch'])
    expect(load('/lectures?_rsc=abc', { [name]: '1' }), name).toBeNull();
  expect(load('/lectures?_rsc=abc', { cookie: 'next-auth.session-token=signed' })).toBeNull();
  expect(publicLoad(new Request(page + '/lectures?_rsc=abc'))).toBeNull();
});

it('shares subject and answer pages, and not a sorted list', () => {
  const site = 'https://example.com';
  for (const path of ['/subjects/computer-science', '/courses/106106126/week/2/answers'])
    expect(publicRequest(new Request(site + path + '?utm_source=x'))?.url).toBe(site + path);
  for (const path of ['/subjects/computer-science?sort=questions', '/courses?subject=106'])
    expect(publicRequest(new Request(site + path))).toBeNull();
});

it('shares public institute, teacher and guide pages without private query strings', () => {
  for (const path of [
    '/score-calculator',
    '/semester',
    '/semester/exam-dates',
    '/semester/8-week-courses',
    '/institutes',
    '/institutes/iit-madras',
    '/professors/a-rao-iit-madras',
    '/guides',
    '/guides/week-1',
  ]) {
    const url = 'https://example.com' + path;
    expect(publicRequest(new Request(url))?.url).toBe(url);
    expect(publicRequest(new Request(url + '?preview=1'))).toBeNull();
  }
});
