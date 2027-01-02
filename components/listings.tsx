import { clean, coursePath, people, many, type Listing } from '@/lib/catalog';
import { subjectOf } from '@/lib/subjects';
import { Go } from './go';
import { Tile } from './icon';
export function Listings({
  courses,
  plain = false,
  eager = 0,
  week,
  answers = false,
}: {
  courses: Listing[];
  plain?: boolean;
  /** Number of leading rows to prefetch once visible; the rest warm on touch or focus. */
  eager?: number;
  /** Opens this week of the courses that have it, as its answers or as a quiz. */
  week?: number | undefined;
  answers?: boolean;
}) {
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
      {rows.map(({ c, title, who, key }, i) => {
        const opens = week !== undefined && !!c.weeks?.includes(week);
        const lacks = week !== undefined && !opens && !!c.weeks?.length;
        const meta = [
          opens ? 'Week ' + week : lacks && 'No week ' + week,
          who,
          (counts.get(key) ?? 0) > 1 && c.code,
        ].filter(Boolean);
        const href = opens
          ? '/courses/' + c.code + '/week/' + week + (answers ? '/answers' : '')
          : coursePath(c);
        const without = c.questionCount
          ? undefined
          : c.videoCount || c.transcriptCount
            ? 'Lectures only'
            : 'Course notes';
        return (
          <li key={c.code}>
            <Go soon={i < eager} href={href}>
              {!plain && <Tile id={subjectOf(c.code)} />}
              <span className="t">
                <b>{title}</b>
                <small>
                  {meta.join(' · ')}
                  {without && <span className="kind">{(meta.length ? ' · ' : '') + without}</span>}
                </small>
              </span>
              <span className="q">{without ?? many(c.questionCount, 'question')}</span>
            </Go>
          </li>
        );
      })}
    </ul>
  );
}
