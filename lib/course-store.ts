import { env } from 'cloudflare:workers';
import { readR2 } from '@/worker/r2';
import { lifetime } from '@/worker/lifetime';
import { notFound, redirect } from 'next/navigation';
import { coursePath } from './catalog';
import { CATALOG_KEY, courseKey } from './course-data';
import { lostWeek, practiceWeek } from './quiz';
import { isCourseCode, parseCatalog, parseCourse } from './validate';
export { isCourseCode };

function readDocument(key: string) {
  return readR2(async () => {
    const object = await env.COURSE_DATA.get(key);
    return object ? object.json<unknown>() : undefined;
  });
}

export async function getCatalog() {
  const scope = lifetime.getStore();
  if (scope?.catalog) return scope.catalog;
  const document = await readDocument(CATALOG_KEY);
  if (document === undefined) throw new Error('Course catalog unavailable');
  const catalog = parseCatalog(document);
  if (!catalog) throw new Error('Invalid course catalog');
  if (scope) scope.catalog = catalog;
  return catalog;
}

export async function readCourse(code: string) {
  if (!isCourseCode(code)) return null;
  const scope = lifetime.getStore();
  if (scope?.course?.code === code) return scope.course;
  const document = await readDocument(courseKey(code));
  if (document === undefined) return null;
  const course = parseCourse(document);
  if (!course || course.code !== code) throw new Error('Course document mismatch');
  if (scope) scope.course = course;
  return course;
}

export async function getCourse(code: string) {
  const course = await readCourse(code);
  if (!course) notFound();
  return course;
}

/** One week and its questions. The worker sends full page loads on in the same way. */
export async function getWeek(code: string, requested: unknown) {
  const course = await getCourse(code),
    part = practiceWeek(course, requested);
  if (part) return { course, ...part };
  if (lostWeek(requested, course.weeks.at(-1))) redirect(coursePath(course));
  notFound();
}
