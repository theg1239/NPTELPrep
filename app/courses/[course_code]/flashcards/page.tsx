import { notFound } from 'next/navigation';
import { Back } from '@/components/question';
import { Reader } from '@/components/reader';
import { courseMetadata, type CourseParams, type Query } from '@/components/site';
import { clean } from '@/lib/catalog';
import { getCourse } from '@/lib/course-store';
import { presentQuestion } from '@/lib/question-view';
import { practiceWeek, spoken } from '@/lib/quiz';
export const generateMetadata = courseMetadata('flashcards');
export default async function Flashcards({
  params,
  searchParams,
}: CourseParams & { searchParams: Query }) {
  const course = await getCourse((await params).course_code);
  const name = clean(course.name);
  if (!course.weeks.length)
    return (
      <main className="quiz">
        <Back code={course.code} name={name} />
        <p className="none">No questions yet.</p>
      </main>
    );
  const section = practiceWeek(course, (await searchParams)['week']);
  if (!section) notFound();
  return (
    <Reader
      key={course.code + '-' + section.week}
      code={course.code}
      name={name}
      weeks={course.weeks}
      week={section.week}
      speech={section.questions.map(spoken)}
      cards={section.questions.map(presentQuestion)}
    />
  );
}
