import { Go } from './go';
import { Page } from './site';
import { Data } from './data';
import { Listings } from './listings';
import { Tile } from './icon';
import { CourseTools } from './course-tools';
import { getCatalog } from '@/lib/course-store';
import { courseList, graph, trail } from '@/lib/seo';
import { filterCourses, many } from '@/lib/catalog';
import { subjects, subjectCounts, subjectOf, subjectPath, type Subject } from '@/lib/subjects';

/** Every course, or all the courses of one subject. */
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
  const matched = id ? courses.filter(c => subjectOf(c.code) === id) : courses;
  const sorted = filterCourses(matched, '', sort);
  // Most people come for the questions, so courses with lectures only go last.
  const rows = id
      ? sorted.sort((a, b) => Number(!a.questionCount) - Number(!b.questionCount))
      : sorted,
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
          <p>{many(rows.length, 'course')}</p>
        </div>
      </div>
      <CourseTools
        options={options}
        subject={id ?? ''}
        sort={sort}
        sortable={rows.some(c => c.questionCount > 0)}
      />
      {visible.length ? (
        <Listings courses={visible} plain={!!id} />
      ) : (
        <p className="none">No courses yet.</p>
      )}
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
