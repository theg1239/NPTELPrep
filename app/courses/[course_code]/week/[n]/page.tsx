import { clean } from '@/lib/catalog';
import { getWeek } from '@/lib/course-store';
import { presentQuestion } from '@/lib/question-view';
import { weekQuizPage } from '@/lib/seo';
import { Quiz } from '@/components/quiz';
type Props = { params: Promise<{ course_code: string; n: string }> };
export async function generateMetadata({ params }: Props) {
  const { course_code, n } = await params;
  const { course, week, questions } = await getWeek(course_code, n);
  return weekQuizPage(course, week, questions.length);
}
export default async function Week({ params }: Props) {
  const { course_code, n } = await params;
  const { course, week, questions } = await getWeek(course_code, n);
  return (
    <Quiz
      key={course.code + '-' + n}
      name={clean(course.name)}
      code={course.code}
      weeks={course.weeks}
      mode="week"
      questions={questions.map((q, i) => ({ ...presentQuestion(q, i === 0), week }))}
    />
  );
}
