import { redirect } from 'next/navigation';
import { MoreCourses } from '@/components/more-courses';
import { coursePath } from '@/lib/catalog';
import { getCourse, getNamesakes, getSemester } from '@/lib/course-store';
import { weekIndex } from '@/lib/actions/review';
import { packWeeks } from '@/lib/progress';
import { currentRun } from '@/lib/semester';
import { Data } from '@/components/data';
import { ExamLinks } from '@/components/run-line';
import { CoursePage, type CourseParams } from '@/components/site';
import { courseNode, coursePage, courseTrail, graph } from '@/lib/seo';
import { Practice } from './practice-grid';
export async function generateMetadata({ params }: CourseParams) {
  const course = await getCourse((await params).course_code);
  const [semester, { apart }] = await Promise.all([getSemester(), getNamesakes(course)]);
  return coursePage(course, currentRun(semester, course.code), apart);
}
export default async function Course({ params }: CourseParams) {
  const course = await getCourse((await params).course_code);
  if (!course.weeks.length && course.materials.length > 0) redirect(coursePath(course));
  const [weeks, semester] = await Promise.all([weekIndex(course.code), getSemester()]);
  return (
    <CoursePage course={course} section="">
      <Data
        json={graph(courseNode(course, currentRun(semester, course.code)), courseTrail(course))}
      />
      <Practice
        key={course.code}
        code={course.code}
        weeks={packWeeks(weeks)}
        hasLectures={course.materials.length > 0}
        bookOnly={course.materials.length > 0 && course.materials.every(m => m.type === 'book')}
      />
      <ExamLinks code={course.code} />
      <MoreCourses course={course} />
    </CoursePage>
  );
}
