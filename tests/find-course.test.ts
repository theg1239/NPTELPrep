import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { searchCatalog } from '@/lib/catalog';
import { findCourses } from '@/lib/find-course';
import { inLatin } from '@/lib/other-scripts';
import { earlierRuns, RUNS_KEY, swayamCode } from '@/lib/swayam';
import { catalog, courses, semester } from './fixtures';

const files: Record<string, unknown> = {
  'catalog.json': catalog,
  'semester.json': semester,
  [RUNS_KEY]: { 'noc25-cs11': '106106127' },
};
const find = (query: string) => findCourses(query, async key => files[key]);
const [known, , unlisted] = semester.courses;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2027-01-02T12:00:00+05:30') });
});
afterEach(() => {
  vi.useRealTimers();
});

it('reads a SWAYAM code however it is written', () => {
  for (const text of [
    'noc25-cs11',
    'noc25_cs11',
    'NOC25CS11',
    'noc25 cs11 week 3 answers',
    'https://onlinecourses.nptel.ac.in/noc25_cs11/preview',
    'https://onlinecourses.nptel.ac.in/e-learning/preview/noc25_cs11',
    'noc25_cs11_assignment_Week_1',
  ])
    expect(swayamCode(text), text).toBe('noc25-cs11');
  expect(swayamCode('noc25-cs5')).toBe('noc25-cs05');
  for (const text of ['noc', 'noc25', 'nocturnal animals', 'NOC:Cloud Computing', '106105166'])
    expect(swayamCode(text), text).toBeUndefined();
});

it('finds the course of a SWAYAM code, of this semester or an earlier one', async () => {
  expect(await find(known.url)).toMatchObject([{ code: known.code, number: 0 }]);
  expect(await find('NOC25CS11 week 2')).toMatchObject([{ code: '106106127', number: 0 }]);
  expect(await find('noc24-cs99')).toEqual([]);
});

it('says that a course of this semester is not here, until its exam is over', async () => {
  const row = {
    code: '',
    course: unlisted.name,
    text: expect.stringContaining('Runs in January 2027, not here yet'),
  };
  expect(await find(unlisted.id)).toMatchObject([row]);
  expect(await find(unlisted.name.toLowerCase())).toMatchObject([row]);
  expect(await find('first in first out order')).toEqual([]);
  vi.setSystemTime(new Date('2027-06-01'));
  expect(await find(unlisted.name.toLowerCase())).toEqual([]);
});

it('knows no courses before its files are there', async () => {
  for (const query of ['noc27-cs01', 'a new course', 'मशीन'])
    expect(await findCourses(query, async () => undefined)).toEqual([]);
});

it('takes the earlier codes from the titles of assignments', () => {
  const [course] = courses;
  const titled = (code: string, title: string) => ({
    ...course,
    code,
    assignments: [{ week: 1, title, questions: [] }],
  });
  expect(
    earlierRuns([
      titled('106106126', 'noc24_cs45_assignment_Week_1'),
      titled('106106127', 'Week 1 : Assignment 1'),
    ])
  ).toEqual({ 'noc24-cs45': '106106126' });
});

it('reads an English title written in an Indian script', () => {
  const listed = [
    'Cloud Computing',
    'Python for Data Science',
    'Data Base Management System',
    'Introduction to Machine Learning',
    'Fluid Mechanics',
    'Quality Design And Control',
    'Energy Resources',
    'Supply Chains',
  ].map((name, i) => ({ ...courses[0], code: String(106105100 + i), name }));
  const first = (query: string) => searchCatalog(listed, inLatin(query, listed))[0]?.name;
  for (const [query, name] of [
    ['क्लाउड कंप्यूटिंग', 'Cloud Computing'],
    ['क्लाउड कंप्यूटिंग सप्ताह 3 उत्तर', 'Cloud Computing'],
    ['डेटा साइंस', 'Python for Data Science'],
    ['मशीन लर्निंग', 'Introduction to Machine Learning'],
    ['डेटाबेस मैनेजमेंट सिस्टम', 'Data Base Management System'],
    ['फ्लूइड मैकेनिक्स', 'Fluid Mechanics'],
    ['பைதான்', 'Python for Data Science'],
    ['மெஷின் லேர்னிங்', 'Introduction to Machine Learning'],
    ['ক্লাউড কম্পিউটিং', 'Cloud Computing'],
    ['క్లౌడ్ కంప్యూటింగ్', 'Cloud Computing'],
    ['ಕ್ಲೌಡ್ ಕಂಪ್ಯೂಟಿಂಗ್', 'Cloud Computing'],
    ['ക്ലൗഡ് കമ്പ്യൂട്ടിംഗ്', 'Cloud Computing'],
  ] as const)
    expect(first(query), query).toBe(name);
  expect(inLatin('अंग्रेजी', listed)).toBe('अंग्रेजी');
  expect(inLatin('Cloud computing', listed)).toBe('Cloud computing');
});
