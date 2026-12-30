import type { Metadata } from 'next';
import { getCourse } from '@/lib/course-store';
import StudyPlannerClient from './study-planner-client';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ course_code: string }>;
}): Promise<Metadata> {
  const { course_code } = await params;
  const course = await getCourse(course_code);

  return {
    title: `${course.name} Study Planner - NPTELPrep`,
    description: `Create a personalized study plan for ${course.name}. Organize your learning and track your progress.`,
  };
}

export default async function Page({ params }: { params: Promise<{ course_code: string }> }) {
  const course = await getCourse((await params).course_code);
  return (
    <StudyPlannerClient
      courseCode={course.code}
      courseName={course.name}
      materials={course.materials.map(({ id, title, type }) => ({ id, title, type }))}
    />
  );
}
