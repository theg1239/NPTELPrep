import { notFound } from 'next/navigation';
import { Page } from '@/components/site';
import { Data } from '@/components/data';
import { Go } from '@/components/go';
import { Listings } from '@/components/listings';
import { getCatalog } from '@/lib/course-store';
import { many, sortCourses } from '@/lib/catalog';
import { bySubject, institutes } from '@/lib/directory';
import { graph, institutePage, trail } from '@/lib/seo';
import { subjectOf } from '@/lib/subjects';

type Props = { params: Promise<{ slug: string }> };

async function read({ params }: Props) {
  const group = institutes((await getCatalog()).courses).get((await params).slug);
  if (!group) notFound();
  return group;
}

export async function generateMetadata(props: Props) {
  return institutePage(await read(props));
}

export default async function Institute(props: Props) {
  const { name, path, courses: listed } = await read(props);
  const courses = sortCourses(listed, 'popular');
  // A short list reads better whole than split into subjects.
  const sections = courses.length > 20 ? bySubject(courses, c => subjectOf(c.code)) : undefined;
  return (
    <Page>
      <Data json={graph(trail(['Institutes', '/institutes'], [name, path]))} />
      <div className="title">
        <div>
          <h1>{name}</h1>
          <p>
            {many(courses.length, 'NPTEL course')} · <Go href="/institutes">All institutes</Go>
          </p>
        </div>
      </div>
      {sections ? (
        <>
          <nav aria-label="Subjects">
            <ul className="rows list">
              {sections.map(({ id, title, rows }) => (
                <li key={id}>
                  <a href={'#' + id}>
                    <b className="t">{title}</b>
                    <small>{many(rows.length, 'course')}</small>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          {sections.map(({ id, title, rows }) => (
            <section key={id}>
              <h2 id={id}>
                {title} ({rows.length})
              </h2>
              <Listings courses={rows} plain />
            </section>
          ))}
        </>
      ) : (
        <Listings courses={courses} />
      )}
    </Page>
  );
}
