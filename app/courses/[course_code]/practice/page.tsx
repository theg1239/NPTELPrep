import { Study } from '@/components/study';
import { courseMetadata, type CourseParams, type Query } from '@/components/site';
export const generateMetadata = courseMetadata('Read through');
export default function Page(props: CourseParams & { searchParams: Query }) {
  return <Study {...props} cards={false} />;
}
