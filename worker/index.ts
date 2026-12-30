import { indexRow } from '@/lib/catalog';
import { attemptSeed, practiceWeek } from '@/lib/quiz';
import { publicRequest, canStore } from './cache';
import { serveFigure } from './figures';
import { getCatalog, readCourse } from '@/lib/course-store';
import handler from 'vinext/server/app-router-entry';
import { lifetime, RequestLifetime } from './lifetime';

declare const __WORKER_BUILD_ID__: string;

// Resolve R2 before vinext flushes its loading boundary and commits the HTTP status.
async function checkPage(url: URL) {
  const [, root, code, section, resource] = url.pathname.split('/');
  if (url.pathname === '/' || url.pathname === '/courses' || url.pathname === '/sitemap.xml') {
    await getCatalog();
  } else if (root === 'courses' && code) {
    const course = await readCourse(code);
    if (!course) return false;
    if (section === 'materials' && resource) return course.materials.some(m => m.id === resource);
    if (section === 'quiz' && resource)
      return ['practice', 'quick', 'weekly', 'timed', 'progress'].includes(resource);
    if (section === 'week')
      return resource !== undefined && practiceWeek(course, resource) !== null;
    if (section === 'practice' || section === 'flashcards') {
      const weeks = url.searchParams.getAll('week');
      if (!course.weeks.length && !weeks.length) return true;
      return weeks.length <= 1 && practiceWeek(course, weeks[0]) !== null;
    }
  }
  return true;
}

function errorPage(status: number, message: string) {
  return new Response(
    `<!doctype html><html lang="en"><title>${message}</title><body style="font-family:system-ui;background:#111827;color:white;padding:10%"><h1>${message}</h1><a style="color:#93c5fd" href="/courses">Browse courses</a></body></html>`,
    {
      status,
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store' },
    }
  );
}

const worker = {
  async fetch(
    request: Request,
    bindings: Cloudflare.Env,
    ctx: Pick<ExecutionContext, 'waitUntil' | 'passThroughOnException'>
  ) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/figures/'))
      return serveFigure(request, bindings.COURSE_DATA, ctx);
    if (url.pathname === '/course-index.json' && request.method === 'GET' && !url.search) {
      const cache = await caches.open('index-' + __WORKER_BUILD_ID__);
      const hit = await cache.match(request.url);
      if (hit) return hit;
      try {
        const { courses } = await getCatalog();
        const response = Response.json(courses.map(indexRow), {
          headers: { 'cache-control': 'public, max-age=3600' },
        });
        ctx.waitUntil(cache.put(request.url, response.clone()));
        return response;
      } catch {
        return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
      }
    }
    const anonymous = publicRequest(request);
    const edge = anonymous ? await caches.open('pages-' + __WORKER_BUILD_ID__) : null;
    if (edge && anonymous) {
      const hit = await edge.match(anonymous.url);
      if (hit) return hit;
    }
    const scope = new RequestLifetime(
      request.headers.get('cf-connecting-ip') ?? 'unknown',
      request.signal
    );
    return lifetime.run(scope, async () => {
      let sent: Promise<void> | undefined;
      try {
        if (
          (request.method === 'GET' || request.method === 'HEAD') &&
          !request.headers.has('rsc') &&
          !url.pathname.endsWith('.rsc')
        ) {
          try {
            if (!(await checkPage(url))) return errorPage(404, 'Page not found');
            if (
              /^\/courses\/\d{9}\/quiz\/?$/.test(url.pathname) &&
              !url.searchParams.has('review') &&
              (url.searchParams.getAll('attempt').length !== 1 ||
                attemptSeed(url.searchParams.get('attempt')) === undefined)
            ) {
              url.searchParams.set('attempt', crypto.randomUUID().slice(0, 8));
              return new Response(null, {
                status: 307,
                headers: {
                  location: url.pathname + url.search,
                  'cache-control': 'private, no-store',
                },
              });
            }
            const redirect = legacyRoute(url);
            if (redirect)
              return new Response(null, {
                status: 308,
                headers: { location: redirect, 'cache-control': 'private, no-store' },
              });
          } catch (error) {
            console.error('Course storage unavailable', error);
            return errorPage(503, 'Course data is temporarily unavailable');
          }
        }
        const response = await handler.fetch(anonymous ?? request, bindings, {
          waitUntil: scope.waitUntil,
          passThroughOnException: () => ctx.passThroughOnException(),
        });
        const headers = new Headers(response.headers);
        const shared = anonymous && canStore(response);
        headers.set(
          'Cache-Control',
          shared ? 'public, max-age=0, s-maxage=3600' : 'private, no-store'
        );
        const init = { status: response.status, statusText: response.statusText, headers };
        if (!response.body) return new Response(null, init);
        const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
        sent = response.body.pipeTo(writable);
        const result = new Response(readable, init);
        if (shared && edge) ctx.waitUntil(edge.put(anonymous.url, result.clone()));
        return result;
      } finally {
        const finish = () => scope.finish();
        ctx.waitUntil(sent ? sent.then(finish, finish) : finish());
      }
    });
  },
};

export default worker;

function legacyRoute(url: URL) {
  const match = url.pathname.match(
    /^\/courses\/(\d{9})\/(materials|videos|quiz)(?:\/([\w-]+))?\/?$/
  );
  if (!match) return;
  const [, code, section, id] = match;
  const path = '/courses/' + code;
  if (section !== 'quiz') return path + '/lectures' + (id ? '?material=' + id : '');
  if (!id) return;
  const query = new URLSearchParams();
  const weeks = url.searchParams.get('weeks'),
    review = url.searchParams.get('review');
  if (id === 'progress') return review ? path + '/quiz?review=' + encodeURIComponent(review) : path;
  if (id === 'weekly' && weeks && /^\d{1,9}$/.test(weeks)) return path + '/week/' + weeks;
  if (id === 'weekly' && weeks) query.set('weeks', weeks);
  if (id === 'quick' || id === 'timed') query.set('style', 'exam');
  const count = url.searchParams.get('count');
  query.set(
    'count',
    id === 'timed'
      ? count && ['10', '20', '50', 'all'].includes(count)
        ? count
        : '50'
      : id === 'quick'
        ? '10'
        : 'all'
  );
  return path + '/quiz?' + query;
}
