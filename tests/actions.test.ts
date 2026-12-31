import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { database } from '@/lib/prisma';
import { lifetime, RequestLifetime } from '@/worker/lifetime';
import { reportQuestion } from '@/lib/actions/reports';
import { POST } from '@/app/api/report/route';
import * as mutations from '@/lib/actions/discussions';
import { isAdmin } from '@/lib/auth';

import { weekQuestions } from '@/lib/quiz';
import { courses } from './fixtures';
type User = { id: string; email: string; isAdmin: boolean };
const state = vi.hoisted((): { user: User | null } => ({ user: null }));
const limit = vi.hoisted(() => vi.fn(async () => ({ success: true })));
vi.mock('next-auth/next', () => ({
  getServerSession: async () => (state.user ? { user: state.user } : null),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('cloudflare:workers', () => ({
  env: {
    HYPERDRIVE: { connectionString: 'postgresql://postgres:test@127.0.0.1:55438/postgres' },
    REPORT_LIMIT: { limit },
    COURSE_DATA: {
      get: async (key: string) =>
        key === 'courses/106106126.json' ? { json: async () => courses[0] } : null,
    },
  },
}));
const db = new PGlite();
const server = new PGLiteSocketServer({ db, port: 55438, host: '127.0.0.1' });
const owner = { id: 'owner', email: 'owner@example.test', isAdmin: false };
const other = { id: 'other', email: 'other@example.test', isAdmin: false };
const courseCode = '106106126';
const request = new RequestLifetime('192.0.2.1');
beforeAll(async () => {
  vi.stubEnv('GOOGLE_CLIENT_ID', 'preview');
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'preview');
  const sql = execFileSync(
    'node_modules/.bin/prisma',
    ['migrate', 'diff', '--from-empty', '--to-schema', 'prisma/schema.prisma', '--script'],
    { encoding: 'utf8' }
  );
  await db.exec(sql);
  await db.exec(
    `INSERT INTO "User" ("id","email") VALUES ('owner','owner@example.test'),('other','other@example.test')`
  );
  await server.start();
}, 20000);
afterAll(async () => {
  await request.finish();
  await server.stop();
  await db.close();
  vi.unstubAllEnvs();
});

it('matches only nonempty server-side admin addresses', () => {
  vi.stubEnv('ADMIN_EMAILS', ' Other@example.test, ');
  expect(isAdmin(other.email)).toBe(true);
  expect(isAdmin('')).toBe(false);
  expect(isAdmin(owner.email)).toBe(false);
});

it('retains anonymous reasons and deduplicates signed-in reporters per question', () =>
  lifetime.run(request, async () => {
    state.user = null;
    vi.stubEnv('NEXT_PUBLIC_REQUIRE_AUTH_FOR_REPORTING', 'true');
    expect((await reportQuestion(courseCode, 1, 1, 'incorrect')).success).toBe(false);
    vi.stubEnv('NEXT_PUBLIC_REQUIRE_AUTH_FOR_REPORTING', 'false');
    expect((await reportQuestion(courseCode, 1, 99, 'incorrect')).success).toBe(false);
    expect((await reportQuestion(courseCode, 1, 1, 'incorrect')).success).toBe(true);
    expect((await reportQuestion(courseCode, 1, 1, 'different reason')).success).toBe(true);
    const anonymous = await database().questionReport.findMany({ where: { reportedBy: null } });
    expect(anonymous.map(row => row.reason).sort()).toEqual(['different reason', 'incorrect']);
    expect((await database().questionReport.findFirst())?.questionText).toBe(
      'Which data structure uses first in, first out order?'
    );
    state.user = owner;
    expect((await reportQuestion(courseCode, 1, 1, 'unclear')).success).toBe(true);
    expect(await reportQuestion(courseCode, 1, 1, 'duplicate')).toMatchObject({ duplicate: true });
    expect(await database().questionReport.count()).toBe(3);
  }));

it('enforces authentication, course membership of targets, ownership and moderation for posts and replies', () =>
  lifetime.run(request, async () => {
    const input = { courseCode, title: 'Title', content: 'Text', tags: [], weekNumber: null };
    state.user = owner;
    const { id: postId } = await mutations.createPost(input);
    const { id: replyId } = await mutations.createReply({ ...input, postId });
    const editAndDelete = (code: string) => [
      () => mutations.updatePost({ ...input, postId, courseCode: code }),
      () => mutations.updateReply({ ...input, replyId, courseCode: code }),
      () => mutations.deleteReply(replyId, code),
      () => mutations.deletePost(postId, code),
    ];
    const participate = (code: string) => [
      () => mutations.createReply({ ...input, postId, courseCode: code }),
      () => mutations.togglePostLike(postId, code),
      () => mutations.toggleReplyLike(replyId, code),
    ];
    state.user = null;
    for (const act of [
      () => mutations.createPost(input),
      ...participate(courseCode),
      ...editAndDelete(courseCode),
    ])
      await expect(act()).rejects.toThrow('Unauthorized');
    state.user = other;
    for (const act of editAndDelete(courseCode))
      await expect(act()).rejects.toThrow('Unauthorized');
    await mutations.togglePostLike(postId, courseCode);
    await mutations.toggleReplyLike(replyId, courseCode);
    expect(await database().postLike.count()).toBe(1);
    expect(await database().replyLike.count()).toBe(1);
    state.user = owner;
    await mutations.updatePost({ ...input, postId, title: 'Changed' });
    await mutations.updateReply({ ...input, replyId, content: 'Changed' });
    state.user = { ...other, isAdmin: true };
    for (const act of [...participate('106106127'), ...editAndDelete('106106127')])
      await expect(act()).rejects.toThrow('Unauthorized');
    for (const act of editAndDelete(courseCode)) await act();
    expect(await database().post.count()).toBe(0);
    expect(await database().replyLike.count()).toBe(0);
  }));

it('shares a posting limit across posts and replies by signed-in user', () =>
  lifetime.run(request, async () => {
    const input = { courseCode, title: 'One', content: 'Hello', tags: [], weekNumber: null };
    state.user = owner;
    const { id: postId } = await mutations.createPost(input);
    limit.mockResolvedValueOnce({ success: false });
    await expect(mutations.createPost(input)).rejects.toThrow('Too many');
    expect(limit).toHaveBeenLastCalledWith({ key: 'discussion:owner' });
    limit.mockResolvedValueOnce({ success: false });
    await expect(mutations.createReply({ ...input, postId })).rejects.toThrow('Too many');
    expect(limit).toHaveBeenLastCalledWith({ key: 'discussion:owner' });
    expect(await database().post.count()).toBe(1);
    expect(await database().reply.count()).toBe(0);
    state.user = other;
    await mutations.createReply({ ...input, postId });
    expect(limit).toHaveBeenLastCalledWith({ key: 'discussion:other' });
    state.user = owner;
    await mutations.deletePost(postId, courseCode);
  }));

it('disables posting without a Google client ID', async () => {
  vi.stubEnv('GOOGLE_CLIENT_ID', '');
  state.user = owner;
  await expect(mutations.togglePostLike('id', courseCode)).rejects.toThrow('Unauthorized');
});
it('rejects unknown questions, invalid inputs and throttled reports without writes', () =>
  lifetime.run(request, async () => {
    const before = await database().questionReport.count();
    expect((await reportQuestion('999999999', 1, 1, 'test')).success).toBe(false);
    expect((await reportQuestion(courseCode, 99, 1, 'test')).success).toBe(false);
    expect((await reportQuestion(courseCode, 1, 1.5, 'test')).success).toBe(false);
    expect((await reportQuestion(courseCode, 1, 2, 'a'.repeat(1001))).success).toBe(false);
    limit.mockResolvedValueOnce({ success: false });
    expect((await reportQuestion(courseCode, 1, 2, 'test')).message).toContain('Too many');
    expect(limit).toHaveBeenLastCalledWith({ key: '192.0.2.1' });
    expect(await database().questionReport.count()).toBe(before);
  }));
it('reports the question a student saw, not the one that has its number now', () =>
  lifetime.run(request, async () => {
    state.user = null;
    const [first, second] = weekQuestions(courses[0].assignments, 1);
    const report = (number: number, version?: string) =>
      reportQuestion(courseCode, 1, number, 'seen in an old tab', version);
    const latest = () =>
      database().questionReport.findMany({ where: { reason: 'seen in an old tab' } });
    expect((await report(2, first?.version)).success).toBe(true);
    expect((await latest()).map(row => row.questionText)).toEqual([first?.text]);
    // Pages opened before versions were sent only name the number.
    expect((await report(2)).success).toBe(true);
    expect((await latest()).map(row => row.questionText).sort()).toEqual(
      [first?.text, second?.text].sort()
    );
    expect(await report(1, 'zzzzzzzz')).toMatchObject({
      success: false,
      message: expect.stringContaining('Reload the page'),
    });
    expect(await latest()).toHaveLength(2);
  }));
it('takes reports as JSON only, so another site cannot send one', () =>
  lifetime.run(request, async () => {
    const send = async (body: string, type = 'application/json') => {
      const response = await POST(
        new Request('https://example.test/api/report', {
          method: 'POST',
          headers: { 'content-type': type },
          body,
        })
      );
      return { status: response.status, result: await response.json() };
    };
    const report = JSON.stringify({ code: courseCode, week: 1, number: 2, reason: 'by request' });
    const before = await database().questionReport.count();
    expect((await send(report, 'text/plain')).status).toBe(415);
    for (const body of ['nope', 'null', '[]', '{}'])
      expect((await send(body)).result).toMatchObject({ success: false });
    expect(await database().questionReport.count()).toBe(before);
    expect((await send(report)).result).toEqual({ success: true });
    expect(await database().questionReport.count()).toBe(before + 1);
  }));
