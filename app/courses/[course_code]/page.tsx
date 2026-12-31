import { redirect } from 'next/navigation';
import { MoreCourses } from '@/components/more-courses';
import { coursePath } from '@/lib/catalog';
import { getCourse } from '@/lib/course-store';
import { weekIndex } from '@/lib/actions/review';
import { packWeeks } from '@/lib/progress';
import { Data } from '@/components/data';
import { CoursePage, type CourseParams } from '@/components/site';
import { courseNode, coursePage, courseTrail, graph } from '@/lib/seo';
import { Practice } from './practice-grid';
export async function generateMetadata({ params }: CourseParams) {
  return coursePage(await getCourse((await params).course_code));
}
export default async function Course({ params }: CourseParams) {
  const course = await getCourse((await params).course_code);
  if (!course.weeks.length && course.materials.length > 0) redirect(coursePath(course));
  const weeks = await weekIndex(course.code);
  return (
    <CoursePage course={course} section="">
      <Data json={graph(courseNode(course), courseTrail(course))} />
      <Practice
        key={course.code}
        code={course.code}
        weeks={packWeeks(weeks)}
        hasLectures={course.materials.length > 0}
        bookOnly={course.materials.length > 0 && course.materials.every(m => m.type === 'book')}
      />
      <MoreCourses course={course} />
    </CoursePage>
  );
}
