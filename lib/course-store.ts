import { env } from 'cloudflare:workers';
import { readR2 } from '@/worker/r2';
import { lifetime } from '@/worker/lifetime';
import { notFound, redirect } from 'next/navigation';
import { coursePath } from './catalog';
import { CATALOG_KEY, courseKey, formerKey, SEMESTER_KEY, UPDATED_KEY } from './course-data';
import { lostWeek, practiceWeek } from './quiz';
import {
  isCourseCode,
  parseCatalog,
  parseCourse,
  parseFormer,
  parseSemester,
  parseUpdated,
} from './validate';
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

/** A file the site can do without. When it is missing or broken, the parts it feeds are left out. */
async function readOptional<T>(key: string, parse: (document: unknown) => T | null) {
  try {
    const document = await readDocument(key);
    if (document === undefined) return null;
    const parsed = parse(document);
    if (!parsed) console.error('Invalid ' + key);
    return parsed;
  } catch (error) {
    console.error(key + ' unavailable', error);
    return null;
  }
}

/** The courses NPTEL runs this semester. */
export function getSemester() {
  const scope = lifetime.getStore();
  const semester = scope?.semester ?? readOptional(SEMESTER_KEY, parseSemester);
  if (scope) scope.semester = semester;
  return semester;
}

export function getUpdated() {
  return readOptional(UPDATED_KEY, parseUpdated);
}

export async function readCourse(code: string) {
  if (!isCourseCode(code)) return null;
  const scope = lifetime.getStore();
  if (scope?.course?.code === code) return scope.course;
  const [document, former] = await Promise.all([
    readDocument(courseKey(code)),
    readOptional(formerKey(code), parseFormer),
  ]);
  if (document === undefined) return null;
  const parsed = parseCourse(document);
  if (!parsed || parsed.code !== code) throw new Error('Course document mismatch');
  const course = {
    ...parsed,
    assignments: parsed.assignments.map(a => {
      const own = former?.[a.week];
      return own ? { ...a, former: own } : a;
    }),
  };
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
