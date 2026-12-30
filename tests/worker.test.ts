import { afterEach, expect, it, vi } from 'vitest';
import { env } from 'cloudflare:workers';
import worker from '@/worker';
import { catalog } from './fixtures';

vi.mock('cloudflare:workers', () => ({
  env: { COURSE_DATA: { get: async () => ({ json: async () => catalog }) } },
}));
vi.mock('vinext/server/app-router-entry', () => ({
  default: {
    fetch: async (request: Request) =>
      new Response(request.headers.get('cookie') ?? 'anonymous', {
        headers: { 'content-type': 'text/html' },
      }),
  },
}));
afterEach(() => {
  vi.unstubAllGlobals();
});

it('never writes or replays a signed-in render through the Worker cache', async () => {
  vi.stubGlobal('__WORKER_BUILD_ID__', 'test');
  const cached = new Map<string, Response>();
  const put = vi.fn(async (key: string, value: Response) => {
    cached.set(key, value);
  });
  const match = vi.fn(async (key: string) => cached.get(key)?.clone());
  vi.stubGlobal('caches', { open: async () => ({ put, match }) });
  const visit = async (cookie: string) => {
    const tasks: Promise<unknown>[] = [];
    const res = await worker.fetch(
      new Request('https://example.test/', { headers: { cookie } }),
      env,
      {
        waitUntil(task) {
          tasks.push(task);
        },
        passThroughOnException() {},
      }
    );
    const text = await res.text();
    await Promise.all(tasks);
    return { text, policy: res.headers.get('cache-control') };
  };
  const signed = '__Secure-next-auth.session-token=signed';
  expect(await visit(signed)).toEqual({ text: signed, policy: 'private, no-store' });
  expect(put).not.toHaveBeenCalled();
  expect((await visit('_ga=one')).text).toBe('anonymous');
  expect(put).toHaveBeenCalledTimes(1);
  expect((await visit(signed)).text).toBe(signed);
  expect((await visit('_ga=two')).text).toBe('anonymous');
  expect(match).toHaveBeenCalledTimes(2);
  expect(put).toHaveBeenCalledTimes(1);
});
