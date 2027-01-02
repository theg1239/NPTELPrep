import { clean, people, type Listing } from './catalog';
import type { Run, Semester } from './course-data';
import { shortDay, today, weekDay } from './days';
import { bySubject } from './directory';
import { subjectCounts, subjectOf } from './subjects';

export type CurrentRun = Run & { semester: string; enrolling: boolean };

/** This semester's run of a course, until its exam is over. */
export function currentRun(semester: Semester | null, code: string): CurrentRun | null {
  const run = semester?.courses.find(c => c.code === code),
    day = today();
  if (!semester || !run || day > run.exam) return null;
  return { ...run, semester: semester.name, enrolling: day <= run.enrolBy };
}

/** NPTEL writes some teachers side by side, as in "Prof. A Rao Prof. B Kumar", and institutes on lines. */
export function runCredit(run: Run) {
  return {
    professor: run.teacher.replace(/(?:\s*[,/&]|\s+and)?\s+(?=Prof\b)/g, ', '),
    institute: run.institute
      .split('\n')
      .map(line => line.trim().replace(/,$/, ''))
      .filter(Boolean)
      .join(', '),
  };
}

function department(run: Run) {
  return /^noc\d+-([a-z]+)/.exec(run.id)?.[1];
}

/** The semester's courses with their pages here, those with past questions first. */
function runRows(semester: Semester, courses: Listing[]) {
  const listed = new Map(courses.map(c => [c.code, c]));
  const rows = semester.courses.map(run => ({
    run,
    name: clean(run.name),
    who: people(runCredit(run)),
    course: run.code ? listed.get(run.code) : undefined,
  }));
  // A course that is not on this site has no code. It goes with the others of its department.
  const usual = new Map(
    [...Map.groupBy(semester.courses, department)].map(([key, runs]) => [
      key,
      subjectCounts(runs.flatMap(({ code }) => (code ? [{ code }] : [])))[0]?.[0],
    ])
  );
  rows.sort(
    (a, b) =>
      Number(!a.course?.questionCount) - Number(!b.course?.questionCount) ||
      a.name.localeCompare(b.name)
  );
  return rows.map(row => ({
    ...row,
    subject: row.run.code ? subjectOf(row.run.code) : usual.get(department(row.run)),
  }));
}

/** The semester's courses by subject, or only those of one length. */
export function runsBySubject(semester: Semester, courses: Listing[], weeks?: number) {
  return bySubject(
    runRows(semester, courses).filter(({ run }) => weeks === undefined || run.weeks === weeks),
    ({ subject }) => subject
  );
}

/** The semester's courses by the day of their exam. */
export function runsByExam(semester: Semester, courses: Listing[]) {
  return [...Map.groupBy(runRows(semester, courses), ({ run }) => run.exam)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, rows]) => ({ id: day, name: shortDay(day), title: weekDay(day), rows }));
}

export const semesterPath = '/semester';
export const examDatesPath = semesterPath + '/exam-dates';
export function lengthPath(weeks: number) {
  return semesterPath + '/' + weeks + '-week-courses';
}

/** The course length that an address such as /semester/8-week-courses asks for. */
export function lengthFrom(list: string) {
  const weeks = /^([1-9]\d?)-week-courses$/.exec(list)?.[1];
  return weeks ? Number(weeks) : undefined;
}

export function courseLengths({ courses }: Semester) {
  return [...new Set(courses.map(c => c.weeks))].sort((a, b) => a - b);
}

function mostCommon(days: string[]) {
  const [first] = [...Map.groupBy(days, day => day).values()].sort((a, b) => b.length - a.length);
  return first?.[0] ?? '';
}

/** The days that hold for most of these courses. */
export function usualDays(courses: Run[]) {
  return {
    starts: mostCommon(courses.map(c => c.starts)),
    enrolBy: mostCommon(courses.map(c => c.enrolBy)),
    registerBy: mostCommon(courses.map(c => c.registerBy)),
  };
}

export function examDays(courses: Run[]): [first: string, last: string] {
  const days = courses.map(c => c.exam).sort();
  return [days[0] ?? '', days.at(-1) ?? ''];
}
