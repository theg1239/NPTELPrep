import { readR2 } from './r2';
import { isFigureKey } from '@/lib/validate';

/** The type of a file whose name carries its hash: a picture, or a script or style of any build. */
function typeOf(key: string) {
  if (isFigureKey(key)) return 'image/webp';
  const kind = /^_next\/static\/(?:chunks\/[\w-]+\.(js)|css\/[\w-]+\.css)$/.exec(key);
  return kind && (kind[1] ? 'text/javascript' : 'text/css');
}

export async function serveFile(
  request: Request,
  bucket: R2Bucket,
  ctx: Pick<ExecutionContext, 'waitUntil'>
) {
  const url = new URL(request.url);
  const key = url.pathname.slice(1);
  const type = typeOf(key);
  if (!type || url.search) return new Response(null, { status: 404 });
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  const cache = await caches.open('figures');
  const hit = await cache.match(request.url);
  if (hit) return request.method === 'GET' ? hit : new Response(null, { headers: hit.headers });
  let object;
  try {
    object = await readR2(() => bucket.get(key));
  } catch {
    return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
  if (!object) return new Response(null, { status: 404 });
  const response = new Response(
    object.body.pipeThrough(new TransformStream(), { signal: AbortSignal.timeout(5000) }),
    {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
        ETag: object.httpEtag,
      },
    }
  );
  ctx.waitUntil(cache.put(request.url, response.clone()));
  return request.method === 'GET' ? response : new Response(null, { headers: response.headers });
}
