import Link from 'next/link';
import { Page, type Query } from '@/components/site';
import { getCatalog } from '@/lib/course-store';
import { subjects, subjectCounts, subjectOf } from '@/lib/subjects';
import { filterCourses, many } from '@/lib/catalog';
import { Listings } from '@/components/listings';
import { Tile } from '@/components/icon';
import { BrowserTools } from './tools';
export const metadata = { title: 'All courses' };
export default async function Courses({ searchParams }: { searchParams: Query }) {
  const params = await searchParams,
    { courses } = await getCatalog();
  const counts = subjectCounts(courses),
    id = counts.find(([key]) => params['subject'] === key)?.[0];
  const sort = params['sort'] === 'questions' ? 'questions' : 'popular';
  const n = params['show'],
    limit = typeof n === 'string' && /^\d{1,5}$/.test(n) ? Math.max(40, Number(n)) : 40;
  const rows = filterCourses(
    id ? courses.filter(c => subjectOf(c.code) === id && c.questionCount) : courses,
    '',
    sort
  );
  const query = new URLSearchParams({ sort, show: String(limit + 60) });
  if (id) query.set('subject', id);
  return (
    <Page>
      <div className="title">
        <Tile id={id} />
        <div>
          <h1>{id ? subjects[id].name : 'All courses'}</h1>
          <p>{many(rows.length, 'course')}</p>
        </div>
      </div>
      <BrowserTools options={counts.map(([key]) => key)} subject={id ?? ''} sort={sort} />
      <Listings courses={rows.slice(0, limit)} plain={!!id} />
      {rows.length > limit && (
        <Link prefetch={false} scroll={false} href={'/courses?' + query} className="btn quiet">
          Show more
        </Link>
      )}
    </Page>
  );
}
