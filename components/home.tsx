'use client';
import Link from 'next/link';
import { useEffect, useState, useRef, type ReactNode } from 'react';
import { useCourseIndex } from './use-course-index';
import { searchCatalog, many } from '@/lib/catalog';
import { recent, loadMarks } from '@/lib/progress';
import { Mark } from './icon';
import { Listings } from './listings';
export function More({ count }: { count: number }) {
  const [expanded, set] = useState(false);
  return expanded ? null : (
    <button
      className="btn quiet"
      onClick={() => {
        set(true);
        requestAnimationFrame(() =>
          document.querySelector<HTMLAnchorElement>('.subs li:nth-child(13) a')?.focus()
        );
      }}
    >
      All {count} subjects
    </button>
  );
}
export function Search({ children }: { children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null),
    results = useRef<HTMLDivElement>(null);
  const [query, set] = useState('');
  const { load, courses, failed } = useCourseIndex();
  const [resume, update] = useState<ReturnType<typeof recent>>();
  const [at, position] = useState(0);
  useEffect(() => {
    if (location.hash === '#search') input.current?.focus();
    const item = recent();
    if (item) {
      const marks = loadMarks(item.course);
      position(
        Math.max(
          0,
          item.ids.findIndex(id => !marks[id])
        )
      );
      update(item);
    }
  }, []);
  const hits = courses ? searchCatalog(courses, query) : [];
  return (
    <>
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
      {query.trim() ? (
        <div ref={results}>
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
        <>
          {resume && (
            <Link
              prefetch={false}
              className="resume"
              href={'/courses/' + resume.course + '/week/' + resume.week}
            >
              <span className="t">
                <b>{resume.name}</b>
                <span>
                  Week {resume.week}, question {at + 1} of {resume.ids.length}
                </span>
              </span>
              <span className="cont">Continue</span>
            </Link>
          )}
          {children}
        </>
      )}
    </>
  );
}
