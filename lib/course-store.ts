import { env } from 'cloudflare:workers';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { CATALOG_KEY, courseKey, type Catalog, type CourseDocument } from './course-data';

export function isCourseCode(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{9}$/.test(value);
}

export const getCatalog = cache(async () => {
  const object = await env.COURSE_DATA.get(CATALOG_KEY);
  if (!object) throw new Error('Course catalog unavailable');
  return object.json<Catalog>();
});

export const getCourse = cache(async (code: string) => {
  if (!isCourseCode(code)) notFound();
  const object = await env.COURSE_DATA.get(courseKey(code));
  if (!object) notFound();
  const course = await object.json<CourseDocument>();
  if (course.code !== code) throw new Error('Course document mismatch');
  return course;
});
