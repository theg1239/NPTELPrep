'use client';
import { useRouter } from 'next/navigation';
import { subjects, type Subject } from '@/lib/subjects';
import { Segments } from '@/components/controls';
export function BrowserTools({
  options,
  subject,
  sort,
}: {
  options: Subject[];
  subject: string;
  sort: 'popular' | 'questions';
}) {
  const router = useRouter();
  function choose(id: string, order: string) {
    const query = new URLSearchParams();
    if (id) query.set('subject', id);
    if (order === 'questions') query.set('sort', order);
    router.push('/courses' + (query.size ? '?' + query : ''));
  }
  return (
    <div className="tools">
      <label className="sel">
        <span className="sr">Subject</span>
        <select value={subject} onChange={e => choose(e.target.value, sort)}>
          <option value="">All subjects</option>
          {options.map(id => (
            <option key={id} value={id}>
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
        choose={v => choose(subject, v)}
      />
    </div>
  );
}
