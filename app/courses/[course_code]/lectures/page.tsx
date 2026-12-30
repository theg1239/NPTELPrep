import { CoursePage, courseMetadata, type CourseParams, type Query } from '@/components/site';
import { getCourse } from '@/lib/course-store';
import { Lectures } from './lectures';
export const generateMetadata = courseMetadata('Lectures');
export default async function Page({
  params,
  searchParams,
}: CourseParams & { searchParams: Query }) {
  const course = await getCourse((await params).course_code);
  const target = (await searchParams)['material'];
  return (
    <CoursePage course={course} section="lectures">
      <Lectures
        code={course.code}
        weeks={course.weeks}
        materials={course.materials}
        target={typeof target === 'string' ? target : ''}
      />
    </CoursePage>
  );
}
