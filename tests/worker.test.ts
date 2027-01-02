import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { env } from 'cloudflare:workers';
import worker from '@/worker';
import { catalog, courses, semester } from './fixtures';

const storage = vi.hoisted(() => ({ down: false, semester: true }));
vi.mock('cloudflare:workers', () => ({
  env: {
    COURSE_DATA: {
      get: async (key: string) => {
        if (storage.down) throw new Error('storage offline');
        return key === 'courses/106106126.json'
          ? { json: async () => courses[0] }
          : key === 'courses/106106127.json'
            ? { json: async () => courses[1] }
            : key === 'catalog.json'
              ? { json: async () => catalog }
              : key === 'semester.json' && storage.semester
                ? { json: async () => semester, text: async () => JSON.stringify(semester) }
                : null;
      },
    },
  },
}));
vi.mock('vinext/server/app-router-entry', () => ({
  default: {
    fetch: async (request: Request) => {
      const { pathname } = new URL(request.url);
      if (pathname !== '/' && pathname.endsWith('/'))
        return new Response(null, { status: 308, headers: { location: pathname.slice(0, -1) } });
      return new Response(request.headers.get('cookie') ?? 'anonymous', {
        headers: { 'content-type': 'text/html' },
      });
    },
  },
}));
beforeEach(() => {
  // Only Workers have it.
  vi.stubGlobal(
    'HTMLRewriter',
    class {
      on() {
        return this;
      }
      transform(page: Response) {
        return page;
      }
    }
  );
});
afterEach(() => {
  storage.down = false;
  storage.semester = true;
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
  const visit = async (cookie: string, query = '') => {
    const tasks: Promise<unknown>[] = [];
    const res = await worker.fetch(
      new Request('https://example.test/' + query, { headers: { cookie } }),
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
  expect((await visit('_ga=one', '?utm_source=abc&gclid=xyz')).text).toBe('anonymous');
  expect(put).toHaveBeenCalledTimes(1);
  expect((await visit(signed)).text).toBe(signed);
  // What Cloudflare makes of the header in a page it kept.
  cached.get('https://example.test/')?.headers.set('cache-control', 'public, max-age=14400');
  expect(await visit('_ga=two', '?fbclid=test')).toEqual({
    text: 'anonymous',
    policy: 'public, max-age=0, s-maxage=3600',
  });
  expect((await visit('', '?utm_medium=x&week=2')).policy).toBe('private, no-store');
  expect((await visit(signed, '?fbclid=abc')).text).toBe(signed);
  expect(match.mock.calls).toEqual([['https://example.test/'], ['https://example.test/']]);
  expect(put).toHaveBeenCalledTimes(1);
});

async function ask(path: string) {
  vi.stubGlobal('__WORKER_BUILD_ID__', 'test');
  vi.stubGlobal('caches', { open: async () => ({ put: vi.fn(), match: async () => undefined }) });
  const res = await worker.fetch(new Request('https://example.test' + path), env, {
    waitUntil() {},
    passThroughOnException() {},
  });
  return res;
}
async function go(path: string) {
  const res = await ask(path);
  return [res.status, res.headers.get('location')];
}

it('redirects legacy subject slugs, leading-zero weekly links and timed week filters', async () => {
  expect(await go('/courses?subject=computer-science&sort=questions')).toEqual([
    308,
    '/subjects/computer-science?sort=questions',
  ]);
  expect(await go('/courses/106106126/quiz/weekly?weeks=01')).toEqual([
    308,
    '/courses/106106126/week/1',
  ]);
  expect(await go('/courses/106106126/quiz/timed?weeks=1,2&count=20')).toEqual([
    308,
    '/courses/106106126/quiz?weeks=1%2C2&style=exam&count=20',
  ]);
  // A week without questions leads to its course for now. A number that is no week is still missing.
  expect(await go('/courses/106106126/week/11/answers')).toEqual([307, '/courses/106106126']);
  expect(await go('/courses/106106127')).toEqual([307, '/courses/106106127/lectures']);
  expect(await go('/courses/106106127/')).toEqual([307, '/courses/106106127/lectures']);
  expect(await go('/courses/106106127/week/1/answers')).toEqual([
    307,
    '/courses/106106127/lectures',
  ]);
  expect((await go('/courses/106106126/week/40'))[0]).toBe(404);
  expect(await go('/courses/106106126/flashcards?week=11')).toEqual([307, '/courses/106106126']);
  expect((await go('/courses/106106126/flashcards?week=40'))[0]).toBe(404);
});

it('opens the search for a search address of the old site', async () => {
  expect(await go('/courses?q=deep%20learning')).toEqual([308, '/#q=deep+learning']);
  expect(await go('/?q=P%3DNP')).toEqual([308, '/#q=P%3DNP']);
  expect(await go('/?q=')).toEqual([200, null]);
  expect(await go('/courses/106106126?q=x')).toEqual([200, null]);
});

it('leads the semester address to all courses while there is no list', async () => {
  expect(await go('/semester')).toEqual([200, null]);
  expect(await go('/Semester')).toEqual([308, '/semester']);
  for (const list of ['12-week-courses', 'exam-dates'])
    expect(await go('/semester/' + list)).toEqual([200, null]);
  // No course of this semester has this length. Another semester may.
  expect(await go('/semester/16-week-courses')).toEqual([307, '/semester']);
  storage.semester = false;
  for (const path of ['/semester', '/semester/exam-dates'])
    expect(await go(path)).toEqual([307, '/courses']);
});

it('drops a trailing slash even when the page is missing', async () => {
  expect(await go('/courses/999999999/')).toEqual([308, '/courses/999999999']);
  expect(await go('/courses/999999999')).toEqual([404, null]);
});

it('sends capital letters and shortened addresses to a real page', async () => {
  expect(await go('/Courses/106106126/Week/1/Answers?utm_source=x')).toEqual([
    308,
    '/courses/106106126/week/1/answers?utm_source=x',
  ]);
  expect(await go('/Courses/106106126/')).toEqual([308, '/courses/106106126']);
  expect(await go('/Courses/106106126/Videos/')).toEqual([308, '/courses/106106126/lectures']);
  expect(await go('/courses/?subject=106')).toEqual([308, '/subjects/computer-science']);
  expect(await go('/courses/106106126/week/01/answers')).toEqual([
    308,
    '/courses/106106126/week/1/answers',
  ]);
  expect(await go('/courses/106106126/week/01')).toEqual([308, '/courses/106106126/week/1']);
  expect(await go('/courses/106106126/flashcards?week=01')).toEqual([
    308,
    '/courses/106106126/flashcards?week=1',
  ]);
  expect(await go('/courses/106106126/flashcards?week=011')).toEqual([307, '/courses/106106126']);
  const [quizStatus, quizLocation] = await go('/courses/106106126/quiz/');
  expect(quizStatus).toBe(307);
  expect(quizLocation).toMatch(/^\/courses\/106106126\/quiz\?attempt=[a-f0-9]{8}$/);
  expect(await go('/courses/106106126/practice?week=01')).toEqual([
    308,
    '/courses/106106126/week/1/answers',
  ]);
  expect((await go('/courses/106106126/week/11/typo'))[0]).toBe(404);
  expect(await go('/course/106106126/week/1?x=1')).toEqual([308, '/courses/106106126/week/1?x=1']);
  expect(await go('/ABOUT')).toEqual([308, '/about']);
  expect(await go('/Score-Calculator')).toEqual([308, '/score-calculator']);
  expect(await go('/subjects')).toEqual([308, '/courses']);
  expect(await go('/professors')).toEqual([308, '/institutes']);
});

it('opens a link that took a full stop or bracket along', async () => {
  expect(await go('/)')).toEqual([308, '/']);
  expect(await go('/semester.')).toEqual([308, '/semester']);
  expect(await go('/courses/106106126).?x=1')).toEqual([308, '/courses/106106126?x=1']);
  expect(await go('/courses/106106126/week/1/answers%22')).toEqual([
    308,
    '/courses/106106126/week/1/answers',
  ]);
  // It must not lead to another site.
  expect((await go('//example.com)'))[1]).toBeNull();
});

it('says that courses are not loading on every page that lists them', async () => {
  storage.down = true;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  for (const path of [
    '/',
    '/courses',
    '/semester',
    '/subjects/physics',
    '/institutes',
    '/courses/106106126',
  ])
    expect((await go(path))[0], path).toBe(503);
});

it('lets the browser keep a quiz to go back to, but never a missing page', async () => {
  vi.stubGlobal('__WORKER_BUILD_ID__', 'test');
  vi.stubGlobal('caches', { open: async () => ({ put: vi.fn(), match: async () => undefined }) });
  const policy = async (path: string, headers = {}) => {
    const res = await worker.fetch(new Request('https://example.test' + path, { headers }), env, {
      waitUntil() {},
      passThroughOnException() {},
    });
    await res.text();
    return res.headers.get('cache-control');
  };
  const quiz = '/courses/106106126/quiz?count=10&attempt=0000abcd';
  expect(await policy(quiz)).toBe('private, max-age=0');
  expect(await policy(quiz, { rsc: '1' })).toBe('private, no-store');
  expect(await policy(quiz.replace('106106126', '999999999'))).toBe('private, no-store');
});

it('gives the weeks only to a page that asks for them', async () => {
  const columns = async (path: string) => {
    const rows: unknown = await (await ask(path)).json();
    return Array.isArray(rows) && Array.isArray(rows[0]) ? rows[0].length : 0;
  };
  expect(await columns('/course-index.json')).toBe(8);
  expect(await columns('/course-index.json?weeks')).toBe(9);
});

it('answers a question search without an index, and says when storage is down', async () => {
  const none = await ask('/questions.json?q=first+in+first+out');
  expect(await none.json()).toEqual([]);
  expect(none.headers.get('cache-control')).toBe('public, max-age=300');
  storage.down = true;
  expect((await ask('/questions.json?q=first+in+first+out')).status).toBe(503);
});

it('finds a course by its SWAYAM code only for a tab that can show one', async () => {
  const found = async (path: string) => (await ask(path)).json();
  expect(await found('/questions.json?courses&q=noc27_cs01')).toMatchObject([
    { code: '106106126', number: 0 },
  ]);
  expect(await found('/questions.json?q=noc27_cs01')).toEqual([]);
});
