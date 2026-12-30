'use client';
import { useEffect, useLayoutEffect, useState, useRef, type ReactNode } from 'react';
import { useCourseIndex } from './use-course-index';
import { searchCatalog, many } from '@/lib/catalog';
import { weekIndex } from '@/lib/actions/review';
import { recent, loadMarks, continuation } from '@/lib/progress';
import { Go } from './go';
import { Mark } from './icon';
import { Listings } from './listings';
/** The subject list. Phones start with the largest eight. */
export function Subjects({ count, children }: { count: number; children: ReactNode }) {
  const [expanded, set] = useState(false),
    list = useRef<HTMLUListElement>(null);
  return (
    <nav className="subjects" aria-label="Subjects">
      <h2>Subjects</h2>
      <ul ref={list} data-all={expanded || undefined}>
        {children}
      </ul>
      {!expanded && count > 8 && (
        <button
          className="btn quiet"
          onClick={() => {
            set(true);
            requestAnimationFrame(() =>
              list.current?.querySelector<HTMLAnchorElement>('li:nth-child(9) a')?.focus()
            );
          }}
        >
          All {count} subjects
        </button>
      )}
    </nav>
  );
}
export function Search({ side, children }: { side: ReactNode; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null),
    results = useRef<HTMLDivElement>(null);
  const [query, set] = useState('');
  const { load, courses, failed } = useCourseIndex();
  const [resume, update] = useState<{
    course: string;
    name: string;
    /** Missing when every week is done. */
    next?: { week: number; at: number; total: number } | undefined;
  }>();
  useEffect(() => {
    if (location.hash === '#search') input.current?.focus();
  }, []);
  useLayoutEffect(() => {
    function refresh() {
      const item = recent();
      // Holds the card's place, as the script in the document head does on a full load.
      if (item) document.documentElement.dataset['resume'] = '';
      else delete document.documentElement.dataset['resume'];
      const next = item && continuation([item], item.week, loadMarks(item.course));
      update(next && { course: item.course, name: item.name, next });
    }
    refresh();
    window.addEventListener('pageshow', refresh);
    return () => window.removeEventListener('pageshow', refresh);
  }, []);
  // With the last week finished, the server says which one follows. That needs a mounted router.
  useEffect(() => {
    let active = true;
    async function refresh() {
      const item = recent();
      if (!item) return;
      const { course, name, week } = item,
        marks = loadMarks(course);
      if (continuation([item], week, marks)) return;
      const next = continuation(await weekIndex(course).catch(() => []), week, marks);
      if (active) update({ course, name, next });
    }
    void refresh();
    window.addEventListener('pageshow', refresh);
    return () => {
      active = false;
      window.removeEventListener('pageshow', refresh);
    };
  }, []);
  const hits = courses ? searchCatalog(courses, query) : [];
  return (
    <>
      <div className="top">
        <h1>Practise past NPTEL assignments</h1>
        <label className="search">
          <Mark name="find" />
          <input
            ref={input}
            id="search"
            type="search"
            aria-label="Course name or code"
            placeholder="Search by course name or code"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            value={query}
            onFocus={load}
            onChange={e => {
              set(e.target.value);
              void load();
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') results.current?.querySelector('a')?.click();
            }}
          />
        </label>
        <div className="held">
          {resume && (
            <Go
              soon
              className="resume"
              href={'/courses/' + resume.course + (resume.next ? '/week/' + resume.next.week : '')}
            >
              <span className="t">
                <b>{resume.name}</b>
                <span>
                  {resume.next
                    ? `Week ${resume.next.week}, question ${resume.next.at + 1} of ${resume.next.total}`
                    : 'Every week done'}
                </span>
              </span>
              <span className="cont">{resume.next ? 'Continue' : 'Open'}</span>
            </Go>
          )}
        </div>
      </div>
      <div className="side" data-searching={!!query.trim() || undefined}>
        {side}
      </div>
      {query.trim() ? (
        <div className="body" ref={results}>
          <span role="status" className="sr">
            {many(hits.length, 'course')}
          </span>
          {hits.length ? (
            <Listings courses={hits.slice(0, 20)} />
          ) : (
            <p className="none">
              {failed
                ? 'Could not load courses. Try again.'
                : !courses
                  ? 'Loading…'
                  : 'No course called “' + query.trim() + '”.'}
            </p>
          )}
        </div>
      ) : (
        <div className="body">{children}</div>
      )}
    </>
  );
}
