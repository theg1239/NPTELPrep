import QuizPortal from '@/components/quiz-portal';
import { getCourse } from '@/lib/course-store';
import { Metadata, ResolvingMetadata } from 'next';

import { gradable } from '@/lib/quiz';
export async function generateMetadata(
  {
    params,
  }: {
    params: Promise<{ course_code: string }>;
  },
  parent: ResolvingMetadata
): Promise<Metadata> {
  const { course_code } = await params;
  const course = await getCourse(course_code);

  const totalQuestions = course.questionCount;
  const title = `${course.name} NPTEL Course - Free Practice Questions & Materials`;
  const description = `Access ${totalQuestions}+ practice questions for ${course.name}. Get free study materials, video lectures, weekly quizzes, and join discussion forums. Prepare effectively for your NPTEL certification.`;

  const courseKeywords = [
    course.name,
    `${course.name} NPTEL course`,
    `${course.name} practice questions`,
    `${course.code} study materials`,
    `${course.name} video lectures`,
    `${course.name} mock test`,
    `${course.name} weekly quiz`,
    `NPTEL ${course.name} preparation`,
    `${course.code} discussion forum`,
    'NPTEL practice questions',
    'NPTEL exam preparation',
    'free NPTEL resources',
  ].filter(Boolean) as string[];

  return {
    title,
    description,
    keywords: courseKeywords,
    alternates: {
      canonical: `https://nptelprep.in/courses/${course_code}`,
    },
    openGraph: {
      title: `${course.name} - NPTEL Course Practice Portal`,
      description: `Access ${totalQuestions}+ practice questions, video lectures, and study materials for ${course.name}. Prepare for your NPTEL certification with our comprehensive learning platform.`,
      type: 'article',
      url: `https://nptelprep.in/courses/${course_code}`,
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: `Practice ${course.name} NPTEL Course`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `Study ${course.name} on NPTELPrep`,
      description: `Get free practice questions, video lectures, and study materials for ${course.name}. Join our learning community today!`,
    },
  };
}

export default async function CoursePage({ params }: { params: Promise<{ course_code: string }> }) {
  const { course_code } = await params;

  const course = await getCourse(course_code);
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://nptelprep.in',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Courses',
        item: 'https://nptelprep.in/courses',
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: course.name,
        item: `https://nptelprep.in/courses/${course_code}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
        }}
      />
      <QuizPortal
        courseCode={course.code}
        name={course.name}
        questionCount={course.questionCount}
        assignments={course.assignments
          .map(({ week, questions }) => ({ week, count: questions.filter(gradable).length }))
          .filter(a => a.count)}
      />
    </>
  );
}
