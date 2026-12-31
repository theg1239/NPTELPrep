import { redirect } from 'next/navigation';
import { Data } from '@/components/data';
import { Runs } from '@/components/runs';
import { Page } from '@/components/site';
import { coursePath, many } from '@/lib/catalog';
import { getCatalog, getSemester } from '@/lib/course-store';
import { fullDay, shortDay, today } from '@/lib/days';
import { runsBySubject, usualDays } from '@/lib/semester';
import { courseList, graph, semesterPage, semesterPath, trail } from '@/lib/seo';

/** One address for every semester. The list it shows changes when NPTEL publishes the next one. */
async function read() {
  const [semester, { courses }] = await Promise.all([getSemester(), getCatalog()]);
  if (!semester) redirect('/courses');
  const sections = runsBySubject(semester, courses);
  const past = sections.flatMap(({ rows }) =>
    rows.flatMap(({ course }) => (course?.questionCount ? course : []))
  );
  return { semester, sections, past };
}

export async function generateMetadata() {
  const { semester, past } = await read();
  return semesterPage(semester, past.length);
}

export default async function SemesterCourses() {
  const { semester, sections, past } = await read();
  const { name, checked, source, note, courses } = semester,
    usual = usualDays(semester),
    day = today();
  const odd = new Set(
    courses.filter(
      c =>
        c.starts !== usual.starts ||
        c.enrolBy !== usual.enrolBy ||
        c.registerBy !== usual.registerBy
    )
  );
  return (
    <Page>
      <Data
        json={graph(
          trail(['All courses', '/courses'], [name + ' courses', semesterPath]),
          ...courseList(past)
        )}
      />
      <h1 className="solo">{`NPTEL courses in ${name}`}</h1>
      <dl className="dates">
        <div>
          <dt>Courses start</dt>
          <dd>{fullDay(usual.starts)}</dd>
        </div>
        <div>
          <dt>Enrol by</dt>
          <dd>{fullDay(usual.enrolBy)}</dd>
        </div>
        <div>
          <dt>Register for the exam by</dt>
          <dd>{fullDay(usual.registerBy)}</dd>
        </div>
      </dl>
      <p className="source">
        {many(courses.length, 'course')}, {past.length.toLocaleString('en-IN')} with past questions
        here. {odd.size > 0 && odd.size + ' have other dates, shown with the course. '}
        From <a href={source}>NPTEL’s tentative list</a>, checked on {fullDay(checked)}.
        {note && (
          <>
            {' ' + note.text + ' '}
            <a href={note.path}>All dates</a>
          </>
        )}
      </p>
      <nav className="byweek" aria-label="Subjects">
        {sections.map(({ id, name }) => (
          <a key={id} href={'#' + id}>
            {name}
          </a>
        ))}
      </nav>
      {sections.map(({ id, title, rows }) => (
        <section key={id}>
          <h2 id={id}>
            {title} ({rows.length})
          </h2>
          <Runs
            rows={rows.map(({ run, name, who, course }) => ({
              name,
              who,
              weeks: run.weeks,
              exam: shortDay(run.exam),
              ...(course?.questionCount && { past: course.questionCount }),
              ...(odd.has(run) && {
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
            }))}
          />
        </section>
      ))}
    </Page>
  );
}
