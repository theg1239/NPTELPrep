import { beforeEach, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import type { Semester, Updated } from '@/lib/course-data';
import { guides } from '@/lib/guides';
import { site } from '@/lib/seo';
import { catalog, courses, semester } from './fixtures';

const files = vi.hoisted((): { semester: Semester | null; updated: Updated | null } => ({
  semester: null,
  updated: null,
}));
const watched = vi.hoisted(() => ({ institute: null, weeks: [], questionCount: 0, videoCount: 9 }));
vi.mock('@/lib/course-store', () => ({
  getCatalog: async () => ({
    ...catalog,
    courses: [
      ...[0, 1, 2, 3].map(i => ({
        ...courses[0],
        code: String(106106126 + i),
        professor: i < 3 ? 'Prof. A Rao, Prof. B Kumar' : 'Prof. C Jain',
        institute: i ? 'IIT(BHU) Varanasi' : 'IIT (BHU) Varanasi',
      })),
      { ...courses[0], code: '118106001', institute: null, weeks: [1, 2], thinWeeks: [2] },
      { ...courses[0], ...watched, code: '118106002' },
      { ...courses[0], ...watched, code: '118106003', unsearched: true },
    ],
  }),
  getSemester: async () => files.semester,
  getUpdated: async () => files.updated,
}));
const groups = ['/courses', '/institutes/iit-bhu-varanasi', '/subjects/computer-science'];
beforeEach(() => {
  files.semester = null;
  files.updated = null;
});

it('lists each canonical page once, with the day its own content last changed', async () => {
  const day = (page: string, weeks = {}) => ({ page, lectures: '2026-12-01', weeks });
  files.semester = semester;
  files.updated = {
    '106106126': day('2026-12-29', { '1': '2026-12-28' }),
    '106106127': day('2026-12-31'),
  };
  const entries = await sitemap();
  expect(new Set(entries.map(e => e.url)).size).toBe(entries.length);
  const expected: [string, string | undefined][] = [
    ['/', undefined],
    ['/institutes', undefined],
    ['/score-calculator', undefined],
    ['/semester', '2026-12-31'],
    ['/semester/exam-dates', '2026-12-31'],
    ['/semester/12-week-courses', '2026-12-31'],
    ['/courses/106106126', '2026-12-29'],
    ['/courses/106106126/lectures', '2026-12-01'],
    ['/courses/106106126/week/1/answers', '2026-12-28'],
    ['/courses/106106126/week/2/answers', undefined],
    ['/courses/106106128', undefined],
    ...groups.map((path): [string, string] => [path, '2026-12-31']),
    ...guides.map((guide): [string, string] => [guide.path, guide.updated]),
  ];
  for (const [path, lastModified] of expected)
    expect(entries, path).toContainEqual({
      url: site + path,
      ...(lastModified && { lastModified }),
    });
});

it('leaves out pages with little on them', async () => {
  const paths = (await sitemap()).map(e => e.url.slice(site.length));
  expect(paths.filter(p => p.startsWith('/professors/'))).toEqual([]);
  expect(paths.filter(p => p.startsWith('/courses/118106001/week'))).toEqual([
    '/courses/118106001/week/1/answers',
  ]);
  expect(paths).toContain('/courses/118106001');
  expect(paths).toContain('/courses/118106002/lectures');
  expect(paths).not.toContain('/courses/118106003/lectures');
});

it('gives no day it does not know, and leaves out a semester without a list', async () => {
  const entries = await sitemap();
  for (const path of [...groups, '/courses/106106126'])
    expect(entries, path).toContainEqual({ url: site + path });
  expect(entries.filter(e => e.url.startsWith(site + '/semester'))).toEqual([]);
});
