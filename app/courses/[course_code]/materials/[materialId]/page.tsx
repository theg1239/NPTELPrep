import { notFound } from 'next/navigation';
import { getCourse } from '@/lib/course-store';
import MaterialViewClient from './material-view-client';

type Props = { params: Promise<{ course_code: string; materialId: string }> };

async function readMaterial({ params }: Props) {
  const { course_code, materialId } = await params;
  const course = await getCourse(course_code);
  const material = course.materials.find(m => m.id === materialId);
  if (!material) notFound();
  return { course, material };
}

export async function generateMetadata(props: Props) {
  const { course, material } = await readMaterial(props);
  return {
    title: material.title + ' - ' + course.name,
    description: course.name + ' NPTEL ' + material.type,
  };
}

export default async function Page(props: Props) {
  const { course, material } = await readMaterial(props);
  return <MaterialViewClient courseCode={course.code} material={material} />;
}
