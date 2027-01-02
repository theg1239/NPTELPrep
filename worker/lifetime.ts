import type { Listing } from '@/lib/catalog';
import type { Catalog, CourseDocument, Semester } from '@/lib/course-data';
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
  semester?: Promise<Semester | null>;
  sharedNames?: Promise<Listing[]>;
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
