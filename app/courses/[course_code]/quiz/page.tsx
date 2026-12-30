import { clean } from '@/lib/catalog';
import { getCourse } from '@/lib/course-store';
import { selectQuiz } from '@/lib/quiz';
import { presentQuestion } from '@/lib/question-view';
import { Quiz } from '@/components/quiz';
import { courseMetadata, type CourseParams, type Query } from '@/components/site';
export const generateMetadata = courseMetadata('Quiz');
export default async function Custom({
  params,
  searchParams,
}: CourseParams & { searchParams: Query }) {
  const course = await getCourse((await params).course_code),
    query = await searchParams;
  const { mode, questions } = selectQuiz(course.assignments, query);
  return (
    <Quiz
      key={course.code + JSON.stringify(query)}
      name={clean(course.name)}
      code={course.code}
      weeks={course.weeks}
      mode={mode}
      short={!query['ids'] && !query['review'] && questions.length < Number(query['count'])}
      attemptKey={
        typeof query['attempt'] === 'string' ? course.code + ':' + query['attempt'] : undefined
      }
      questions={questions.map(q => ({ ...presentQuestion(q), week: q.week }))}
    />
  );
}
