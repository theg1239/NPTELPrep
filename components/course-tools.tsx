'use client';
import { useRouter } from 'next/navigation';
import { subjects, subjectPath, type Subject } from '@/lib/subjects';
import { Segments } from './controls';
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
    here = subject ? subjectPath(subject) : '/courses';
  function choose(path: string, order: string) {
    router.push(path + (order === 'questions' ? '?sort=questions' : ''));
  }
  return (
    <div className="tools">
      <label className="sel">
        <span className="sr">Subject</span>
        <select value={here} onChange={e => choose(e.target.value, sort)}>
          <option value="/courses">All subjects</option>
          {options.map(id => (
            <option key={id} value={subjectPath(id)}>
              {subjects[id].name}
            </option>
          ))}
        </select>
      </label>
      <Segments
        label="Order"
        options={[
          ['popular', 'Popular'],
          ['questions', 'Most questions'],
        ]}
        value={sort}
        choose={v => choose(here, v)}
      />
    </div>
  );
}
