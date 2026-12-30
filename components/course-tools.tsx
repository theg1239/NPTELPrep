'use client';
import { useRouter } from 'next/navigation';
import { subjects, subjectPath, type Subject } from '@/lib/subjects';
import { PageMenu, Segments } from './controls';
export function CourseTools({
  options,
  subject,
  sort,
  sortable = true,
}: {
  options: Subject[];
  subject: Subject | '';
  sort: 'popular' | 'questions';
  sortable?: boolean;
}) {
  const router = useRouter(),
    here = subject ? subjectPath(subject) : '/courses',
    query = (order: string) => (order === 'questions' ? '?sort=questions' : '');
  return (
    <div className="tools">
      <PageMenu
        label="Subject"
        value={here}
        query={query(sortable ? sort : 'popular')}
        options={[
          ['/courses', 'All subjects'],
          ...options.map(id => [subjectPath(id), subjects[id].name] as const),
        ]}
      />
      {sortable && (
        <Segments
          label="Order"
          options={[
            ['popular', 'Popular'],
            ['questions', 'Most questions'],
          ]}
          value={sort}
          choose={v => router.push(here + query(v))}
        />
      )}
    </div>
  );
}
