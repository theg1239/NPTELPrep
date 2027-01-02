'use client';
import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { many, prepareSearch, searchCatalog, type Listing } from '@/lib/catalog';
import { swayamCode } from '@/lib/swayam';
import { Search } from './controls';
export type RunRow = {
  name: string;
  who: string;
  /** Its SWAYAM code, length and exam day, without what the page's heading already says. */
  facts: string;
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
function Runs({ rows }: { rows: RunRow[] }) {
  return (
    <ul className="rows list runs">
      {rows.map(({ name, who, facts, past, dates, href, url, closed }) => {
        const course = (
          <>
            <b>{name}</b>
            <small>{who}</small>
            <small>
              {facts + (past ? ' · ' : '')}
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

/** The search an address holds after its #, as on the home page. */
function shared() {
  return new URLSearchParams(location.hash.slice(1)).get('q') ?? '';
}
function share(query: string) {
  const hash = query && '#' + new URLSearchParams({ q: query });
  history.replaceState(history.state, '', location.pathname + location.search + hash);
}
/**
 * The courses of a semester, with a search. The browser gets them as plain values, since tags written
 * on the server are sent twice, and there are a thousand rows.
 */
export function Semester({
  sections,
}: {
  sections: { id: string; name: string; title: string; rows: RunRow[] }[];
}) {
  const [query, search] = useState(''),
    deferred = useDeferredValue(query).trim(),
    box = useRef<HTMLDivElement>(null);
  const courses = useMemo(
    () =>
      new Map<Listing, RunRow>(
        sections
          .flatMap(({ rows }) => rows)
          .map(row => [
            {
              code: '',
              name: row.name,
              professor: row.who,
              institute: row.who,
              questionCount: row.past ?? 0,
              videoCount: 0,
              transcriptCount: 0,
              popularity: 0,
            },
            row,
          ])
      ),
    [sections]
  );
  const hits = useMemo(() => {
    const run = swayamCode(deferred)?.replace('-', '_');
    return run
      ? [...courses.values()].filter(row => row.url.endsWith(run))
      : searchCatalog([...courses.keys()], deferred).flatMap(c => courses.get(c) ?? []);
  }, [courses, deferred]);
  useLayoutEffect(() => {
    const follow = () => search(shared());
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  return (
    <>
      <div className="tools" ref={box} onFocus={() => prepareSearch([...courses.keys()])}>
        <Search
          label="Search these courses"
          value={query}
          change={text => {
            search(text);
            share(text.trim());
            // The keyboard of a phone would cover what it finds.
            if (window.matchMedia('(pointer: coarse)').matches) box.current?.scrollIntoView();
          }}
        />
        <span role="status" className="sr">
          {deferred && many(hits.length, 'course')}
        </span>
      </div>
      {deferred && (
        <div className="found">
          {hits.length ? (
            <Runs rows={hits} />
          ) : (
            <p className="none">
              No courses match “{deferred}”.{' '}
              <a href={'/#' + new URLSearchParams({ q: deferred })}>Search every course</a>
            </p>
          )}
        </div>
      )}
      <div hidden={!!deferred}>
        <nav className="byweek" aria-label="Subjects">
          {sections.map(({ id, name }) => (
            <a key={id} href={'#' + id}>
              {name}
            </a>
          ))}
        </nav>
        {sections.map(({ id, title, rows }) => (
          <section key={id}>
            <h2 id={id}>
              {title} ({rows.length})
            </h2>
            <Runs rows={rows} />
          </section>
        ))}
      </div>
    </>
  );
}
