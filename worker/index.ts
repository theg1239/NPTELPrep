import { getCatalog, readCourse } from '@/lib/course-store';
import handler from 'vinext/server/app-router-entry';
import { lifetime, RequestLifetime } from './lifetime';

declare const __WORKER_BUILD_ID__: string;

const publicPage =
  /^\/(?:about|courses(?:\/\d{9}(?:\/(?:practice|materials(?:\/[\w-]+)?|videos|study-planner|quiz\/(?:quick|timed|progress|practice|weekly)))?)?|sitemap\.xml|robots\.txt)?$/;

// Resolve R2 before vinext flushes its loading boundary and commits the HTTP status.
async function checkPage(url: URL) {
  const [, root, code, section, resource] = url.pathname.split('/');
  if (url.pathname === '/' || url.pathname === '/courses' || url.pathname === '/sitemap.xml') {
    await getCatalog();
  } else if (root === 'courses' && code) {
    const course = await readCourse(code);
    if (!course) return false;
    if (section === 'materials' && resource) return course.materials.some(m => m.id === resource);
    if (section === 'practice' && url.searchParams.has('week'))
      return course.weeks.includes(Number(url.searchParams.get('week')));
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
  async fetch(request: Request, bindings: Cloudflare.Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    const cacheable =
      request.method === 'GET' &&
      publicPage.test(url.pathname) &&
      !url.search &&
      ![
        'cookie',
        'authorization',
        'rsc',
        'next-router-state-tree',
        'next-action',
        'next-router-prefetch',
      ].some(key => request.headers.has(key));
    const edge = cacheable ? await caches.open('pages-' + __WORKER_BUILD_ID__) : null;
    if (edge) {
      const hit = await edge.match(request.url);
      if (hit) return hit;
    }
    const scope = new RequestLifetime(request.headers.get('cf-connecting-ip') ?? 'unknown');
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
          } catch (error) {
            console.error('Course storage unavailable', error);
            return errorPage(503, 'Course data is temporarily unavailable');
          }
        }
        const response = await handler.fetch(request, bindings, {
          waitUntil: scope.waitUntil,
          passThroughOnException: () => ctx.passThroughOnException(),
        });
        const headers = new Headers(response.headers);
        const shared =
          cacheable &&
          response.status === 200 &&
          !headers.has('set-cookie') &&
          /^(text\/html|application\/xml|text\/xml|text\/plain)/.test(
            headers.get('content-type') ?? ''
          );
        headers.set(
          'Cache-Control',
          shared ? 'public, max-age=0, s-maxage=3600' : 'private, no-store'
        );
        const init = { status: response.status, statusText: response.statusText, headers };
        if (!response.body) return new Response(null, init);
        const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
        sent = response.body.pipeTo(writable);
        const result = new Response(readable, init);
        if (shared && edge) ctx.waitUntil(edge.put(request.url, result.clone()));
        return result;
      } finally {
        const finish = () => scope.finish();
        ctx.waitUntil(sent ? sent.then(finish, finish) : finish());
      }
    });
  },
};

export default worker;
