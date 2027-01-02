import type { Material } from './course-data';
import { videoId } from './materials';
import { record, count, isCourseCode } from './validate';
import { sameQuestion, type Current } from './question-version';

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
  load: (code: string) => Promise<{ id: string; text: string; version?: string }[]>
) {
  const { entry } = quizRecord(course);
  const previous = entry['incorrectQuestions'];
  if (!Array.isArray(previous)) {
    const missed = entry['missed'];
    return missedIds(missed) ? missed : [];
  }
  const index = await load(course);
  const byText = new Map<string, string[]>(),
    versions: Record<string, string> = {};
  for (const { id, text, version } of index) {
    const key = normalize(text);
    if (key) byText.set(key, [...(byText.get(key) ?? []), id]);
    if (version) versions[id] = version;
  }
  const { all, entry: current } = quizRecord(course);
  const stored = current['missed'];
  const missed = new Set(missedIds(stored) ? stored : []),
    known: Record<string, unknown> = record(current['versions']) ? current['versions'] : {};
  const unmatched = previous.filter((text: unknown) => {
    const ids = typeof text === 'string' ? byText.get(normalize(text)) : undefined;
    if (!ids) return true;
    for (const id of ids) {
      if (!missed.has(id) && versions[id]) known[id] = versions[id];
      missed.add(id);
    }
    return false;
  });
  delete current['incorrectQuestions'];
  current['missed'] = [...missed];
  current['versions'] = known;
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

function links(m: Material) {
  return m.type === 'video' ? [m.url] : m.links.map(link => link.url);
}

/** The title and address of each saved lecture, as a new list can give its ID to another one. */
function describe(course: string, saved: unknown[], shown: string[], materials: Material[]) {
  const key = 'bookmarkDetails_' + course,
    old = readStorage(key),
    details: Record<string, unknown> = {};
  for (const id of saved.filter(bookmarkId)) {
    const m = shown.includes(id) && materials.find(m => m.id === id);
    if (m) details[id] = { title: m.title, url: links(m)[0] ?? '' };
    else if (record(old) && old[id]) details[id] = old[id];
  }
  if (JSON.stringify(old) !== JSON.stringify(details)) saveStorage(key, details);
}

export function loadBookmarks(course: string, materials: Material[] = []): string[] {
  const key = 'bookmarks_' + course;
  const saved = readStorage(key);
  if (!Array.isArray(saved)) return [];
  if (!materials.length) return saved.filter(bookmarkId);
  const details = readStorage('bookmarkDetails_' + course);
  const known = record(details) ? details : {};
  const current = new Set(
    materials
      .filter(m => {
        const was = known[m.id];
        return (
          !record(was) ||
          normalize(String(was['title'])) === normalize(m.title) ||
          links(m).some(url => url === was['url'])
        );
      })
      .map(m => m.id)
  );
  const plan = readStorage('studyPlan_' + course);
  const tasks: unknown[] = record(plan) && Array.isArray(plan['tasks']) ? plan['tasks'] : [];
  const converted = saved.map((item: unknown) => {
    if (typeof item === 'string' && current.has(item)) return item;
    const was = typeof item === 'string' ? known[item] : undefined;
    const hint = record(item)
      ? item
      : record(was)
        ? was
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
  // An ID that now belongs to another lecture must not show that one as saved.
  const ids = unique
    .filter(bookmarkId)
    .filter(id => current.has(id) || !materials.some(m => m.id === id));
  describe(course, unique, ids, materials);
  return ids;
}

export function saveBookmarks(course: string, ids: string[], materials: Material[] = []) {
  const key = 'bookmarks_' + course;
  const saved = readStorage(key);
  const unmatched = Array.isArray(saved) ? saved.filter(item => !bookmarkId(item)) : [];
  if (!saveStorage(key, [...ids, ...unmatched])) return false;
  describe(course, ids, ids, materials);
  return true;
}

/** Where a card is now. A corrected week can have more or fewer questions before it. */
export function cardPlace(cards: Current[], at: number, version: unknown) {
  if (typeof version !== 'string' || sameQuestion(version, cards[at])) return at;
  const moved = cards.findIndex(card => sameQuestion(version, card));
  return moved < 0 ? at : moved;
}

export function flashcardAt(course: string, week: number, cards: Current[] = []) {
  const saved = readStorage('flashcards_' + course);
  if (!record(saved)) return;
  const { [String(week)]: at, versions } = saved;
  if (count(at)) return cardPlace(cards, at, record(versions) ? versions[week] : undefined);
}

/** The week whose flashcards were opened last. */
export function flashcardWeek(course: string) {
  const saved = readStorage('flashcards_' + course);
  const week = record(saved) ? saved['last'] : undefined;
  return count(week) ? week : undefined;
}

export function saveFlashcard(course: string, week: number, card: number, version?: string) {
  const key = 'flashcards_' + course;
  const input = readStorage(key),
    saved = record(input) ? input : {};
  const versions = { ...(record(saved['versions']) && saved['versions']), [week]: version };
  return saveStorage(key, { ...saved, [week]: card, last: week, versions });
}

export type RecentLecture = {
  course: string;
  name: string;
  id: string;
  title: string;
  number?: string;
  opened: number;
};

export function recentLecture(code?: string): RecentLecture | undefined {
  const input = readStorage('recentLecture');
  if (!record(input)) return;
  const item = code ? input[code] : input['last'];
  if (!record(item)) return;
  const { course, name, id, title, number, opened } = item;
  if (
    isCourseCode(course) &&
    (!code || code === course) &&
    typeof name === 'string' &&
    bookmarkId(id) &&
    typeof title === 'string' &&
    title.trim()
  )
    return {
      course,
      name,
      id,
      title,
      ...(typeof number === 'string' && /^\d+$/.test(number) && { number }),
      opened: count(opened) ? opened : 0,
    };
}

export function rememberLecture(
  course: string,
  name: string,
  lecture: { id: string; title: string; number?: string | undefined }
) {
  const input = readStorage('recentLecture');
  const next = {
    course,
    name,
    id: lecture.id,
    title: lecture.title,
    ...(lecture.number && { number: lecture.number }),
    opened: Date.now(),
  };
  return saveStorage('recentLecture', {
    ...(record(input) ? input : {}),
    last: next,
    [course]: next,
  });
}
