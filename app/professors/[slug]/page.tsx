import { notFound } from 'next/navigation';
import { Page } from '@/components/site';
import { Data } from '@/components/data';
import { Go } from '@/components/go';
import { Listings } from '@/components/listings';
import { getCatalog } from '@/lib/course-store';
import { many, sortCourses } from '@/lib/catalog';
import { institutes, professors } from '@/lib/directory';
import { graph, professorPage, trail } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };

async function read({ params }: Props) {
  const groups = institutes((await getCatalog()).courses);
  const group = professors(groups).get((await params).slug);
  if (!group) notFound();
  return group;
}

export async function generateMetadata(props: Props) {
  return professorPage(await read(props));
}

export default async function Professor(props: Props) {
  const { name, path, institute, courses } = await read(props);
  return (
    <Page>
      <Data
        json={graph(
          trail(['Institutes', '/institutes'], [institute.name, institute.path], [name, path])
        )}
      />
      <div className="title">
        <div>
          <h1>{name}</h1>
          <p>
            <Go href={institute.path}>{institute.name}</Go> · {many(courses.length, 'NPTEL course')}
          </p>
        </div>
      </div>
      <Listings courses={sortCourses(courses, 'popular')} />
    </Page>
  );
}
