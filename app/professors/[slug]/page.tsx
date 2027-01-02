import { notFound } from 'next/navigation';
import { Page } from '@/components/site';
import { Data } from '@/components/data';
import { Go } from '@/components/go';
import { Taught } from '@/components/taught';
import { getCatalog, getSemester } from '@/lib/course-store';
import { many, sortCourses } from '@/lib/catalog';
import { institutes, professors } from '@/lib/directory';
import { graph, professorPage, trail } from '@/lib/seo';

type Props = { params: Promise<{ slug: string }> };

async function read({ params }: Props) {
  const [{ courses }, semester] = await Promise.all([getCatalog(), getSemester()]);
  const group = professors(institutes(courses)).get((await params).slug);
  if (!group) notFound();
  return { group, semester };
}

export async function generateMetadata(props: Props) {
  const { group, semester } = await read(props);
  return professorPage(group, semester);
}

export default async function Professor(props: Props) {
  const { group, semester } = await read(props),
    { name, path, institute, courses } = group;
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
      <Taught courses={sortCourses(courses, 'popular')} semester={semester} teacher />
    </Page>
  );
}
