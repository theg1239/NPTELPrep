import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readJson } from '@/lib/read-json';

/** A file that arrives in pieces, with this many milliseconds before each. */
function sending(parts: [number, string][], ends = true) {
  vi.stubGlobal('fetch', async (_: string, init: RequestInit) => {
    const body = new ReadableStream<Uint8Array>({
      async start(out) {
        init.signal?.addEventListener('abort', () => out.error(new Error('Aborted')));
        for (const [after, text] of parts) {
          await new Promise(resolve => setTimeout(resolve, after));
          out.enqueue(new TextEncoder().encode(text));
        }
        if (ends) out.close();
      },
    });
    return new Response(body);
  });
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('waits for a slow file for as long as it keeps coming', async () => {
  sending([
    [10_000, '["organic'],
    [10_000, ' chem'],
    [10_000, 'istry"]'],
  ]);
  const read = readJson('/course-index.json?weeks');
  await vi.advanceTimersByTimeAsync(31_000);
  await expect(read).resolves.toEqual(['organic chemistry']);
});

it('fails when a file stops half way or never starts', async () => {
  for (const parts of [[[1_000, '["organic']], []] satisfies [number, string][][]) {
    sending(parts, false);
    const failed = vi.fn();
    readJson('/course-index.json?weeks').catch(failed);
    await vi.advanceTimersByTimeAsync(14_000);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(failed).toHaveBeenCalledOnce();
  }
});

it('stops when it is no longer wanted, and fails on an error page', async () => {
  sending([], false);
  const stop = new AbortController();
  const read = readJson('/questions.json?q=a', stop.signal);
  stop.abort();
  await expect(read).rejects.toThrow('Aborted');
  vi.stubGlobal('fetch', async () => new Response('[]', { status: 503 }));
  await expect(readJson('/questions.json?q=a')).rejects.toThrow('Could not read');
});
