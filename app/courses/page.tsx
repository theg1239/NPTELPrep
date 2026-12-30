import type { Query } from '@/components/site';
import { Courses } from '@/components/courses';
import { page } from '@/lib/seo';
export const metadata = page(
  '/courses',
  'All NPTEL courses: past assignments, answers and lectures',
  'Every NPTEL course on NPTELPrep, with past assignment questions and answers, lecture videos and transcripts. Sort by popularity or number of questions.'
);
export default async function All({ searchParams }: { searchParams: Query }) {
  return <Courses query={await searchParams} />;
}
