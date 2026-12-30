import { env } from 'cloudflare:workers';
import { lifetime } from '@/worker/lifetime';
import { notFound } from 'next/navigation';
import { CATALOG_KEY, courseKey } from './course-data';
import { isCourseCode, parseCatalog, parseCourse } from './validate';
export { isCourseCode };

export async function getCatalog() {
  const scope = lifetime.getStore();
  if (scope?.catalog) return scope.catalog;
  const object = await env.COURSE_DATA.get(CATALOG_KEY);
  if (!object) throw new Error('Course catalog unavailable');
  const catalog = parseCatalog(await object.json<unknown>());
  if (!catalog) throw new Error('Invalid course catalog');
  if (scope) scope.catalog = catalog;
  return catalog;
}

export async function readCourse(code: string) {
  if (!isCourseCode(code)) return null;
  const scope = lifetime.getStore();
  if (scope?.course?.code === code) return scope.course;
  const object = await env.COURSE_DATA.get(courseKey(code));
  if (!object) return null;
  const course = parseCourse(await object.json<unknown>());
  if (!course || course.code !== code) throw new Error('Course document mismatch');
  if (scope) scope.course = course;
  return course;
}

export async function getCourse(code: string) {
  const course = await readCourse(code);
  if (!course) notFound();
  return course;
}
