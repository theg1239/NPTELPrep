'use client';
import { useRouter } from 'next/navigation';
import { subjects, subjectPath, type Subject } from '@/lib/subjects';
import { PageMenu, Segments } from './controls';
export function CourseTools({
  options,
  subject,
  sort,
}: {
  options: Subject[];
  subject: Subject | '';
  sort: 'popular' | 'questions';
}) {
  const router = useRouter(),
    here = subject ? subjectPath(subject) : '/courses',
    query = (order: string) => (order === 'questions' ? '?sort=questions' : '');
  return (
    <div className="tools">
      <PageMenu
        label="Subject"
        value={here}
        query={query(sort)}
        options={[
          ['/courses', 'All subjects'],
          ...options.map(id => [subjectPath(id), subjects[id].name] as const),
        ]}
      />
      <Segments
        label="Order"
        options={[
          ['popular', 'Popular'],
          ['questions', 'Most questions'],
        ]}
        value={sort}
        choose={v => router.push(here + query(v))}
      />
    </div>
  );
}
