import type { Metadata } from 'next';
import { getCourse } from '@/lib/course-store';
import VideosClient from './videos-client';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ course_code: string }>;
}): Promise<Metadata> {
  const { course_code } = await params;
  const course = await getCourse(course_code);

  return {
    title: `${course.name} Videos - NPTELPrep`,
    description: `Watch video lectures for ${course.name}. Learn at your own pace with comprehensive video explanations.`,
  };
}

export default async function Page({ params }: { params: Promise<{ course_code: string }> }) {
  const course = await getCourse((await params).course_code);
  return (
    <VideosClient
      courseCode={course.code}
      courseName={course.name}
      videos={course.materials.filter(m => m.type === 'video')}
    />
  );
}
