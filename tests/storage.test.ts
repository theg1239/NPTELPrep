import { afterEach, expect, it, vi } from 'vitest';
import {
  courseProgress,
  quizProgress,
  viewedWeeks,
  loadBookmarks,
  saveStorage,
} from '@/lib/storage';
import { loadTasks } from '@/lib/study-plan';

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
