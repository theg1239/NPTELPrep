import { env } from 'cloudflare:workers';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/prisma/generated/client';
import { lifetime } from '@/worker/lifetime';

export function database() {
  const request = lifetime.getStore();
  if (!request) throw new Error('Database access requires a Worker request');
  return (request.client ??= new PrismaClient({
    adapter: new PrismaPg({ max: 1, connectionString: env.HYPERDRIVE.connectionString }),
  }));
}
