'use client';
import {
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
  useRef,
  type ReactNode,
} from 'react';
import { useCourseIndex } from './use-course-index';
import {
  askedWeek,
  asksForAnswers,
  closeCourses,
  searchCatalog,
  namesNoCourse,
  many,
} from '@/lib/catalog';
import { useQuestions } from './use-questions';
import { weekIndex } from '@/lib/actions/review';
import { recentLecture, watchStorage } from '@/lib/storage';
import {
  recent,
  renewSaved,
  resumeAt,
  currentMarks,
  continuation,
  opened,
  rememberWeek,
} from '@/lib/progress';
import { unfinished } from '@/lib/saved-attempt';
import { Go, savingData } from './go';
import { Mark } from './icon';
import { Listings } from './listings';
const resumeKey = (key: string) =>
  key === 'recentWeek' ||
  key === 'recentLecture' ||
  key === 'quizAttempts' ||
  key.startsWith('answers_');
/** The course studied last, or the quiz or exam left unfinished since. */
function latest() {
  const week = recent(),
    [quiz] = unfinished(),
    lecture = recentLecture(),
    now = Date.now();
  // A time still to come was saved before the clock was put right.
  const past = (time: number) => (time > now ? 0 : time);
  const weekTime = week ? past(week.opened) : -1;
  const quizTime = quiz ? past(quiz.saved) : -1;
  const lectureTime = lecture ? past(lecture.opened) : -1;
  if (quiz && (!week || quizTime > weekTime) && (!lecture || quizTime >= lectureTime))
    return { quiz };
  if (lecture && (!week || lectureTime > weekTime)) return { lecture };
  return { week };
}
/** The search an address holds. It follows the #, so the page itself is the same for everyone. */
function sharedSearch(hash = location.hash) {
  return new URLSearchParams(hash.slice(1)).get('q') ?? '';
}
export function isSwayamRunCode(query: string) {
  return /(?:^|[\s/])noc\d/i.test(query);
}
export function homeHashQuery(hash: string) {
  if (hash === '#search') return { focus: true as const };
  return { query: sharedSearch(hash) };
}
export function isHomeResetLink(href: string, base: string) {
  try {
    const dest = new URL(href, base),
      here = new URL(base);
    return dest.origin === here.origin && dest.pathname === '/' && !dest.search && !dest.hash;
  } catch {
    return false;
  }
}
function shareSearch(query: string) {
  if (query === sharedSearch()) return;
  const hash = query && '#' + new URLSearchParams({ q: query });
  history.replaceState(history.state, '', location.pathname + location.search + hash);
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
function lectureCard(item: NonNullable<ReturnType<typeof recentLecture>>) {
  return {
    course: item.course,
    name: item.name,
    href: '/courses/' + item.course + '/lectures?material=' + encodeURIComponent(item.id),
    detail: item.number ? `Lecture ${item.number}: ${item.title}` : item.title,
    action: 'Continue',
  };
}
export function Search({ side, children }: { side: ReactNode; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null),
    results = useRef<HTMLDivElement>(null),
    submitted = useRef(false);
  const [query, set] = useState('');
  const [settledQuery, settleQuery] = useState('');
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
    let initialized = false;
    function refresh() {
      if (!initialized) {
        initialized = true;
        const saved: unknown =
          input.current?.value || history.state?.courseSearch || sharedSearch();
        if (typeof saved === 'string' && saved) {
          set(saved);
          restore(saved);
          void load();
        }
      }
      const { quiz, lecture, week: item } = latest();
      // Holds the card's place, as the script in the document head does on a full load.
      if (quiz || lecture || item) document.documentElement.dataset['resume'] = '';
      else delete document.documentElement.dataset['resume'];
      if (quiz) {
        update(quizCard(quiz));
        return;
      }
      if (lecture) {
        update(lectureCard(lecture));
        return;
      }
      const next = item && resumeAt(item);
      // The effect below asks what follows a finished week. Until then the same course stays.
      update(shown =>
        next
          ? weekCard(item.course, item.name, next)
          : shown && shown.course === item?.course && !shown.href.includes('/quiz?')
            ? shown
            : undefined
      );
    }
    return watchStorage(resumeKey, refresh);
  }, [load]);
  useEffect(() => {
    // Writing an address stops a page that is opening.
    const timer = setTimeout(() => {
      const trimmed = query.trim();
      settleQuery(trimmed);
      if (!document.querySelector('.going')) shareSearch(trimmed.slice(0, 600));
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    function follow() {
      const next = homeHashQuery(location.hash);
      if ('focus' in next) {
        input.current?.focus();
        return;
      }
      set(next.query);
      restore(next.query);
      if (next.query) void load();
    }
    window.addEventListener('hashchange', follow);
    window.addEventListener('popstate', follow);
    return () => {
      window.removeEventListener('hashchange', follow);
      window.removeEventListener('popstate', follow);
    };
  }, [load]);
  const onLinkClick = useEffectEvent((e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement) || link.target) return;
    if (isHomeResetLink(link.href, location.href)) {
      if (query) {
        if (history.state?.courseSearch)
          history.replaceState({ ...history.state, courseSearch: '' }, '');
        set('');
        restore('');
      }
      return;
    }
    shareSearch(query.trim().slice(0, 600));
    history.replaceState({ ...history.state, courseSearch: query }, '');
  });
  useEffect(() => {
    document.addEventListener('click', onLinkClick, true);
    return () => document.removeEventListener('click', onLinkClick, true);
  }, []);
  // With the last week finished, the server says which one follows. It is also asked about a week
  // opened long ago, which can have other questions by now. That needs a mounted router.
  useEffect(() => {
    let active = true,
      turn = 0;
    async function refresh() {
      const mine = ++turn;
      const item = latest().week;
      if (!item) return;
      const { course, name, week } = item;
      const left = resumeAt(item);
      if (left && Math.abs(Date.now() - item.opened) < 3_600_000) return;
      const weeks = await weekIndex(course).catch(() => undefined);
      if (left && !weeks) return;
      if (weeks) renewSaved(course, weeks);
      const next = weeks && continuation(weeks, week, currentMarks(course, weeks));
      const done = !weeks
        ? 'Week ' + week + ' done'
        : weeks.length
          ? 'Every week done'
          : 'No questions yet';
      const current = latest().week;
      if (!active || mine !== turn || current?.course !== course || current.week !== week) return;
      const now = opened(weeks?.find(w => w.week === (next?.week ?? week))?.questions ?? []);
      if ((left || next) && now) rememberWeek(course, name, now);
      update(weekCard(course, name, next, done));
    }
    const stop = watchStorage(resumeKey, () => void refresh());
    return () => {
      active = false;
      stop();
    };
  }, []);
  const matches = useMemo(
    () => (courses ? searchCatalog(courses, deferredQuery) : []),
    [courses, deferredQuery]
  );
  const typed = query.trim(),
    asked = deferredQuery.trim();
  const swayam = isSwayamRunCode(asked);
  const code = swayam || /^[\d\s-]*$/.test(asked);
  const wanted =
    courses && !matches.length && (swayam || (!code && asked.length > 2 && !namesNoCourse(asked)))
      ? asked
      : '';
  const { rows: found, settled, failed: unsearched, retry: retryQuestions } = useQuestions(wanted);
  const hits = matches.length
      ? matches
      : found.flatMap(({ number, code }) =>
          number ? [] : (courses?.find(c => c.code === code) ?? [])
        ),
    questions = hits.length ? [] : found;
  const close = useMemo(
    () =>
      courses && wanted && !swayam && settled && (!found.length || wanted.split(/\s+/).length <= 3)
        ? closeCourses(courses, wanted, found.length > 0).slice(0, 5)
        : [],
    [courses, wanted, swayam, settled, found.length]
  );
  const ready = !!courses && deferredQuery === query && settled && !unsearched;
  useEffect(() => {
    if (!submitted.current || !(ready || failed || unsearched)) return;
    submitted.current = false;
    if (ready) results.current?.querySelector<HTMLElement>('.rows a')?.click();
  }, [ready, failed, unsearched]);
  const first = hits[0]?.code ?? questions[0]?.text ?? close[0]?.code;
  const quoted = '“' + (asked.length > 60 ? asked.slice(0, 60).trimEnd() + '…' : asked) + '”.';
  const note = hits.length
    ? many(hits.length, 'course')
    : questions.length
      ? many(questions.length, questions[0]?.number ? 'question' : 'result')
      : failed
        ? 'Could not load courses.'
        : !courses || !asked
          ? 'Loading…'
          : namesNoCourse(asked) && !swayam
            ? 'Type a course name, such as “cloud computing”.'
            : !settled
              ? 'Searching…'
              : unsearched
                ? 'No courses match, and questions could not be searched.'
                : wanted && !swayam
                  ? 'No courses or questions match ' + quoted
                  : 'No courses match ' +
                    quoted +
                    (swayam ? ' Try the course name instead of the SWAYAM code.' : '');
  function clear() {
    submitted.current = false;
    if (history.state?.courseSearch)
      history.replaceState({ ...history.state, courseSearch: '' }, '');
    shareSearch('');
    set('');
    restore('');
    input.current?.focus();
  }
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!first || !viewport) return;
    const keepVisible = () => {
      if (document.activeElement !== input.current) return;
      const link = results.current?.querySelector('a');
      if (link && link.getBoundingClientRect().bottom > viewport.offsetTop + viewport.height)
        input.current?.closest('.search')?.scrollIntoView({ block: 'start' });
    };
    keepVisible();
    viewport.addEventListener('resize', keepVisible);
    return () => viewport.removeEventListener('resize', keepVisible);
  }, [first]);
  return (
    <>
      <div className="top">
        <h1>Practise past NPTEL assignments</h1>
        <div
          className="search"
          onClick={e => {
            if (!(e.target instanceof Element) || !e.target.closest('button'))
              input.current?.focus();
          }}
        >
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
            onPaste={e => {
              // The box drops line breaks, which would join the last word of a line to the next.
              const text = e.clipboardData.getData('text');
              if (!/[\r\n]/.test(text)) return;
              e.preventDefault();
              const single = text
                .replace(/([a-z])-\r?\n\s*([a-z])/g, '$1$2')
                .trim()
                .replace(/\s+/g, ' ');
              if (!document.execCommand('insertText', false, single)) {
                const el = e.currentTarget;
                const start = el.selectionStart ?? el.value.length;
                const end = el.selectionEnd ?? el.value.length;
                set(el.value.slice(0, start) + single + el.value.slice(end));
              }
            }}
            onKeyDown={e => {
              if (e.key === 'Escape' && query) {
                e.preventDefault();
                clear();
                return;
              }
              if (e.key !== 'Enter' || e.nativeEvent.isComposing || !query.trim()) return;
              if (ready) results.current?.querySelector<HTMLElement>('.rows a')?.click();
              else {
                submitted.current = true;
                if (unsearched) retryQuestions();
                else void load();
              }
            }}
          />
          {query && (
            <button type="button" className="clear" aria-label="Clear search" onClick={clear}>
              <Mark name="no" />
            </button>
          )}
        </div>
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
        <div className="body" ref={results}>
          {hits.length ? (
            <Listings
              courses={hits.slice(0, 20)}
              eager={settledQuery === typed ? 3 : 0}
              week={askedWeek(deferredQuery)}
              answers={asksForAnswers(deferredQuery)}
            />
          ) : questions.length ? (
            <ul className="rows list">
              {questions.map(({ code, course, week, number, text }, i) => (
                <li key={number ? code + '-' + week + '-' + number : course}>
                  <Go
                    soon={settledQuery === typed && i < 3}
                    href={
                      number
                        ? `/courses/${code}/week/${week}/answers#q${number}`
                        : '/semester#' + new URLSearchParams({ q: course })
                    }
                  >
                    <span className="t">
                      {number ? text || 'Question ' + number : <b>{course}</b>}
                      <small>{number ? `${course}, week ${week}, question ${number}` : text}</small>
                    </span>
                  </Go>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <p className="none">{note}</p>
              {ready && !close.length && !namesNoCourse(asked) && (
                <div className="acts">
                  <Go className="btn quiet" href="/courses">
                    Browse all courses
                  </Go>
                  <Go className="btn quiet" href="/semester">
                    This semester’s courses
                  </Go>
                </div>
              )}
              {(failed || unsearched) && (
                <div className="acts">
                  <button
                    type="button"
                    className="btn quiet"
                    onClick={() => (failed ? void load() : retryQuestions())}
                  >
                    Try again
                  </button>
                </div>
              )}
            </>
          )}
          {close.length > 0 && (
            <>
              <h2>Closest courses</h2>
              <Listings
                courses={close}
                week={askedWeek(deferredQuery)}
                answers={asksForAnswers(deferredQuery)}
              />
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
