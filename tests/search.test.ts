import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  asksForAnswers,
  askedWeek,
  closeCourses,
  indexRow,
  parseIndex,
  searchCatalog,
  weekRow,
} from '@/lib/catalog';
import { findQuestions } from '@/lib/find-question';
import { INDEX_KEY, indexQuestions } from '@/lib/question-index';
import { parseFound } from '@/components/use-questions';
import { courses } from './fixtures';

const file = (name: string) => readFileSync(new URL('./data/' + name, import.meta.url), 'utf8');
// The courses most students take, and the ones that come close in these searches.
const listed = parseIndex(JSON.parse(file('courses.json')));
/** What a student types, and the courses that may come first, with the week it should open. */
const searches = file('searches.tsv')
  .trimEnd()
  .split('\n')
  .map(line => {
    const [query = '', wanted = ''] = line.split('\t');
    return [query, wanted.split(' ')] as const;
  });

function opens(query: string) {
  const [first] = searchCatalog(listed, query),
    week = askedWeek(query);
  if (!first) return '';
  return first.code + (week !== undefined && first.weeks?.includes(week) ? '#w' + week : '');
}

it.each(searches)('opens the right course for "%s"', (query, wanted) => {
  expect(wanted).toContain(opens(query));
});

it('reads the week only when one is asked for', () => {
  expect(askedWeek('java w7')).toBe(7);
  expect(askedWeek('week 03 iot')).toBe(3);
  expect(askedWeek('2nd assignment of dbms')).toBe(2);
  expect(askedWeek('marketing management 2')).toBeUndefined();
  expect(askedWeek('5g')).toBeUndefined();
  expect(asksForAnswers('iot week 3 solution')).toBe(true);
  expect(asksForAnswers('iot week 3')).toBe(false);
});

it('carries the weeks in the index and still reads one without them', () => {
  const [course] = courses;
  expect(parseIndex([weekRow({ ...course, weeks: [0, 3, 12, 31] })])[0]?.weeks).toEqual([
    0, 3, 12, 31,
  ]);
  expect(parseIndex([indexRow(course)])[0]?.weeks).toEqual([]);
});

it('offers the closest courses when none holds every word', () => {
  expect(searchCatalog(listed, 'labor law')).toEqual([]);
  expect(closeCourses(listed, 'labor law')[0]?.name).toMatch(/labour/i);
  expect(closeCourses(listed, 'zzzzz')).toEqual([]);
});

const files = indexQuestions(courses, () => 'v1');
const store = {
  read: async (key: string): Promise<unknown> => {
    const text = files.get(key);
    return text === undefined ? undefined : JSON.parse(text);
  },
  course: async (code: string) => courses.find(c => c.code === code) ?? null,
};

it('finds a question from a line of it, with its options or with a slip', async () => {
  const at = async (query: string) => {
    const [first] = parseFound(await findQuestions(query, store));
    return first && [first.code, first.week, first.number];
  };
  expect(await at('Which data structure uses first in, first out order?')).toEqual([
    '106106126',
    1,
    1,
  ]);
  expect(await at('Q1. data structure uses first in first out a) Stack b) Queue')).toEqual([
    '106106126',
    1,
    1,
  ]);
  expect(await at('which data structre uses first in first out order')).toEqual([
    '106106126',
    1,
    1,
  ]);
  expect(await at('photosynthesis in green plants')).toBeUndefined();
});

it('finds no questions before the index is there', async () => {
  const empty = { ...store, read: async () => undefined };
  expect(files.has(INDEX_KEY)).toBe(true);
  expect(await findQuestions('first in first out', empty)).toEqual([]);
});
