import { semesterMetadata, SemesterPage } from '@/components/semester-page';

/** One address for every semester. The list it shows changes when NPTEL publishes the next one. */
export function generateMetadata() {
  return semesterMetadata();
}

export default function SemesterCourses() {
  return <SemesterPage />;
}
