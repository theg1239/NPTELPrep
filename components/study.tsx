import { notFound } from 'next/navigation';
import { getCourse } from '@/lib/course-store';
import { practiceWeek } from '@/lib/quiz';
import { clean } from '@/lib/catalog';
import { presentQuestion } from '@/lib/question-view';
import type { CourseParams, Query } from './site';
import { Reader } from './reader';
import { Back } from './question';
export async function Study({
  params,
  searchParams,
  cards,
}: CourseParams & { searchParams: Query; cards: boolean }) {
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
      key={course.code + '-' + section.week + '-' + cards}
      code={course.code}
      name={name}
      weeks={course.weeks}
      week={section.week}
      cards={cards}
      questions={section.questions.map(presentQuestion)}
    />
  );
}
