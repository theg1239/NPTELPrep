import { record, count, isCourseCode } from './validate';

export function readStorage(key: string): unknown {
  try {
    const value = localStorage.getItem(key);
    return value === null ? null : JSON.parse(value);
  } catch {
    return null;
  }
}

export function saveStorage(key: string, value: Record<string, unknown> | string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Blocked storage or a full quota must not interrupt a quiz.
  }
}

function entries<T>(key: string, valid: (value: unknown, id: string) => value is T) {
  const input = readStorage(key);
  const result: Record<string, T> = {};
  if (record(input))
    for (const [id, value] of Object.entries(input)) {
      if (id !== '__proto__' && valid(value, id)) result[id] = value;
    }
  return result;
}

type Progress = { score: number; total: number; missed: string[] };
export function quizProgress() {
  return entries(
    'quizProgress',
    (value, id): value is Progress =>
      isCourseCode(id) &&
      record(value) &&
      count(value['score']) &&
      count(value['total']) &&
      value['total'] > 0 &&
      value['score'] <= value['total'] &&
      Array.isArray(value['missed']) &&
      value['missed'].every(item => typeof item === 'string' && /^\d+-\d+$/.test(item))
  );
}

export function viewedWeeks(course: string) {
  return entries(
    'weekProgress_' + course,
    (value, id): value is true => value === true && /^Week \d+$/.test(id)
  );
}

export function courseProgress() {
  return entries(
    'courseProgress',
    (value, id): value is number => isCourseCode(id) && count(value) && value <= 100
  );
}

export function announcements() {
  return entries('feature-announcements', count);
}

export function loadBookmarks(course: string): string[] {
  const value = readStorage('bookmarks_' + course);
  return Array.isArray(value)
    ? value.filter(
        (item: unknown): item is string => typeof item === 'string' && /^[\w-]+$/.test(item)
      )
    : [];
}
