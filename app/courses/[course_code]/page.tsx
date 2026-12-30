import { getCourse } from '@/lib/course-store';
import { gradable, questionId } from '@/lib/quiz';
import { CoursePage, courseMetadata, type CourseParams } from '@/components/site';
import { Practice } from './practice-grid';
export const generateMetadata = courseMetadata('');
export default async function Course({ params }: CourseParams) {
  const course = await getCourse((await params).course_code);
  const weeks = course.weeks
    .map(week => ({
      week,
      ids: course.assignments
        .filter(a => a.week === week)
        .flatMap(a => a.questions.filter(gradable).map(q => questionId({ ...q, week }))),
    }))
    .filter(w => w.ids.length);
  return (
    <CoursePage course={course} section="">
      <Practice key={course.code} code={course.code} weeks={weeks} />
    </CoursePage>
  );
}
