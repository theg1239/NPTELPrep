import handler from 'vinext/server/app-router-entry';
import { lifetime, RequestLifetime } from './lifetime';

const publicPage =
  /^\/(?:about|courses(?:\/\d{9}(?:\/(?:practice|materials(?:\/[\w-]+)?|videos|study-planner|quiz\/(?:quick|timed|progress|practice|weekly)))?)?|sitemap\.xml|robots\.txt)?$/;

export default {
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
    const edge = cacheable ? await caches.open('pages') : null;
    if (edge) {
      const hit = await edge.match(request.url);
      if (hit) return hit;
    }
    const scope = new RequestLifetime();
    return lifetime.run(scope, async () => {
      let sent: Promise<void> | undefined;
      try {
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
