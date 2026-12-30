import type { Metadata, ResolvingMetadata } from 'next';
import { presentQuestion } from '@/lib/question-view';
import { getCourse } from '@/lib/course-store';
import PracticeClient from './practice-client';

import Link from 'next/link';
import { weekNumber } from '@/lib/quiz';
import { notFound } from 'next/navigation';
type Params = { params: Promise<{ course_code: string }> };

export async function generateMetadata(
  { params }: Params,
  parent: ResolvingMetadata
): Promise<Metadata> {
  const { course_code } = await params;
  const course = await getCourse(course_code);

  const totalQuestions = course.questionCount;
  const title = `Practice ${course.name} NPTEL Questions & Quiz`;
  const description = `💡 Access ${totalQuestions}+ practice questions for ${course.name}. Interactive weekly quizzes, instant feedback, and personalized progress tracking. Master your NPTEL course with our comprehensive practice platform.`;

  return {
    title,
    description,
    keywords: [
      course.name,
      `${course.name} practice`,
      `${course.name} quiz`,
      `${course.code} practice questions`,
      `NPTEL ${course.name} quiz`,
      'NPTEL practice questions',
      'NPTEL exam preparation',
      'NPTEL mock test',
      'NPTEL weekly quiz',
      'NPTEL interactive practice',
      'free NPTEL quiz',
    ],
    alternates: {
      canonical: `https://nptelprep.in/courses/${course_code}/practice`,
    },
    openGraph: {
      title: `Practice ${course.name} - Interactive NPTEL Quiz Portal`,
      description: `📚 Master ${course.name} with ${totalQuestions}+ practice questions. Personalized feedback, progress tracking, and comprehensive explanations. Start practicing now!`,
      type: 'article',
      url: `https://nptelprep.in/courses/${course_code}/practice`,
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: `Practice ${course.name} NPTEL Quiz`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `Practice ${course.name} NPTEL Quiz`,
      description: `✨ Interactive practice mode with ${totalQuestions}+ questions. Master your NPTEL course with our comprehensive quiz platform.`,
    },
  };
}

export default async function Practice({
  params,
  searchParams,
}: Params & { searchParams: Promise<{ week?: string | string[] }> }) {
  const course = await getCourse((await params).course_code);
  const { week } = await searchParams;
  if (!course.weeks.length)
    return (
      <main className="grid min-h-screen place-content-center gap-4 bg-gray-900 text-white">
        <p>No practice questions available.</p>
        <Link href={'/courses/' + course.code + '/materials'}>Study Materials</Link>
      </main>
    );
  const selected = week === undefined ? course.weeks[0] : weekNumber(week);
  if (selected === undefined) notFound();
  const questions = course.assignments
    .filter(item => item.week === selected)
    .flatMap(item => item.questions);
  if (!questions.length) notFound();
  return (
    <PracticeClient
      courseCode={course.code}
      weeks={course.weeks}
      selectedWeek={selected}
      questions={questions.map(presentQuestion)}
    />
  );
}
