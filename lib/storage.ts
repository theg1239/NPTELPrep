import type { Material } from './course-data';
import { videoId } from './materials';
import { record, count, isCourseCode } from './validate';

type Area = 'localStorage' | 'sessionStorage';

export function readStorage(key: string, area: Area = 'localStorage'): unknown {
  try {
    const value = globalThis[area].getItem(key);
    return value === null ? null : JSON.parse(value);
  } catch {
    return null;
  }
}

export function saveStorage(
  key: string,
  value: Record<string, unknown> | unknown[],
  area: Area = 'localStorage'
) {
  try {
    globalThis[area].setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // Blocked storage or a full quota must not interrupt a quiz.
    return false;
  }
}

/** Also runs when the page is shown again, as a phone can keep one open for days. */
export function watchStorage(key: string | ((key: string) => boolean), refresh: () => void) {
  function changed(event: StorageEvent) {
    if (event.key === null || (typeof key === 'string' ? event.key === key : key(event.key)))
      refresh();
  }
  function shown() {
    if (document.visibilityState === 'visible') refresh();
  }
  refresh();
  window.addEventListener('storage', changed);
  window.addEventListener('pageshow', refresh);
  window.addEventListener('visibilitychange', shown);
  return () => {
    window.removeEventListener('visibilitychange', shown);
    window.removeEventListener('storage', changed);
    window.removeEventListener('pageshow', refresh);
  };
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
type Missed = { missed: string[]; versions?: Record<string, unknown> };

export function missedIds(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every(item => typeof item === 'string' && /^\d+-\d+$/.test(item))
  );
}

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
      missedIds(value['missed'])
  );
}

function normalize(value: string) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function quizRecord(course: string) {
  const saved = readStorage('quizProgress');
  const all = record(saved) ? saved : {};
  const entry = all[course];
  return { all, entry: record(entry) ? entry : {} };
}

export async function reviewIds(
  course: string,
  load: (code: string) => Promise<{ id: string; text: string }[]>
) {
  const { entry } = quizRecord(course);
  const previous = entry['incorrectQuestions'];
  if (!Array.isArray(previous)) {
    const missed = entry['missed'];
    return missedIds(missed) ? missed : [];
  }
  const index = await load(course);
  const byText = new Map<string, string[]>();
  for (const { id, text } of index) {
    const key = normalize(text);
    if (key) byText.set(key, [...(byText.get(key) ?? []), id]);
  }
  const { all, entry: current } = quizRecord(course);
  const stored = current['missed'];
  const missed = new Set(missedIds(stored) ? stored : []);
  const unmatched = previous.filter((text: unknown) => {
    const ids = typeof text === 'string' ? byText.get(normalize(text)) : undefined;
    if (!ids) return true;
    for (const id of ids) missed.add(id);
    return false;
  });
  delete current['incorrectQuestions'];
  current['missed'] = [...missed];
  if (unmatched.length) current['unmatchedQuestions'] = unmatched;
  saveStorage('quizProgress', { ...all, [course]: current });
  return [...missed];
}

export function recordMissed(course: string, missed: Missed) {
  const { all, entry } = quizRecord(course);
  return saveStorage('quizProgress', { ...all, [course]: { ...entry, ...missed } });
}

/** The version each missed question had, by the number it had then. */
export function missedVersions(course: string) {
  const { versions } = quizRecord(course).entry,
    result: Record<string, string> = {};
  if (record(versions))
    for (const [id, version] of Object.entries(versions))
      if (missedIds([id]) && typeof version === 'string') result[id] = version;
  return result;
}

export function recordStudy(
  course: string,
  totalWeeks: number,
  activity: number | (Progress & Missed)
) {
  const viewed = viewedWeeks(course);
  let saved = true;
  if (typeof activity === 'number') {
    viewed['Week ' + activity] = true;
    saved = saveStorage('weekProgress_' + course, viewed);
  } else {
    const { all, entry } = quizRecord(course);
    saved = saveStorage('quizProgress', { ...all, [course]: { ...entry, ...activity } });
  }
  const quiz = typeof activity === 'number' ? quizProgress()[course] : activity;
  // Reading answers is not a score, so without a quiz there is no progress to show.
  if (!quiz) return saved;
  const performance = quiz.score / quiz.total;
  const coverage = Math.min(Object.keys(viewed).length / Math.max(1, totalWeeks), 1);
  const progress = courseProgress();
  progress[course] = Math.max(progress[course] ?? 0, Math.round(40 * coverage + 60 * performance));
  return saveStorage('courseProgress', progress) && saved;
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

function bookmarkId(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]+$/.test(value);
}

export function loadBookmarks(course: string, materials: Material[] = []): string[] {
  const key = 'bookmarks_' + course;
  const saved = readStorage(key);
  if (!Array.isArray(saved)) return [];
  const current = new Set(materials.map(m => m.id));
  if (!materials.length || saved.every(id => current.has(id))) return saved.filter(bookmarkId);
  const plan = readStorage('studyPlan_' + course);
  const tasks: unknown[] = record(plan) && Array.isArray(plan['tasks']) ? plan['tasks'] : [];
  const converted = saved.map((item: unknown) => {
    if (typeof item === 'string' && current.has(item)) return item;
    const hint = record(item)
      ? item
      : tasks.find((t: unknown) => record(t) && t['materialId'] === item);
    const url = record(hint) ? hint['url'] : item;
    const title = record(hint) ? hint['title'] : item;
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
      const video = videoId(url);
      const match = materials.find(m =>
        m.type === 'video'
          ? m.url === url || (video && videoId(m.url) === video)
          : m.links.some(link => link.url === url)
      );
      if (match) return match.id;
    }
    if (typeof title === 'string' && title.trim() && !/^\d+$/.test(title)) {
      const matches = materials.filter(m => normalize(m.title) === normalize(title));
      if (matches.length === 1 && matches[0]) return matches[0].id;
    }
    return item;
  });
  const unique = [...new Set(converted)];
  if (converted.some((value, i) => value !== saved[i])) saveStorage(key, unique);
  return unique.filter(bookmarkId);
}

export function saveBookmarks(course: string, ids: string[]) {
  const key = 'bookmarks_' + course;
  const saved = readStorage(key);
  const unmatched = Array.isArray(saved) ? saved.filter(item => !bookmarkId(item)) : [];
  return saveStorage(key, [...ids, ...unmatched]);
}
