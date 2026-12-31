'use client';
import { many } from '@/lib/catalog';
export type RunRow = {
  name: string;
  who: string;
  weeks: number;
  exam: string;
  /** Questions from past runs that are here. */
  past?: number;
  /** Its own dates, when they are not the usual ones. */
  dates?: string;
  /** Its page here. */
  href?: string;
  /** Its page on NPTEL. */
  url: string;
  closed?: boolean;
};
/**
 * The courses of a semester. The browser gets them as plain values, since tags written on the server
 * are sent twice, and there are a thousand rows.
 */
export function Runs({ rows }: { rows: RunRow[] }) {
  return (
    <ul className="rows list runs">
      {rows.map(({ name, who, weeks, exam, past, dates, href, url, closed }) => {
        const course = (
          <>
            <b>{name}</b>
            <small>{who}</small>
            <small>
              {many(weeks, 'week') + ' · Exam ' + exam + (past ? ' · ' : '')}
              {past && <mark>{many(past, 'past question')}</mark>}
            </small>
            {dates && <small>{dates}</small>}
          </>
        );
        return (
          <li key={url}>
            {href ? <a href={href}>{course}</a> : <div>{course}</div>}
            <a href={url}>{closed ? 'On NPTEL' : 'Enrol'}</a>
          </li>
        );
      })}
    </ul>
  );
}
