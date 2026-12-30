import { findQuestions } from '@/lib/find-question';
import { INDEX_KEY, questionWords } from '@/lib/question-index';
import { readCourse } from '@/lib/course-store';
import { readR2 } from './r2';

/** Answers /questions.json?q=, which finds a question from a line of it. */
export async function serveQuestions(
  url: URL,
  bucket: R2Bucket,
  ctx: Pick<ExecutionContext, 'waitUntil'>
) {
  const query = (url.searchParams.get('q') ?? '').slice(0, 600);
  const cache = await caches.open('questions');
  const key = new URL('/questions.json', url);
  key.searchParams.set('q', questionWords(query).join(' '));
  const hit = await cache.match(key.href);
  if (hit) return hit;

  async function read(file: string) {
    const at = new URL('/' + file, url).href;
    const kept = await cache.match(at);
    if (kept) return kept.json<unknown>();
    const text = await readR2(async () => (await bucket.get(file))?.text());
    if (text === undefined) return undefined;
    // The other files carry their version in their name.
    const age = file === INDEX_KEY ? 300 : 31536000;
    ctx.waitUntil(
      cache.put(at, new Response(text, { headers: { 'cache-control': 'public, max-age=' + age } }))
    );
    const value: unknown = JSON.parse(text);
    return value;
  }

  try {
    const found = await findQuestions(query, { read, course: readCourse });
    // Finding nothing can mean the index is still being uploaded.
    const response = Response.json(found, {
      headers: { 'cache-control': 'public, max-age=' + (found.length ? 3600 : 300) },
    });
    ctx.waitUntil(cache.put(key.href, response.clone()));
    return response;
  } catch (error) {
    console.error('Question search failed', error);
    return new Response(null, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
