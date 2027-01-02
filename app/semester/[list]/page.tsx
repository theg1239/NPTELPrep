import { semesterMetadata, SemesterPage } from '@/components/semester-page';

type Props = { params: Promise<{ list: string }> };

export async function generateMetadata({ params }: Props) {
  return semesterMetadata((await params).list);
}

export default async function SemesterCourses({ params }: Props) {
  return <SemesterPage list={(await params).list} />;
}
