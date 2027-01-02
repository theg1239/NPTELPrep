import { notFound, redirect } from 'next/navigation';
import { coursePath, many } from '@/lib/catalog';
import type { Run, Semester as CourseList } from '@/lib/course-data';
import { getCatalog, getSemester } from '@/lib/course-store';
import { daySpan, fullDay, shortDay, today } from '@/lib/days';
import {
  courseLengths,
  examDatesPath,
  examDays,
  lengthFrom,
  lengthPath,
  runsByExam,
  runsBySubject,
  semesterPath,
  usualDays,
} from '@/lib/semester';
import { courseList, examDatesPage, graph, lengthPage, semesterPage, trail } from '@/lib/seo';
import { Data } from './data';
import { Go } from './go';
import { Semester } from './runs';
import { Page } from './site';

/** Every course of the semester, those of one length, or all of them by exam day. */
async function read(list?: string) {
  const [semester, { courses: listed }] = await Promise.all([getSemester(), getCatalog()]);
  if (!semester) redirect('/courses');
  const path = list ? semesterPath + '/' + list : semesterPath,
    weeks = list ? lengthFrom(list) : undefined,
    exams = path === examDatesPath;
  if (list && !weeks && !exams) notFound();
  const courses = weeks ? semester.courses.filter(c => c.weeks === weeks) : semester.courses;
  // A later semester can be without courses of this length.
  if (!courses.length) redirect(semesterPath);
  const usual = usualDays(courses),
    hasUsualDays = (run: Run) =>
      run.starts === usual.starts &&
      run.enrolBy === usual.enrolBy &&
      run.registerBy === usual.registerBy;
  const sections = exams ? runsByExam(semester, listed) : runsBySubject(semester, listed, weeks);
  return {
    semester,
    path,
    weeks,
    exams,
    courses,
    usual,
    regular: new Set(courses.filter(hasUsualDays)),
    sections,
    past: sections.flatMap(({ rows }) =>
      rows.flatMap(({ course }) => (course?.questionCount ? course : []))
    ),
  };
}

export async function semesterMetadata(list?: string) {
  const { semester, weeks, exams, courses, regular, past } = await read(list);
  if (exams) return examDatesPage(semester);
  return weeks
    ? lengthPage(semester.name, weeks, courses, [...regular])
    : semesterPage(semester, past.length);
}

function otherLists(semester: CourseList, path: string) {
  return [
    { to: semesterPath, label: 'All courses' },
    ...courseLengths(semester).map(n => ({ to: lengthPath(n), label: n + '-week courses' })),
    { to: examDatesPath, label: 'Exam dates' },
  ].filter(({ to }) => to !== path);
}

export async function SemesterPage({ list }: { list?: string }) {
  const { semester, path, weeks, exams, courses, usual, regular, sections, past } =
      await read(list),
    { name, checked, source, note } = semester,
    day = today(),
    odd = courses.length - regular.size;
  const title = exams
    ? `NPTEL exam dates for ${name} courses`
    : `NPTEL ${weeks ? weeks + '-week ' : ''}courses in ${name}`;
  const dates = [
    ...(exams
      ? []
      : [
          ['Courses start', fullDay(usual.starts)],
          ['Enrol by', fullDay(usual.enrolBy)],
        ]),
    ['Register for exam by', fullDay(usual.registerBy)],
    ...(exams || weeks ? [['Exams', daySpan(...examDays(exams ? courses : [...regular]))]] : []),
  ];
  return (
    <Page>
      <Data
        json={graph(
          trail(
            ['All courses', '/courses'],
            [name + ' courses', semesterPath],
            ...(path === semesterPath ? [] : [[title, path] satisfies [string, string]])
          ),
          ...courseList(past)
        )}
      />
      <h1 className="solo">{title}</h1>
      <dl className="dates">
        {dates.map(([label, days]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{days}</dd>
          </div>
        ))}
      </dl>
      <p className="source">
        {many(courses.length, 'course')}, {past.length.toLocaleString('en-IN')} with past questions
        here. {odd > 0 && odd + ' have other dates, shown with the course. '}
        From <a href={source}>NPTEL’s tentative list</a>, checked on {fullDay(checked)}.
        {note && (
          <>
            {' ' + note.text + ' '}
            <a href={note.path}>All dates</a>
          </>
        )}
      </p>
      <nav className="byweek lists" aria-label="Course lists">
        {otherLists(semester, path).map(({ to, label }) => (
          <Go key={to} href={to}>
            {label}
          </Go>
        ))}
      </nav>
      <Semester
        sections={sections.map(({ id, name, title, rows }) => ({
          id,
          name,
          title,
          rows: rows.map(({ run, name, who, course }) => ({
            name,
            who,
            facts: [
              run.id,
              !weeks && many(run.weeks, 'week'),
              !exams && 'Exam ' + shortDay(run.exam),
            ]
              .filter(Boolean)
              .join(' · '),
            ...(course?.questionCount && { past: course.questionCount }),
            ...(!regular.has(run) && {
              dates:
                'Starts ' +
                shortDay(run.starts) +
                ', enrol by ' +
                shortDay(run.enrolBy) +
                ', register for the exam by ' +
                shortDay(run.registerBy),
            }),
            ...(course && { href: coursePath(course) }),
            url: run.url,
            ...(day > run.enrolBy && { closed: true }),
          })),
        }))}
      />
    </Page>
  );
}
