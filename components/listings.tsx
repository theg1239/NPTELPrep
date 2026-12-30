import { clean, coursePath, people, many, type Listing } from '@/lib/catalog';
import { subjectOf } from '@/lib/subjects';
import { Go } from './go';
import { Tile } from './icon';
export function Listings({ courses, plain = false }: { courses: Listing[]; plain?: boolean }) {
  const counts = new Map<string, number>();
  const rows = courses.map(c => {
    const title = clean(c.name),
      who = people(c),
      key = title.toLowerCase() + '\0' + who.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return { c, title, who, key };
  });
  return (
    <ul className="rows list">
      {rows.map(({ c, title, who, key }) => {
        const meta = (counts.get(key) ?? 0) > 1 ? [who, c.code].filter(Boolean).join(' · ') : who;
        return (
          <li key={c.code}>
            <Go soon href={coursePath(c)}>
              {!plain && <Tile id={subjectOf(c.code)} />}
              <span className="t">
                <b>{title}</b>
                <small>{meta}</small>
              </span>
              <span className="q">
                {c.questionCount
                  ? many(c.questionCount, 'question')
                  : c.videoCount || c.transcriptCount
                    ? 'Lectures only'
                    : 'Course book'}
              </span>
            </Go>
          </li>
        );
      })}
    </ul>
  );
}
