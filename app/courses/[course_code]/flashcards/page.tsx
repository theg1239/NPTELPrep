import { Study } from '@/components/study';
import { courseMetadata, type CourseParams, type Query } from '@/components/site';
export const generateMetadata = courseMetadata('Flashcards');
export default function Page(props: CourseParams & { searchParams: Query }) {
  return <Study {...props} cards />;
}
