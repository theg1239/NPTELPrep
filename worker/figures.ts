import { isFigureKey } from '@/lib/validate';

export async function serveFigure(
  request: Request,
  bucket: R2Bucket,
  ctx: Pick<ExecutionContext, 'waitUntil'>
) {
  const url = new URL(request.url);
  const key = url.pathname.slice(1);
  if (!isFigureKey(key) || url.search) return new Response(null, { status: 404 });
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  const cache = await caches.open('figures');
  const hit = await cache.match(request.url);
  if (hit) return request.method === 'GET' ? hit : new Response(null, { headers: hit.headers });
  const object = await bucket.get(key);
  if (!object) return new Response(null, { status: 404 });
  const response = new Response(object.body, {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      ETag: object.httpEtag,
    },
  });
  ctx.waitUntil(cache.put(request.url, response.clone()));
  return request.method === 'GET' ? response : new Response(null, { headers: response.headers });
}
