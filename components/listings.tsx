import Link from 'next/link';
import { clean, people, many, type Listing } from '@/lib/catalog';
import { subjectOf } from '@/lib/subjects';
import { Tile } from './icon';
export function Listings({ courses, plain = false }: { courses: Listing[]; plain?: boolean }) {
  return (
    <ul className="rows">
      {courses.map(c => (
        <li key={c.code}>
          <Link prefetch={false} href={'/courses/' + c.code}>
            {!plain && <Tile id={subjectOf(c.code)} />}
            <span className="t">
              <b>{clean(c.name)}</b>
              <small>{people(c)}</small>
            </span>
            <span className="q">
              {c.questionCount ? many(c.questionCount, 'question') : 'Lectures only'}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
