import { notFound } from 'next/navigation';
import Link from 'next/link';
import { presentQuestion } from '@/lib/question-view';
import { getCourse } from '@/lib/course-store';
import InteractiveQuiz from '@/components/interactive-quiz';
import { quizTypes, selectQuiz } from '@/lib/quiz';

interface Props {
  params: Promise<{ course_code: string; quiz_type: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props) {
  const course = await getCourse((await params).course_code);
  return {
    title: course.name + ' Quiz',
    description: 'Test your knowledge of ' + course.name + ' with our interactive quiz.',
  };
}

export default async function QuizPage({ params, searchParams }: Props) {
  const { course_code, quiz_type } = await params;
  const quizType = quizTypes.find(type => type === quiz_type);
  if (!quizType) notFound();
  const course = await getCourse(course_code);
  const { questions, minutes } = selectQuiz(course.assignments, quizType, await searchParams);
  if (!questions.length)
    return (
      <main className="grid min-h-screen place-content-center gap-6 bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-800 text-gray-100">
        <h1 className="text-2xl">No scorable questions available</h1>
        <Link href={'/courses/' + course.code}>Return to Course</Link>
      </main>
    );
  return (
    <InteractiveQuiz
      questions={questions.map(q => ({ ...presentQuestion(q), week: q.week }))}
      courseCode={course.code}
      quizType={quizType}
      quizTime={minutes}
      totalWeeks={course.weeks.length}
    />
  );
}
