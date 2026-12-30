import Link from 'next/link';
import { getCatalog } from '@/lib/course-store';
import { subjectCounts, subjects } from '@/lib/subjects';
import { many } from '@/lib/catalog';
import { Page } from '@/components/site';
import { Tile } from '@/components/icon';
import { Search, More } from '@/components/home';
export default async function Home() {
  const counts = subjectCounts((await getCatalog()).courses);
  return (
    <Page home>
      <h1>Practise past NPTEL assignments</h1>
      <Search>
        <h2>Subjects</h2>
        <ul className="subs">
          {counts.map(([id, n]) => (
            <li key={id}>
              <Link prefetch={false} href={'/courses?subject=' + id}>
                <Tile id={id} />
                <span className="t">
                  <b>{subjects[id].name}</b>
                  <small>{many(n, 'course')}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="acts">
          {counts.length > 12 && <More count={counts.length} />}
          <Link prefetch={false} className="btn quiet" href="/courses">
            All courses
          </Link>
        </div>
      </Search>
    </Page>
  );
}
