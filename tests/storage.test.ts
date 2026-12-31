import { afterEach, expect, it, vi } from 'vitest';
import {
  readStorage,
  reviewIds,
  recordStudy,
  saveBookmarks,
  courseProgress,
  quizProgress,
  viewedWeeks,
  loadBookmarks,
  saveStorage,
  watchStorage,
  flashcardAt,
  flashcardWeek,
  recentLecture,
  rememberLecture,
  saveFlashcard,
} from '@/lib/storage';
import { courses } from './fixtures';
import { dueLabel, loadTasks, localDay, msUntilMidnight, saveTasks } from '@/lib/study-plan';

afterEach(() => {
  vi.unstubAllGlobals();
});
it('isolates corrupt records and ignores malformed JSON or blocked storage', () => {
  const course = '106106126';
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  saved.set('quizProgress', '{');
  expect(quizProgress()).toEqual({});
  saveStorage('quizProgress', {
    [course]: { score: 1, total: 2, missed: ['1-2'] },
    '123456780': { missed: 1 },
  });
  expect(quizProgress()).toEqual({ [course]: { score: 1, total: 2, missed: ['1-2'] } });
  saveStorage('courseProgress', { [course]: 999 });
  expect(courseProgress()).toEqual({});
  saveStorage('weekProgress_' + course, { 'Week 0': true, 'Week 1': 'bad' });
  expect(viewedWeeks(course)).toEqual({ 'Week 0': true });
  saved.set('bookmarks_' + course, JSON.stringify(['lecture-1', null, {}]));
  expect(loadBookmarks(course)).toEqual(['lecture-1']);
  saveStorage('studyPlan_' + course, { tasks: [{}, null] });
  expect(loadTasks(course)).toEqual([]);
  vi.stubGlobal('localStorage', undefined);
  expect(() => saveStorage('quizProgress', {})).not.toThrow();
  expect(quizProgress()).toEqual({});
});

it('refreshes a page when another tab changes its data and when it is shown again', () => {
  const tab = new EventTarget();
  const page = { visibilityState: 'visible' };
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', tab);
  const refresh = vi.fn();
  const stop = watchStorage('studyPlan_a', refresh);
  const change = (key: string | null) =>
    tab.dispatchEvent(Object.assign(new Event('storage'), { key }));
  expect(refresh).toHaveBeenCalledOnce();
  change('studyPlan_b');
  expect(refresh).toHaveBeenCalledOnce();
  change('studyPlan_a');
  change(null);
  expect(refresh).toHaveBeenCalledTimes(3);
  tab.dispatchEvent(new Event('visibilitychange'));
  expect(refresh).toHaveBeenCalledTimes(4);
  page.visibilityState = 'hidden';
  tab.dispatchEvent(new Event('visibilitychange'));
  expect(refresh).toHaveBeenCalledTimes(4);
  stop();
  change('studyPlan_a');
  page.visibilityState = 'visible';
  tab.dispatchEvent(new Event('visibilitychange'));
  expect(refresh).toHaveBeenCalledTimes(4);

  const multi = vi.fn();
  const stopMulti = watchStorage(key => key === 'recentWeek' || key.startsWith('answers_'), multi);
  expect(multi).toHaveBeenCalledOnce();
  change('other');
  expect(multi).toHaveBeenCalledOnce();
  change('recentWeek');
  change('answers_106106126');
  expect(multi).toHaveBeenCalledTimes(3);
  stopMulti();
});

it('keeps the best percentage and migrates old missed text once, across weeks and courses', async () => {
  const course = courses[0].code;
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const other = { incorrectQuestions: ['Another course'] };
  saveStorage('courseProgress', { [course]: 76 });
  saveStorage('quizProgress', {
    [course]: { incorrectQuestions: [' How MANY bits  are in a byte? ', 'Missing'] },
    '106106127': other,
  });
  recordStudy(course, 4, 1);
  expect(courseProgress()[course]).toBe(76);
  const load = vi.fn(async () => [{ id: '2-1', text: 'How many bits are in a byte?' }]);
  expect(await reviewIds(course, load)).toEqual(['2-1']);
  expect(await reviewIds(course, load)).toEqual(['2-1']);
  expect(load).toHaveBeenCalledTimes(1);
  recordStudy(course, 4, { score: 0, total: 1, missed: ['1-2'] });
  expect(courseProgress()[course]).toBe(76);
  expect(readStorage('quizProgress')).toMatchObject({
    [course]: { unmatchedQuestions: ['Missing'] },
    '106106127': other,
  });
  recordStudy(course, 4, { score: 1, total: 1, missed: [] });
  recordStudy(course, 4, 2);
  expect(courseProgress()[course]).toBe(80);
});

it('does not count reading answers as progress', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  recordStudy('106106126', 12, 1);
  expect(viewedWeeks('106106126')).toEqual({ 'Week 1': true });
  expect(courseProgress()).toEqual({});
});

it('matches old bookmark IDs with study-plan titles and links, retaining unknowns on edit', () => {
  const { code, materials } = courses[0];
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  saveStorage('studyPlan_' + code, {
    courseCode: code,
    tasks: [
      {
        id: '1',
        materialId: '78',
        title: 'Introduction  transcript',
        completed: false,
        dueDate: '2026-12-31',
        notes: '',
      },
    ],
  });
  const key = 'bookmarks_' + code;
  saveStorage(key, ['78', '99', 'https://youtu.be/8mAITcNt710', 'Unknown title']);
  const ids = loadBookmarks(code, materials);
  expect(ids).toEqual(['transcript-1', '99', 'lecture-1']);
  saveBookmarks(
    code,
    ids.filter(id => id !== 'lecture-1')
  );
  expect(readStorage(key)).toEqual(['transcript-1', '99', 'Unknown title']);
});

it('reports failed planner, bookmark and study writes when storage is full', () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => {
      throw new DOMException('Full', 'QuotaExceededError');
    },
  });
  expect(saveTasks('106106126', [])).toBe(false);
  expect(saveBookmarks('106106126', ['lecture-1'])).toBe(false);
  expect(saveFlashcard('106106126', 1, 4)).toBe(false);
  expect(recordStudy('106106126', 2, 1)).toBe(false);
  expect(recordStudy('106106126', 2, { score: 1, total: 2, missed: ['1-2'] })).toBe(false);
});

it('remembers the last flashcard per course and week and ignores corrupt entries', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  expect(flashcardAt('106106126', 1)).toBeUndefined();
  expect(flashcardWeek('106106126')).toBeUndefined();
  expect(saveFlashcard('106106126', 1, 4)).toBe(true);
  expect(saveFlashcard('106106126', 2, 7)).toBe(true);
  expect(flashcardWeek('106106126')).toBe(2);
  expect(flashcardAt('106106126', 1)).toBe(4);
  expect(flashcardAt('106106126', 2)).toBe(7);
  expect(saveFlashcard('106106126', 1, 0)).toBe(true);
  expect(flashcardAt('106106126', 1)).toBe(0);
  saved.set('flashcards_106106126', JSON.stringify({ '1': -1, '2': 'bad', '3': 2 }));
  expect(flashcardAt('106106126', 1)).toBeUndefined();
  expect(flashcardAt('106106126', 2)).toBeUndefined();
  expect(flashcardAt('106106126', 3)).toBe(2);
  expect(flashcardWeek('106106126')).toBeUndefined();
});

it('reopens the flashcard that was left after the week gained or lost questions', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const cards = ['aaaa1111', 'bbbb2222', 'cccc3333'].map(version => ({ version }));
  const [first, second, third] = cards;
  if (!first || !second || !third) throw new Error('Three cards are needed');
  const added = { version: 'dddd4444' };
  saveFlashcard('106106126', 1, 1, second.version);
  expect(flashcardAt('106106126', 1, cards)).toBe(1);
  expect(flashcardAt('106106126', 1, [added, ...cards])).toBe(2);
  expect(flashcardAt('106106126', 1, [second, third])).toBe(0);
  // Its own question is gone, so the one in its place is next.
  expect(flashcardAt('106106126', 1, [first, third])).toBe(1);
  // Positions saved before versions were kept.
  saved.set('flashcards_106106126', JSON.stringify({ '1': 2, last: 1 }));
  expect(flashcardAt('106106126', 1, [added, ...cards])).toBe(2);
});

it('computes local calendar dates, year labels and next midnight across December to January', () => {
  const eve = new Date(2026, 11, 31, 23, 59, 55, 0);
  expect(localDay(eve)).toBe('2026-12-31');
  expect(localDay(eve, 1)).toBe('2027-01-01');
  expect(msUntilMidnight(eve)).toBe(5500);
  expect(dueLabel('2026-12-31', '2026-12-31')).toBe('31 Dec');
  expect(dueLabel('2027-01-02', '2026-12-31')).toBe('2 Jan 2027');
  expect(dueLabel('2026-12-31', '2027-01-01')).toBe('31 Dec 2026');
  expect(dueLabel('2027-01-02', '2027-01-01')).toBe('2 Jan');
});

it('remembers the last opened lecture globally and per course and ignores corrupt entries', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  expect(recentLecture()).toBeUndefined();
  expect(
    rememberLecture('106105191', 'Programming In Java', {
      id: 'lecture-30',
      title: 'I-O Stream-I',
      number: '30',
    })
  ).toBe(true);
  expect(
    rememberLecture('117106108', 'Basic Electrical Circuits', {
      id: 'lecture-70',
      title: "Norton's theorem",
      number: '70',
    })
  ).toBe(true);
  expect(recentLecture()).toMatchObject({
    course: '117106108',
    name: 'Basic Electrical Circuits',
    id: 'lecture-70',
    title: "Norton's theorem",
    number: '70',
  });
  expect(recentLecture('106105191')).toMatchObject({
    course: '106105191',
    id: 'lecture-30',
    title: 'I-O Stream-I',
    number: '30',
  });
  saved.set(
    'recentLecture',
    JSON.stringify({ last: { course: 'bad', id: 'lecture-1', title: 'X' } })
  );
  expect(recentLecture()).toBeUndefined();
});
