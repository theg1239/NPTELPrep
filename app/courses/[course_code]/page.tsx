import { getCourse } from '@/lib/course-store';
import { weekIndex } from '@/lib/actions/review';
import { CoursePage, courseMetadata, type CourseParams } from '@/components/site';
import { Practice } from './practice-grid';
export const generateMetadata = courseMetadata('');
export default async function Course({ params }: CourseParams) {
  const course = await getCourse((await params).course_code);
  const weeks = await weekIndex(course.code);
  return (
    <CoursePage course={course} section="">
      <Practice key={course.code} code={course.code} weeks={weeks} />
    </CoursePage>
  );
}
