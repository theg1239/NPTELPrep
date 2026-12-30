import type { Metadata } from 'next';
import { getCourse } from '@/lib/course-store';
import DiscussionForumClient from './discussions-client';

import { getPosts } from '@/lib/posts';

interface PageProps {
  params: Promise<{
    course_code: string;
  }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { course_code } = await params;
  const course = await getCourse(course_code);

  const title = `Discussion Forum - ${course.name}`;
  const description = `Join the discussion forum for ${course.name}. Ask questions, share insights, and collaborate with other students.`;

  return {
    title: `${title} | NPTELPrep`,
    description,
    keywords: [
      course.name,
      `${course.name} discussion`,
      `${course.name} forum`,
      `${course.code} community`,
      'NPTEL student discussions',
      'NPTEL course forum',
      'collaborative learning',
      'peer-to-peer learning',
    ],
    openGraph: {
      title,
      description,
      type: 'website',
      url: `https://nptelprep.in/courses/${course_code}/discussions`,
    },
  };
}

export default async function DiscussionsPage({ params }: PageProps) {
  const course = await getCourse((await params).course_code);
  const posts = await getPosts(course.code);
  return (
    <DiscussionForumClient
      courseCode={course.code}
      courseName={course.name}
      weeks={course.weeks}
      initialPosts={posts}
    />
  );
}
