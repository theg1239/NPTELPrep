import { Socket } from 'node:net';
import { env } from 'cloudflare:workers';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/prisma/generated/client';
import { lifetime } from '@/worker/lifetime';

export function database() {
  const request = lifetime.getStore();
  if (!request) throw new Error('Database access requires a Worker request');
  request.signal.throwIfAborted();
  return (request.client ??= new PrismaClient({
    adapter: new PrismaPg({
      max: 1,
      connectionString: env.HYPERDRIVE.connectionString,
      connectionTimeoutMillis: 3000,
      statement_timeout: 3000,
      query_timeout: 4000,
      stream: () => new Socket({ signal: request.signal }),
    }),
  }));
}
