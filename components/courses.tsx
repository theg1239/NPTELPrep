import { Go } from './go';
import { Page } from './site';
import { Data } from './data';
import { Listings } from './listings';
import { Tile } from './icon';
import { CourseTools } from './course-tools';
import { getCatalog } from '@/lib/course-store';
import { graph, trail } from '@/lib/seo';
import { filterCourses, many } from '@/lib/catalog';
import { subjects, subjectCounts, subjectOf, subjectPath, type Subject } from '@/lib/subjects';

/** Every course, or all the courses of one subject that have questions. */
export async function Courses({
  id,
  query,
}: {
  id?: Subject;
  query: Record<string, string | string[] | undefined>;
}) {
  const { courses } = await getCatalog(),
    sort = query['sort'] === 'questions' ? 'questions' : 'popular',
    n = query['show'],
    limit = typeof n === 'string' && /^\d{1,5}$/.test(n) ? Math.max(40, Number(n)) : 40;
  const rows = filterCourses(
    id ? courses.filter(c => subjectOf(c.code) === id && c.questionCount) : courses,
    '',
    sort
  );
  return (
    <Page>
      {id && <Data json={graph(trail([subjects[id].title, subjectPath(id)]))} />}
      <div className="title">
        <Tile id={id} />
        <div>
          <h1>{id ? subjects[id].title : 'All courses'}</h1>
          <p>{many(rows.length, 'course')}</p>
        </div>
      </div>
      <CourseTools
        options={subjectCounts(courses).map(([key]) => key)}
        subject={id ?? ''}
        sort={sort}
      />
      <Listings courses={id ? rows : rows.slice(0, limit)} plain={!!id} />
      {!id && rows.length > limit && (
        <Go
          scroll={false}
          href={'/courses?' + new URLSearchParams({ sort, show: String(limit + 60) })}
          className="btn quiet"
        >
          Show more
        </Go>
      )}
      {!id && (
        <nav className="byweek" aria-label="Browse more">
          <Go href="/institutes">Courses by institute</Go>
          <Go href="/guides">Student guides</Go>
        </nav>
      )}
    </Page>
  );
}
