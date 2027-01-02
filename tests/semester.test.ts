import { afterEach, expect, it, vi } from 'vitest';
import type { Run } from '@/lib/course-data';
import {
  courseLengths,
  currentRun,
  examDays,
  lengthFrom,
  lengthPath,
  runCredit,
  runsByExam,
  runsBySubject,
  usualDays,
} from '@/lib/semester';
import { parseSemester, parseUpdated } from '@/lib/validate';
import { catalog, semester } from './fixtures';

const [run] = semester.courses;

function at(time: string) {
  vi.useFakeTimers({ now: new Date(time) });
}
afterEach(() => {
  vi.useRealTimers();
});

it('offers enrolment until the last day ends in India, and the run until its exam day ends', () => {
  const enrolling = () => currentRun(semester, run.code)?.enrolling;
  at('2027-01-25T23:59:00+05:30');
  expect(enrolling()).toBe(true);
  at('2027-01-26T00:00:00+05:30');
  expect(enrolling()).toBe(false);
  at('2027-04-24T23:59:00+05:30');
  expect(enrolling()).toBe(false);
  at('2027-04-25T00:00:00+05:30');
  expect(currentRun(semester, run.code)).toBeNull();
});

it('knows no run for a course outside the list, or without one', () => {
  at('2027-01-01T12:00:00+05:30');
  expect(currentRun(semester, '999999999')).toBeNull();
  expect(currentRun(null, run.code)).toBeNull();
});

it('groups a course that is not on this site with its department, after those with questions', () => {
  const [section, ...others] = runsBySubject(semester, catalog.courses);
  expect(others).toEqual([]);
  expect(section?.title).toBe('Computer Science');
  expect(section?.rows.map(row => [row.name, row.course?.questionCount])).toEqual([
    ['Programming and Data Structures', 4],
    ['A New Course', undefined],
    ['Introduction to Algorithms', 0],
  ]);
});

it('takes the days most courses share', () => {
  const late = { ...run, starts: '2027-02-15' };
  expect(usualDays([late, run, run]).starts).toBe('2027-01-18');
});

it('lists the courses of one length, and every course by exam day', () => {
  const [first, second, third] = semester.courses;
  const mixed = {
    ...semester,
    courses: [first, { ...second, weeks: 8, exam: '2027-03-21' }, { ...third, weeks: 4 }],
  };
  const names = (sections: { rows: { name: string }[] }[]) =>
    sections.map(({ rows }) => rows.map(row => row.name));
  expect(courseLengths(mixed)).toEqual([4, 8, 12]);
  expect(names(runsBySubject(mixed, catalog.courses, 8))).toEqual([['Introduction to Algorithms']]);
  // A course that is not on this site keeps its subject, though its department is not in the list.
  expect(runsBySubject(mixed, catalog.courses, 4)[0]?.title).toBe('Computer Science');
  const days = runsByExam(mixed, catalog.courses);
  expect(days.map(({ id, name, title }) => [id, name, title])).toEqual([
    ['2027-03-21', '21 March', 'Sunday, 21 March'],
    ['2027-04-24', '24 April', 'Saturday, 24 April'],
  ]);
  expect(names(days)).toEqual([
    ['Introduction to Algorithms'],
    ['Programming and Data Structures', 'A New Course'],
  ]);
  expect(examDays(mixed.courses)).toEqual(['2027-03-21', '2027-04-24']);
});

it('reads a course length from its address only', () => {
  expect(lengthPath(8)).toBe('/semester/8-week-courses');
  expect(lengthFrom('8-week-courses')).toBe(8);
  for (const list of ['', '08-week-courses', '0-week-courses', 'exam-dates', '8-week-courses-x'])
    expect(lengthFrom(list)).toBeUndefined();
});

it('separates teachers and institutes that NPTEL writes together', () => {
  const credit = (teacher: string, institute = '') => runCredit({ ...run, teacher, institute });
  expect(credit('Prof. A Rao Prof. B Kumar', 'IIT Kanpur\n IIT Ropar')).toEqual({
    professor: 'Prof. A Rao, Prof. B Kumar',
    institute: 'IIT Kanpur, IIT Ropar',
  });
  for (const teacher of ['Prof. A Rao, Prof. B Kumar', 'Prof. A Rao / Prof. B Kumar'])
    expect(credit(teacher).professor).toBe('Prof. A Rao, Prof. B Kumar');
  expect(credit('Prof. V. Gadre and Prof. B Anand Prof. C Das').professor).toBe(
    'Prof. V. Gadre, Prof. B Anand, Prof. C Das'
  );
});

it('drops broken rows of the list, and a list that is broken as a whole', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const broken: Record<keyof Run, unknown>[] = [
    { ...run, exam: '2027-02-30' },
    { ...run, url: 'javascript:alert(1)' },
    { ...run, code: '12' },
  ];
  expect(parseSemester({ ...semester, courses: [...broken, run] })?.courses).toEqual([run]);
  expect(warn).toHaveBeenCalledWith('Dropped semester rows', { dropped: 3 });
  expect(parseSemester({ ...semester, courses: broken })).toBeNull();
  expect(parseSemester({ ...semester, checked: 'today' })).toBeNull();
  expect(parseSemester([])).toBeNull();
  const note = { text: 'Register early.', path: '/guides/dates' };
  expect(parseSemester({ ...semester, note })?.note).toEqual(note);
  expect(parseSemester({ ...semester, note: { text: 'Register early.' } })?.note).toBeUndefined();
  warn.mockRestore();
});

it('keeps only real days from the update dates', () => {
  const good = { page: '2026-12-31', lectures: '2026-12-30', weeks: { '1': '2026-12-31' } };
  expect(
    parseUpdated({
      a: good,
      b: { ...good, page: 'soon' },
      c: { ...good, weeks: { '1': '2026-13-01', '2': '2026-12-30' } },
      d: null,
    })
  ).toEqual({ a: good, c: { ...good, weeks: { '2': '2026-12-30' } } });
  expect(parseUpdated(null)).toBeNull();
});
