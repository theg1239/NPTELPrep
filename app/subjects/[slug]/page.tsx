import { notFound } from 'next/navigation';
import type { Query } from '@/components/site';
import { Courses } from '@/components/courses';
import { page } from '@/lib/seo';
import { subjectFrom, subjectPath, subjects } from '@/lib/subjects';
type Props = { params: Promise<{ slug: string }>; searchParams: Query };
export async function generateMetadata({ params }: Props) {
  const id = subjectFrom((await params).slug);
  if (!id) notFound();
  const { title } = subjects[id];
  return page(
    subjectPath(id),
    'NPTEL ' + title + ' courses: assignment answers and quizzes',
    'Past NPTEL assignment questions with answers for every ' +
      title +
      ' course we have. Pick a course, take a week as a quiz or read the answers.'
  );
}
export default async function Subject({ params, searchParams }: Props) {
  const id = subjectFrom((await params).slug);
  if (!id) notFound();
  return <Courses id={id} query={await searchParams} />;
}
