import { askedFormula, findQuestions, pastedWords } from '@/lib/find-question';
import { findCourses } from '@/lib/find-course';
import { INDEX_KEY } from '@/lib/question-index';
import { RUNS_KEY, swayamCode } from '@/lib/swayam';
import { CATALOG_KEY, courseKey, SEMESTER_KEY } from '@/lib/course-data';
import { isCourseCode, parseCourse } from '@/lib/validate';
import { readR2 } from './r2';

/**
 * Answers /questions.json?q=, which finds a question from a line of it. With `courses` it also finds
 * courses, which a tab opened before that was added cannot show.
 */
export async function serveQuestions(
  url: URL,
  bucket: R2Bucket,
  ctx: Pick<ExecutionContext, 'waitUntil'>
) {
  const query = (url.searchParams.get('q') ?? '').slice(0, 600);
  const cache = await caches.open('questions');
  const key = new URL('/questions.json', url);
  key.searchParams.set('q', pastedWords(query).join(' '));
  // P=NP has no more words than "np", and finds other questions.
  const formula = askedFormula(query);
  if (formula) key.searchParams.set('formula', formula);
  const courses = url.searchParams.has('courses'),
    run = courses && swayamCode(query);
  if (courses) key.searchParams.set('courses', run || query.trim().toLowerCase());
  const hit = await cache.match(key.href);
  if (hit) return hit;

  async function read(file: string, version = '') {
    const at = new URL('/' + file + (version && '?v=' + version), url).href;
    const kept = await cache.match(at);
    if (kept) return kept.json<unknown>();
    const text = await readR2(async () => (await bucket.get(file))?.text());
    if (text === undefined) return undefined;
    // Every other file is kept under a version. The bucket holds on to the files of old versions.
    const age = [INDEX_KEY, RUNS_KEY, SEMESTER_KEY, CATALOG_KEY].includes(file) ? 3600 : 31536000;
    ctx.waitUntil(
      cache.put(at, new Response(text, { headers: { 'cache-control': 'public, max-age=' + age } }))
    );
    const value: unknown = JSON.parse(text);
    return value;
  }

  async function course(code: string, version: string) {
    if (!isCourseCode(code)) return null;
    return parseCourse(await read(courseKey(code), version));
  }

  try {
    const [named, asked] = await Promise.all([
      courses ? findCourses(query, read) : [],
      run ? [] : findQuestions(query, { read, course }),
    ]);
    const found = [...named, ...asked];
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
