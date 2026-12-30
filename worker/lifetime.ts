import type { Catalog, CourseDocument } from '@/lib/course-data';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { PrismaClient } from '@/prisma/generated/client';

export class RequestLifetime {
  constructor(
    readonly clientIp = 'unknown',
    readonly signal = new AbortController().signal
  ) {}
  sessionFailed = false;
  client?: PrismaClient;
  catalog?: Catalog;
  course?: CourseDocument;
  private tasks: Promise<unknown>[] = [];

  waitUntil = (task: Promise<unknown>) => {
    this.tasks.push(task.catch(error => console.error('Background task failed', error)));
  };

  async finish() {
    while (this.tasks.length) await Promise.allSettled(this.tasks.splice(0));
    await this.client?.$disconnect();
  }
}

export const lifetime = new AsyncLocalStorage<RequestLifetime>();
