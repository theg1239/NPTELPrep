import { notFound } from 'next/navigation';
import type { Query } from '@/components/site';
import { Courses } from '@/components/courses';
import { getCatalog } from '@/lib/course-store';
import { subjectPage } from '@/lib/seo';
import { subjectFrom } from '@/lib/subjects';
type Props = { params: Promise<{ slug: string }>; searchParams: Query };
export async function generateMetadata({ params }: Props) {
  const id = subjectFrom((await params).slug);
  if (!id) notFound();
  return subjectPage(id, (await getCatalog()).courses);
}
export default async function Subject({ params, searchParams }: Props) {
  const id = subjectFrom((await params).slug);
  if (!id) notFound();
  return <Courses id={id} query={await searchParams} />;
}
