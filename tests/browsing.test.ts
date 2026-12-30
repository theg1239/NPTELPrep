import { expect, it, vi } from 'vitest';
import { courses, catalog } from './fixtures';
import { filterCourses, searchCatalog, parseIndex, indexRow } from '@/lib/catalog';
import { filterMaterials, lectures } from '@/lib/materials';
import { loadTasks, saveTasks, summarizeTasks } from '@/lib/study-plan';

it('finds materials-only courses and sorts catalog without mutating it', () => {
  expect(searchCatalog(catalog.courses, 'ALGORITHMS')[0]?.code).toBe('106106127');
  expect(filterCourses(catalog.courses, '127', 'questions')[0]?.code).toBe('106106127');
  const reversed = catalog.courses.toReversed();
  expect(filterCourses(reversed, '', 'popular')).toEqual(catalog.courses);
  expect(reversed[0]?.code).toBe('106106127');
});
it('filters materials and bookmarks using stable string IDs', () => {
  const items = courses[0].materials;
  expect(filterMaterials(items, '', 'bookmarked', ['lecture-1'])).toEqual([items[0]]);
  expect(filterMaterials(items, 'INTRO', 'documents', [])).toEqual([items[1]]);
});
it('persists tasks per course and separates completed tasks', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const task = {
    id: '1',
    materialId: 'book-1',
    title: 'Read',
    completed: false,
    dueDate: '2026-12-01',
    notes: '',
  };
  const tasks = [task, { ...task, id: '2', completed: true }];
  saveTasks('a', tasks);
  expect(loadTasks('b')).toEqual([]);
  expect(summarizeTasks(loadTasks('a'))).toEqual({
    completedTasks: [tasks[1]],
    upcomingTasks: [task],
    progressPercentage: 50,
  });
  vi.unstubAllGlobals();
});

it('round-trips compact listings and matches unordered terms across fields', () => {
  const [course] = courses;
  const listings = parseIndex([indexRow({ ...course, professor: 'Ada Lovelace' })]);
  expect(searchCatalog(listings, 'MADRAS ada 106 data')).toHaveLength(1);
  expect(filterCourses(listings, 'structures programming', 'popular')).toHaveLength(1);
  expect(searchCatalog(listings, 'ada missing')).toEqual([]);
  expect(() => parseIndex([['invalid']])).toThrow();
});

it('groups a lecture with each transcript language and keeps unpaired audio and books', () => {
  const [video, transcript] = courses[0].materials;
  if (!video || transcript?.type !== 'transcript') throw Error('Missing lecture fixture');
  const links = [...transcript.links, { language: 'Hindi', url: 'https://example.org/hi.pdf' }];
  const rows = lectures([video, { ...transcript, links }, ...courses[1].materials]);
  expect(rows).toHaveLength(3);
  expect(rows.find(r => r.item === video)?.transcript?.links).toEqual(links);
  expect(rows.map(r => r.item.type)).toContain('audio');
  expect(rows[0]?.item.type).toBe('book');
});
