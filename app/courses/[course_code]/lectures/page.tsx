import { MoreCourses } from '@/components/more-courses';
import { Data } from '@/components/data';
import { ExamLinks } from '@/components/run-line';
import { CoursePage, type CourseParams, type Query } from '@/components/site';
import { clean } from '@/lib/catalog';
import { courseNode, courseTrail, graph, lecturesPage } from '@/lib/seo';
import { getCatalog, getCourse, getNamesakes, getSemester } from '@/lib/course-store';
import { currentRun } from '@/lib/semester';
import { Lectures } from './lectures';
export async function generateMetadata({ params }: CourseParams) {
  const course = await getCourse((await params).course_code);
  const [semester, { apart }, { courses }] = await Promise.all([
    getSemester(),
    getNamesakes(course),
    getCatalog(),
  ]);
  return lecturesPage(
    course,
    currentRun(semester, course.code),
    apart,
    courses.find(c => c.code === course.code)?.unsearched
  );
}
export default async function Page({
  params,
  searchParams,
}: CourseParams & { searchParams: Query }) {
  const course = await getCourse((await params).course_code);
  const run = currentRun(await getSemester(), course.code);
  const target = (await searchParams)['material'];
  const bookOnly = course.materials.length > 0 && course.materials.every(m => m.type === 'book');
  return (
    <CoursePage course={course} section="lectures">
      <Data
        json={graph(
          ...(!course.weeks.length ? [courseNode(course, run)] : []),
          courseTrail(course, [
            bookOnly ? 'Course book' : 'Lectures',
            '/courses/' + course.code + '/lectures',
          ])
        )}
      />
      {!course.weeks.length && course.materials.length > 0 && (
        <div className="prog">
          <p>
            {bookOnly
              ? 'No questions yet, only the course book.'
              : 'No questions yet, only lectures.'}
          </p>
        </div>
      )}
      <Lectures
        code={course.code}
        name={clean(course.name)}
        weeks={course.weeks}
        materials={course.materials}
        target={typeof target === 'string' ? target : ''}
      />
      {(!course.weeks.length || !course.materials.length) && (
        <>
          <ExamLinks code={course.code} />
          <MoreCourses course={course} />
        </>
      )}
    </CoursePage>
  );
}
