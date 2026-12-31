import { clean, coursePath } from '@/lib/catalog';
import { getCourse } from '@/lib/course-store';
import { selectQuiz } from '@/lib/quiz';
import { presentQuestion } from '@/lib/question-view';
import { Quiz } from '@/components/quiz';
import { courseMetadata, type CourseParams, type Query } from '@/components/site';
export const generateMetadata = courseMetadata('quiz');
export default async function Custom({
  params,
  searchParams,
}: CourseParams & { searchParams: Query }) {
  const course = await getCourse((await params).course_code),
    query = await searchParams;
  const { mode, questions } = selectQuiz(course.assignments, query);
  const bookOnly = course.materials.length > 0 && course.materials.every(m => m.type === 'book');
  return (
    <Quiz
      key={course.code + JSON.stringify(query)}
      name={clean(course.name)}
      code={course.code}
      weeks={course.weeks}
      mode={mode}
      short={!query['ids'] && !query['review'] && questions.length < Number(query['count'])}
      backHref={coursePath(course)}
      fallbackLabel={
        course.weeks.length
          ? 'Open practice'
          : course.materials.length
            ? bookOnly
              ? 'Open course book'
              : 'Open lectures'
            : undefined
      }
      attemptKey={
        typeof query['attempt'] === 'string' ? course.code + ':' + query['attempt'] : undefined
      }
      questions={questions.map((q, i) => ({ ...presentQuestion(q, i === 0), week: q.week }))}
    />
  );
}
