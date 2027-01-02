import { Go } from './go';
import { Page } from './site';
import { Data } from './data';
import { Listings } from './listings';
import { Tile } from './icon';
import { CourseTools } from './course-tools';
import { ShowMore } from './show-more';
import { getCatalog, getSemester } from '@/lib/course-store';
import { semesterPath } from '@/lib/semester';
import { courseList, graph, trail } from '@/lib/seo';
import { many, sortCourses } from '@/lib/catalog';
import { subjects, subjectCounts, subjectOf, subjectPath, type Subject } from '@/lib/subjects';

/** Every course, or all the courses of one subject. */
export async function Courses({
  id,
  query,
}: {
  id?: Subject;
  query: Record<string, string | string[] | undefined>;
}) {
  const [{ courses }, semester] = await Promise.all([getCatalog(), id ? null : getSemester()]),
    sort = query['sort'] === 'questions' ? 'questions' : 'popular',
    n = query['show'],
    limit = typeof n === 'string' && /^\d{1,5}$/.test(n) ? Math.max(40, Number(n)) : 40;
  const matched = id ? courses.filter(c => subjectOf(c.code) === id) : courses;
  const rows = sortCourses(matched, sort),
    visible = id ? rows : rows.slice(0, limit);
  const options = subjectCounts(courses).map(([key]) => key);
  if (id && !options.includes(id)) options.push(id);
  return (
    <Page>
      <Data
        json={
          id
            ? graph(trail([subjects[id].title, subjectPath(id)]), ...courseList(visible))
            : graph(trail(['All courses', '/courses']), ...courseList(visible))
        }
      />
      <div className="title">
        <Tile id={id} />
        <div>
          <h1>{id ? subjects[id].title : 'All courses'}</h1>
          <p>
            {many(rows.length, 'course')}
            {semester && (
              <>
                {' '}
                · <Go href={semesterPath}>{semester.name} courses</Go>
              </>
            )}
          </p>
        </div>
      </div>
      <CourseTools
        options={options}
        subject={id ?? ''}
        sort={sort}
        sortable={rows.some(c => c.questionCount > 0)}
      />
      {visible.length ? (
        <Listings key={(id ?? 'all') + ':' + sort} courses={visible} plain={!!id} />
      ) : (
        <p className="none">No courses yet.</p>
      )}
      {!id && (
        <ShowMore
          shown={visible.length}
          href={
            rows.length > limit
              ? '/courses?' + new URLSearchParams({ sort, show: String(limit + 60) })
              : undefined
          }
        />
      )}
      {!id && (
        <nav aria-label="Browse more">
          <h2>Courses by subject</h2>
          <p className="byweek">
            {options.map(key => (
              <Go key={key} href={subjectPath(key)}>
                {subjects[key].name}
              </Go>
            ))}
          </p>
          <p className="byweek">
            <Go href="/institutes">Courses by institute</Go>
            <Go href="/guides">Student guides</Go>
            <Go href="/score-calculator">Score calculator</Go>
          </p>
        </nav>
      )}
    </Page>
  );
}
