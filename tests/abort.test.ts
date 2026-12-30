import { once } from 'node:events';
import { createServer } from 'node:net';
import { expect, it, vi } from 'vitest';
import { database } from '@/lib/prisma';
import { lifetime, RequestLifetime } from '@/worker/lifetime';

const hyperdrive = vi.hoisted(() => ({ connectionString: '' }));
vi.mock('cloudflare:workers', () => ({ env: { HYPERDRIVE: hyperdrive } }));

it('closes even a stalled PostgreSQL handshake on request abort', async () => {
  const opened = Promise.withResolvers<void>();
  const closed = Promise.withResolvers<void>();
  const server = createServer(socket => {
    socket.once('data', () => opened.resolve());
    socket.once('close', () => closed.resolve());
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected local TCP port');
  hyperdrive.connectionString =
    'postgresql://postgres:test@127.0.0.1:' + address.port + '/postgres';
  const abort = new AbortController();
  const scope = new RequestLifetime('192.0.2.2', abort.signal);
  try {
    await lifetime.run(scope, async () => {
      const pending = expect(database().post.count()).rejects.toThrow();
      await opened.promise;
      abort.abort();
      await Promise.all([closed.promise, pending]);
      expect(() => database()).toThrow();
    });
  } finally {
    server.close();
    await scope.finish();
  }
}, 2500);
