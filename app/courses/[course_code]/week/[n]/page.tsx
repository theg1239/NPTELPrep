import { notFound } from 'next/navigation';
import { clean } from '@/lib/catalog';
import { practiceWeek } from '@/lib/quiz';
import { getCourse } from '@/lib/course-store';
import { presentQuestion } from '@/lib/question-view';
import { Quiz } from '@/components/quiz';
type Props = { params: Promise<{ course_code: string; n: string }> };
export async function generateMetadata({ params }: Props) {
  const { course_code, n } = await params;
  const course = await getCourse(course_code);
  // The answers page has the same questions in full, so search engines are pointed to that one.
  return {
    title: clean(course.name) + ' Week ' + n + ' quiz',
    alternates: { canonical: '/courses/' + course_code + '/week/' + n + '/answers' },
  };
}
export default async function Week({ params }: Props) {
  const { course_code, n } = await params,
    course = await getCourse(course_code);
  const part = practiceWeek(course, n);
  if (!part) notFound();
  return (
    <Quiz
      key={course.code + '-' + n}
      name={clean(course.name)}
      code={course.code}
      weeks={course.weeks}
      mode="week"
      questions={part.questions.map(q => {
        const view = presentQuestion(q);
        return {
          ...(view.kind === 'choice' ? { ...view, solution: null } : view),
          week: part.week,
        };
      })}
    />
  );
}
