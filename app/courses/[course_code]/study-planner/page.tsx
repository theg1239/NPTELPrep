import { CoursePage, courseMetadata, type CourseParams } from '@/components/site';
import { getCourse } from '@/lib/course-store';
import { Planner } from '@/components/tasks';
import { taskSources } from '@/lib/materials';
export const generateMetadata = courseMetadata('study-planner');
export default async function Plan({ params }: CourseParams) {
  const course = await getCourse((await params).course_code);
  return (
    <CoursePage course={course} section="study-planner">
      <Planner code={course.code} items={taskSources(course.weeks, course.materials)} />
    </CoursePage>
  );
}
