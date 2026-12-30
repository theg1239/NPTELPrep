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
import { unfinished } from '@/lib/saved-attempt';
import { Go, savingData } from './go';
import { Mark } from './icon';
import { Listings } from './listings';
/** The course studied last, or the quiz or exam left unfinished since. */
function latest() {
  const week = recent(),
    [quiz] = unfinished();
  return quiz && quiz.saved > (week?.opened ?? 0) ? { quiz } : { week };
}
function weekCard(course: string, name: string, next: ReturnType<typeof continuation>, done = '') {
  return {
    course,
    name,
    href: '/courses/' + course + (next ? '/week/' + next.week : ''),
    detail: next ? `Week ${next.week}, question ${next.at + 1} of ${next.total}` : done,
    action: next ? 'Continue' : 'Open',
  };
}
function quizCard({
  course,
  name,
  href,
  title,
  at,
  total,
  expired,
}: ReturnType<typeof unfinished>[number]) {
  return {
    course,
    name,
    href,
    detail: title + (expired ? ', time is up' : `, question ${at + 1} of ${total}`),
    action: expired ? 'Open' : 'Continue',
  };
}
export function Search({ side, children }: { side: ReactNode; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null),
    results = useRef<HTMLDivElement>(null),
    submitted = useRef(false);
  const [query, set] = useState('');
  // A search brought back by Back is shown at once. Typing must not wait for its results.
  const [restored, restore] = useState('');
  const later = useDeferredValue(query),
    deferredQuery = restored === query ? query : later;
  const { load, courses, failed } = useCourseIndex();
  const [resume, update] = useState<ReturnType<typeof weekCard>>();
  useEffect(() => {
    if (location.hash === '#search') input.current?.focus();
    if (!savingData()) void load();
  }, [load]);
  useLayoutEffect(() => {
    function refresh() {
      const saved: unknown = input.current?.value || history.state?.courseSearch;
      if (typeof saved === 'string' && saved) {
        set(saved);
        restore(saved);
        void load();
      }
      const { quiz, week: item } = latest();
      // Holds the card's place, as the script in the document head does on a full load.
      if (quiz || item) document.documentElement.dataset['resume'] = '';
      else delete document.documentElement.dataset['resume'];
      if (quiz) {
        update(quizCard(quiz));
        return;
      }
      const next = item && continuation([item], item.week, loadMarks(item.course));
      // The effect below asks what follows a finished week. Until then the same course stays.
      update(shown =>
        next
          ? weekCard(item.course, item.name, next)
          : shown?.course === item?.course
            ? shown
            : undefined
      );
    }
    const stops = ['recentWeek', 'quizAttempts'].map(key => watchStorage(key, refresh));
    return () => {
      for (const stop of stops) stop();
    };
  }, [load]);
  // With the last week finished, the server says which one follows. That needs a mounted router.
  useEffect(() => {
    let active = true;
    async function refresh() {
      const item = latest().week;
      if (!item) return;
      const { course, name, week } = item;
      if (continuation([item], week, loadMarks(course))) return;
      const weeks = await weekIndex(course).catch(() => undefined);
      const next = weeks && continuation(weeks, week, currentMarks(course, weeks).marks);
      const done = weeks?.length ? 'Every week done' : 'Week ' + week + ' done';
      if (active && latest().week) update(weekCard(course, name, next, done));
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
  const first = hits[0]?.code,
    typed = query.trim(),
    searched = deferredQuery.trim();
  const note = hits.length
    ? many(hits.length, 'course')
    : failed
      ? 'Could not load courses.'
      : !courses || !searched
        ? 'Loading…'
        : namesNoCourse(searched)
          ? 'Type a course name, such as “cloud computing”.'
          : 'No courses match “' +
            searched +
            (/^noc\d/i.test(searched)
              ? '”. Try the course name instead of the SWAYAM code.'
              : '”.');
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
            autoCorrect="off"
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
        <span role="status" className="sr">
          {typed && note}
        </span>
        <div className="held">
          {resume && (
            <Go soon className="resume" href={resume.href}>
              <span className="t">
                <b>{resume.name}</b>
                <span>{resume.detail}</span>
              </span>
              <span className="cont">{resume.action}</span>
            </Go>
          )}
        </div>
      </div>
      {typed && (
        <div
          className="body"
          ref={results}
          onClickCapture={e => {
            if (e.target instanceof Element && e.target.closest('a'))
              history.replaceState({ ...history.state, courseSearch: query }, '');
          }}
        >
          {hits.length ? (
            <Listings courses={hits.slice(0, 20)} />
          ) : (
            <>
              <p className="none">{note}</p>
              {failed && (
                <div className="acts">
                  <button type="button" className="btn quiet" onClick={() => void load()}>
                    Try again
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
      <div className="browse" data-searching={!!typed || undefined}>
        {side}
      </div>
      {!typed && <div className="body">{children}</div>}
    </>
  );
}
