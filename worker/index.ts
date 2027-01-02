import { coursePath, indexRow, weekRow } from '@/lib/catalog';
import { attemptSeed, lostWeek, practiceWeek } from '@/lib/quiz';
import { publicLoad, publicRequest, canStore } from './cache';
import { courseLengths, lengthFrom, semesterPath } from '@/lib/semester';
import { answersPath } from '@/lib/seo';
import { subjectFrom, subjectOf, subjectPath } from '@/lib/subjects';
import { serveFile } from './files';
import { serveQuestions } from './questions';
import { inlineStyles } from './styles';
import { getCatalog, getSemester, readCourse } from '@/lib/course-store';
import handler from 'vinext/server/app-router-entry';
import { lifetime, RequestLifetime } from './lifetime';

declare const __WORKER_BUILD_ID__: string;
const sharedPage = 'public, max-age=0, s-maxage=3600';
const quizPage = /^\/courses\/\d{9}\/quiz\/?$/;

// Resolve R2 before vinext flushes its loading boundary and commits the HTTP status.
async function checkPage(url: URL) {
  // A link copied out of a sentence can bring along the full stop or bracket after it.
  const clean = url.pathname.replace(/(?:[.,;:!*)\]]|%22|%3e){1,4}$/i, '');
  if (clean !== url.pathname && !clean.startsWith('//')) return clean + url.search;
  const [, root, code, section, resource] = url.pathname.split('/');
  if (
    url.pathname === '/' ||
    url.pathname === '/courses' ||
    url.pathname === '/sitemap.xml' ||
    root === 'institutes' ||
    root === 'professors' ||
    root === 'subjects' ||
    root === 'semester'
  ) {
    await getCatalog();
    if (root === 'semester') {
      const semester = await getSemester();
      if (!semester) return { meanwhile: '/courses' };
      const weeks = lengthFrom(code ?? '');
      if (weeks && !courseLengths(semester).includes(weeks)) return { meanwhile: semesterPath };
    }
  } else if (root === 'courses' && code) {
    const course = await readCourse(code);
    if (!course) return false;
    if (!section && !course.weeks.length && course.materials.length > 0)
      return { meanwhile: coursePath(course) };
    if (
      section === 'materials' &&
      resource &&
      /^\/courses\/\d{9}\/materials\/[^/]+\/?$/.test(url.pathname)
    ) {
      const target = '/courses/' + code + '/lectures';
      return course.materials.some(m => m.id === resource)
        ? target + '?material=' + resource
        : target;
    }
    if (section === 'quiz' && resource)
      return ['practice', 'quick', 'weekly', 'timed', 'progress'].includes(resource);
    if (section === 'week') {
      const weekPath = /^\/courses\/\d{9}\/week\/([^/]+)(\/answers)?\/?$/i.exec(url.pathname);
      if (!weekPath) return false;
      const [, raw, answers] = weekPath;
      if (raw && /^0\d{1,8}$/.test(raw)) {
        const normalized = String(Number(raw));
        if (practiceWeek(course, normalized))
          return '/courses/' + code + '/week/' + normalized + (answers ? '/answers' : '');
        return lostWeek(normalized, course.weeks.at(-1)) && { meanwhile: coursePath(course) };
      }
      if (resource !== undefined && practiceWeek(course, resource)) return true;
      return lostWeek(resource, course.weeks.at(-1)) && { meanwhile: coursePath(course) };
    }
    // Reading with answers has its own address for each week.
    if (section === 'practice' && !resource) {
      const raw = url.searchParams.get('week');
      const requested = raw ? raw.replace(/^0+(?=\d)/, '') : undefined;
      const week = practiceWeek(course, requested)?.week;
      return week === undefined ? coursePath(course) : answersPath(code, week);
    }
    if (section === 'flashcards') {
      const weeks = url.searchParams.getAll('week');
      if (!course.weeks.length && !weeks.length) return true;
      if (weeks.length > 1) return false;
      const raw = weeks[0];
      if (raw && /^0\d{1,8}$/.test(raw)) {
        const normalized = String(Number(raw));
        if (practiceWeek(course, normalized))
          return '/courses/' + code + '/flashcards?week=' + normalized;
        return lostWeek(normalized, course.weeks.at(-1)) && { meanwhile: coursePath(course) };
      }
      if (practiceWeek(course, raw)) return true;
      return lostWeek(raw, course.weeks.at(-1)) && { meanwhile: coursePath(course) };
    }
  }
  return true;
}

/** Shown when storage is down, so it cannot use the app. Looks like `Notice`. */
function unavailable() {
  return new Response(
    `<!doctype html><html lang="en"><head>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Back soon | NPTELPrep</title>
<style>
@font-face{font-family:Source;src:url(/source.woff2) format('woff2');font-display:swap}
body{font:17px/1.45 Source,system-ui,sans-serif;min-height:90vh;margin:0;display:grid;place-content:center;justify-items:center;text-align:center;padding:20px;background:#fff;color:#14171c}
h1{margin:0;font-size:28px;line-height:1.15;letter-spacing:-.02em}p{margin:10px 0 24px}
a{display:inline-flex;align-items:center;min-height:50px;padding:0 24px;border-radius:14px;text-decoration:none;font-weight:600;background:#1452cc;color:#fff}
@media(prefers-color-scheme:dark){body{background:#14161a;color:#eef0f3}a{background:#7eaaff;color:#0c1730}}
</style></head><body><h1>Courses aren’t loading</h1><p>The problem is on our side. Try again in a minute.</p><a href="">Try again</a></body></html>`,
    {
      status: 503,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'private, no-store',
        'retry-after': '60',
      },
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
    // One host, so search engines do not see two copies of the site.
    if (url.hostname === 'www.nptelprep.in') {
      url.hostname = 'nptelprep.in';
      return Response.redirect(url.href, 301);
    }
    // A script only gets here when this build does not have it, so it belongs to another one.
    if (/^\/(?:figures|_next\/static)\//.test(url.pathname))
      return serveFile(request, bindings.COURSE_DATA, ctx);
    if (url.pathname === '/questions.json' && request.method === 'GET')
      return serveQuestions(url, bindings.COURSE_DATA, ctx);
    // A tab opened before the weeks were added asks without them, and cannot read them.
    const weeks = url.search === '?weeks';
    if (
      url.pathname === '/course-index.json' &&
      request.method === 'GET' &&
      (weeks || !url.search)
    ) {
      const cache = await caches.open('index-' + __WORKER_BUILD_ID__);
      const hit = await cache.match(request.url);
      if (hit) return hit;
      try {
        const { courses } = await getCatalog();
        const response = Response.json(weeks ? courses.map(weekRow) : courses.map(indexRow), {
          headers: { 'cache-control': 'public, max-age=3600' },
        });
        ctx.waitUntil(cache.put(request.url, response.clone()));
        return response;
      } catch {
        return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
      }
    }
    const load = publicLoad(request);
    const anonymous = load?.request ?? publicRequest(request);
    const key = load?.key ?? anonymous?.url;
    const edge = key ? await caches.open('pages-' + __WORKER_BUILD_ID__) : null;
    if (edge && key) {
      const hit = await edge.match(key);
      if (hit) {
        // Cloudflare writes the zone's four hours into what it kept, and a browser would then show
        // an old page for that long.
        const page = new Response(hit.body, hit);
        page.headers.set('Cache-Control', sharedPage);
        return page;
      }
    }
    const scope = new RequestLifetime(
      request.headers.get('cf-connecting-ip') ?? 'unknown',
      request.signal
    );
    return lifetime.run(scope, async () => {
      let sent: Promise<void> | undefined,
        missing = false;
      try {
        if (
          (request.method === 'GET' || request.method === 'HEAD') &&
          !request.headers.has('rsc') &&
          !url.pathname.endsWith('.rsc')
        ) {
          try {
            const page = await checkPage(url);
            missing = !page;
            if (
              page &&
              quizPage.test(url.pathname) &&
              !url.searchParams.has('review') &&
              (url.searchParams.getAll('attempt').length !== 1 ||
                attemptSeed(url.searchParams.get('attempt')) === undefined)
            ) {
              url.searchParams.set('attempt', crypto.randomUUID().slice(0, 8));
              return new Response(null, {
                status: 307,
                headers: {
                  location: url.pathname.replace(/\/$/, '') + url.search,
                  'cache-control': 'private, no-store',
                },
              });
            }
            const meanwhile = typeof page === 'object' ? page.meanwhile : null;
            const redirect =
              meanwhile ?? (typeof page === 'string' ? page : page && legacyRoute(url));
            if (redirect)
              return new Response(null, {
                status: meanwhile ? 307 : 308,
                headers: { location: redirect, 'cache-control': 'private, no-store' },
              });
          } catch (error) {
            console.error('Course storage unavailable', error);
            return unavailable();
          }
        }
        const rendered = await handler.fetch(anonymous ?? request, bindings, {
          waitUntil: scope.waitUntil,
          passThroughOnException: () => ctx.passThroughOnException(),
        });
        const response = inlineStyles(rendered, bindings.ASSETS);
        const headers = new Headers(response.headers);
        const shared = anonymous && !missing && canStore(response);
        // A phone that dropped the tab, or Back without a connection, can still show a quiz it has.
        const quiz =
          !missing &&
          response.status === 200 &&
          !request.headers.has('rsc') &&
          quizPage.test(url.pathname);
        headers.set(
          'Cache-Control',
          shared ? sharedPage : quiz ? 'private, max-age=0' : 'private, no-store'
        );
        // The test address must not compete with nptelprep.in in search results.
        if (url.hostname.endsWith('.workers.dev')) headers.set('X-Robots-Tag', 'noindex');
        // A redirect that drops a trailing slash still has to arrive, or the browser shows a blank page.
        const init =
          missing && !headers.has('location')
            ? { status: 404, headers }
            : { status: response.status, statusText: response.statusText, headers };
        if (!response.body) return new Response(null, init);
        const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
        sent = response.body.pipeTo(writable);
        const result = new Response(readable, init);
        if (shared && edge && key) ctx.waitUntil(edge.put(key, result.clone()));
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
  const lower = url.pathname.toLowerCase();
  const trimmed = lower.length > 1 ? lower.replace(/\/+$/, '') : lower;
  // The old site gave search engines /courses?q= as the address of its search.
  const query = url.searchParams.get('q')?.trim();
  if (query && (trimmed === '/' || trimmed === '/courses'))
    return '/#' + new URLSearchParams({ q: query });
  if (trimmed === '/subjects') return '/courses';
  if (/^\/course(?:\/|$)/.test(trimmed)) return '/courses' + trimmed.slice(7) + url.search;
  if (trimmed === '/professors') return '/institutes';
  const rawSubject = url.searchParams.get('subject') ?? '';
  const subject = subjectOf(rawSubject) ?? subjectFrom(rawSubject.toLowerCase());
  if (trimmed === '/courses' && subject)
    return (
      subjectPath(subject) + (url.searchParams.get('sort') === 'questions' ? '?sort=questions' : '')
    );
  const match = trimmed.match(/^\/courses\/(\d{9})\/(materials|videos|quiz)(?:\/([\w-]+))?$/);
  if (match) {
    const [, code, section, id] = match;
    const path = '/courses/' + code;
    if (section !== 'quiz') return path + '/lectures' + (id ? '?material=' + id : '');
    if (id) {
      const query = new URLSearchParams();
      const weeks = url.searchParams.get('weeks'),
        review = url.searchParams.get('review');
      if (id === 'progress')
        return review ? path + '/quiz?review=' + encodeURIComponent(review) : path;
      if (id === 'weekly' && weeks && /^\d{1,9}$/.test(weeks))
        return path + '/week/' + String(Number(weeks));
      if (weeks) query.set('weeks', weeks);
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
  }
  if (
    lower !== url.pathname &&
    /^\/(?:about|courses|guides|institutes|professors|score-calculator|semester|subjects)(?:\/|$)/.test(
      lower
    )
  )
    return trimmed + url.search;
}
