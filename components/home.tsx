'use client';
import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import { useCourseIndex } from './use-course-index';
import { searchCatalog, namesNoCourse, many } from '@/lib/catalog';
import { weekIndex } from '@/lib/actions/review';
import { watchStorage } from '@/lib/storage';
import { recent, loadMarks, currentMarks, continuation } from '@/lib/progress';
import { Go, savingData } from './go';
import { Mark } from './icon';
import { Listings } from './listings';
export function Search({ side, children }: { side: ReactNode; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null),
    results = useRef<HTMLDivElement>(null),
    submitted = useRef(false);
  const [query, set] = useState('');
  const deferredQuery = useDeferredValue(query);
  const { load, courses, failed } = useCourseIndex();
  const [resume, update] = useState<{
    course: string;
    name: string;
    done?: string;
    next?: { week: number; at: number; total: number } | undefined;
  }>();
  useEffect(() => {
    if (location.hash === '#search') input.current?.focus();
    if (!savingData()) void load();
  }, [load]);
  useLayoutEffect(() => {
    function refresh() {
      const saved: unknown = input.current?.value || history.state?.courseSearch;
      if (typeof saved === 'string' && saved) {
        set(saved);
        void load();
      }
      const item = recent();
      // Holds the card's place, as the script in the document head does on a full load.
      if (item) document.documentElement.dataset['resume'] = '';
      else delete document.documentElement.dataset['resume'];
      const next = item && continuation([item], item.week, loadMarks(item.course));
      // The effect below asks what follows a finished week. Until then the same course stays.
      update(shown =>
        next
          ? { course: item.course, name: item.name, next }
          : shown?.course === item?.course
            ? shown
            : undefined
      );
    }
    return watchStorage('recentWeek', refresh);
  }, [load]);
  // With the last week finished, the server says which one follows. That needs a mounted router.
  useEffect(() => {
    let active = true;
    async function refresh() {
      const item = recent();
      if (!item) return;
      const { course, name, week } = item;
      if (continuation([item], week, loadMarks(course))) return;
      const weeks = await weekIndex(course).catch(() => undefined);
      const next = weeks && continuation(weeks, week, currentMarks(course, weeks).marks);
      const done = weeks?.length ? 'Every week done' : 'Week ' + week + ' done';
      if (active) update({ course, name, next, done });
    }
    const stop = watchStorage('recentWeek', () => void refresh());
    return () => {
      active = false;
      stop();
    };
  }, []);
  useEffect(() => {
    if (!submitted.current || (!courses && !failed) || deferredQuery !== query) return;
    submitted.current = false;
    if (courses) results.current?.querySelector('a')?.click();
  }, [courses, failed, deferredQuery, query]);
  const hits = useMemo(
    () => (courses ? searchCatalog(courses, deferredQuery) : []),
    [courses, deferredQuery]
  );
  const first = hits[0]?.code;
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!first || !viewport) return;
    const keepVisible = () => {
      if (document.activeElement !== input.current) return;
      const link = results.current?.querySelector('a');
      if (link && link.getBoundingClientRect().bottom > viewport.offsetTop + viewport.height)
        input.current?.closest('label')?.scrollIntoView({ block: 'start' });
    };
    keepVisible();
    viewport.addEventListener('resize', keepVisible);
    return () => viewport.removeEventListener('resize', keepVisible);
  }, [first]);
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
            aria-label="Search by course, teacher or code"
            placeholder="Search by course, teacher or code"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            value={query}
            onFocus={load}
            onBlur={() => {
              submitted.current = false;
            }}
            onChange={e => {
              submitted.current = false;
              if (history.state?.courseSearch)
                history.replaceState({ ...history.state, courseSearch: '' }, '');
              set(e.target.value);
              void load();
            }}
            onKeyDown={e => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing || !query.trim()) return;
              if (courses && deferredQuery === query) results.current?.querySelector('a')?.click();
              else {
                submitted.current = true;
                void load();
              }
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
                    : resume.done}
                </span>
              </span>
              <span className="cont">{resume.next ? 'Continue' : 'Open'}</span>
            </Go>
          )}
        </div>
      </div>
      <div className="browse" data-searching={!!query.trim() || undefined}>
        {side}
      </div>
      {query.trim() ? (
        <div
          className="body"
          ref={results}
          onClickCapture={e => {
            if (e.target instanceof Element && e.target.closest('a'))
              history.replaceState({ ...history.state, courseSearch: query }, '');
          }}
        >
          {hits.length ? (
            <>
              <span role="status" className="sr">
                {many(hits.length, 'course')}
              </span>
              <Listings courses={hits.slice(0, 20)} />
            </>
          ) : (
            <p role="status" className="none">
              {failed
                ? 'Could not load courses. Try again.'
                : !courses
                  ? 'Loading…'
                  : namesNoCourse(query)
                    ? 'Type a course name, such as “cloud computing”.'
                    : /^noc\d/i.test(query.trim())
                      ? 'No courses match “' +
                        query.trim() +
                        '”. Try the course name instead of the SWAYAM code.'
                      : 'No courses match “' + query.trim() + '”.'}
            </p>
          )}
        </div>
      ) : (
        <div className="body">{children}</div>
      )}
    </>
  );
}
