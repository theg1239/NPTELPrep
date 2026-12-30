import { env } from 'cloudflare:workers';
import { lifetime } from '@/worker/lifetime';
import { notFound } from 'next/navigation';
import { CATALOG_KEY, courseKey, type Catalog, type CourseDocument } from './course-data';

export function isCourseCode(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{9}$/.test(value);
}

export async function getCatalog() {
  const scope = lifetime.getStore();
  if (scope?.catalog) return scope.catalog;
  const object = await env.COURSE_DATA.get(CATALOG_KEY);
  if (!object) throw new Error('Course catalog unavailable');
  const catalog = await object.json<Catalog>();
  if (scope) scope.catalog = catalog;
  return catalog;
}

export async function readCourse(code: string) {
  if (!isCourseCode(code)) return null;
  const scope = lifetime.getStore();
  if (scope?.course?.code === code) return scope.course;
  const object = await env.COURSE_DATA.get(courseKey(code));
  if (!object) return null;
  const course = await object.json<CourseDocument>();
  if (course.code !== code) throw new Error('Course document mismatch');
  if (scope) scope.course = course;
  return course;
}

export async function getCourse(code: string) {
  const course = await readCourse(code);
  if (!course) notFound();
  return course;
}
