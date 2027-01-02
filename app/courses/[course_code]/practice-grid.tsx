'use client';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  continuation,
  recent,
  misses,
  currentMarks,
  currentMissed,
  renewMarks,
  unpackWeeks,
  type IndexedWeek,
  type PackedWeek,
} from '@/lib/progress';
import { questionId } from '@/lib/quiz';
import {
  reviewIds,
  quizProgress,
  courseProgress,
  flashcardWeek,
  watchStorage,
} from '@/lib/storage';
import { unfinished } from '@/lib/saved-attempt';
import { reviewIndex } from '@/lib/actions/review';
import { many } from '@/lib/catalog';
import { Go } from '@/components/go';
import { Icon, type IconName } from '@/components/icon';
import { Sheet } from '@/components/sheet';
import { Segments } from '@/components/controls';

function Make({ path, weeks, close }: { path: string; weeks: IndexedWeek[]; close: () => void }) {
  const [selected, pick] = useState<number[]>([]);
  const [count, change] = useState('10'),
    [style, choose] = useState<'practice' | 'exam'>('practice');
  const router = useRouter();
  return (
    <Sheet
      title="Make a quiz"
      submit="Start"
      busyText="Starting…"
      close={close}
      onSubmit={() => {
        if (!navigator.onLine) return 'You’re offline. Reconnect to start.';
        const query = new URLSearchParams({
          style,
          count,
          attempt: crypto.randomUUID().slice(0, 8),
        });
        if (selected.length) query.set('weeks', selected.join(','));
        const { state } = history;
        history.replaceState({ ...state, sheet: null }, '');
        router.replace(path + '/quiz?' + query);
        // The sheet stays, and Start stays off, until the quiz takes the place of this page. When
        // the quiz cannot load, this page is shown again.
        return new Promise(resolve => {
          function stayed() {
            history.replaceState({ ...history.state, sheet: state?.sheet }, '');
            resolve('Could not start. Check your connection and try again.');
          }
          window.addEventListener('pageshow', stayed, { once: true });
        });
      }}
    >
      <div className="field">
        <span>Weeks</span>
        <div className="wks" role="group" aria-label="Weeks">
          <button
            type="button"
            className="allw"
            aria-pressed={!selected.length}
            onClick={() => pick([])}
          >
            All weeks
          </button>
          {weeks.map(({ week }) => (
            <button
              key={week}
              type="button"
              aria-label={'Week ' + week}
              aria-pressed={selected.includes(week)}
              onClick={() =>
                pick(current =>
                  current.includes(week) ? current.filter(w => w !== week) : [...current, week]
                )
              }
            >
              {week}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Questions</span>
        <Segments
          label="Questions"
          options={['10', '20', '50', 'all'].map(n => [n, n === 'all' ? 'All' : n] as const)}
          value={count}
          choose={change}
        />
      </div>
      <div className="field">
        <span>Style</span>
        <Segments
          label="Style"
          options={[
            ['practice', 'Practice'],
            ['exam', 'Exam'],
          ]}
          value={style}
          choose={choose}
        />
        <p className="none" aria-live="polite">
          {style === 'exam'
            ? 'One minute a question. Answers at the end.'
            : 'See each answer as you go.'}
        </p>
      </div>
    </Sheet>
  );
}
function Way({
  icon,
  color,
  title,
  detail,
  href,
  open,
}: {
  icon: IconName;
  color: string;
  title: string;
  detail: string;
  href?: string;
  open?: () => void;
}) {
  const label = (
    <>
      <Icon name={icon} color={color} />
      <span className="t">
        <b>{title}</b>
        <small>{detail}</small>
      </span>
    </>
  );
  return <li>{href ? <Go href={href}>{label}</Go> : <button onClick={open}>{label}</button>}</li>;
}
export function Practice({
  code,
  weeks: packed,
  hasLectures,
  bookOnly = false,
}: {
  code: string;
  weeks: readonly PackedWeek[];
  hasLectures: boolean;
  bookOnly?: boolean;
}) {
  const weeks = useMemo(() => unpackWeeks(packed), [packed]);
  const [marks, set] = useState<ReturnType<typeof currentMarks>>({}),
    [legacy, load] = useState<string[]>([]),
    [summary, old] = useState('');
  const [left, resume] = useState<ReturnType<typeof unfinished>[number]>(),
    [attempt, renew] = useState('');
  const [week, select] = useState<number>(),
    [studyWeek, setStudyWeek] = useState<number>(),
    [cardWeek, setCardWeek] = useState<number>(),
    [making, make] = useState(false);
  const path = '/courses/' + code;
  // Saved progress must be in place before the first frame the browser paints here.
  useLayoutEffect(() => {
    renewMarks(code, weeks);
    function refresh() {
      const current = currentMarks(code, weeks);
      set(current);
      const last = recent(code)?.week;
      const startWeek = weeks.find(w => w.week === last)?.week ?? weeks[0]?.week;
      const next =
        startWeek === undefined ? undefined : continuation(weeks, startWeek, current)?.week;
      select(next);
      setStudyWeek(next ?? startWeek);
      const cards = flashcardWeek(code);
      setCardWeek(weeks.find(w => w.week === cards)?.week);
      const best = courseProgress()[code],
        previous = quizProgress()[code];
      old(
        previous
          ? 'Previous quiz: ' + previous.score + ' of ' + previous.total + ' right'
          : best
            ? 'Previous progress: ' + best + '%'
            : ''
      );
    }
    return watchStorage(
      key =>
        key === 'answers_' + code ||
        key === 'recentWeek' ||
        key === 'flashcards_' + code ||
        key === 'quizProgress' ||
        key === 'courseProgress',
      refresh
    );
  }, [code, weeks]);
  useLayoutEffect(
    () =>
      watchStorage('quizAttempts', () => {
        resume(unfinished(code)[0]);
        renew(crypto.randomUUID().slice(0, 8));
      }),
    [code]
  );
  // This may ask the server, which only works once the router has mounted.
  useEffect(() => {
    let live = true;
    function refresh() {
      void reviewIds(code, reviewIndex)
        .then(ids => {
          if (live) load(currentMissed(code, weeks, ids));
        })
        .catch(() => {
          if (live) load(currentMissed(code, weeks, quizProgress()[code]?.missed ?? []));
        });
    }
    const stop = watchStorage('quizProgress', refresh);
    return () => {
      live = false;
      stop();
    };
  }, [code, weeks]);
  if (!weeks.length)
    return (
      <>
        <p className="none">No questions yet.</p>
        {hasLectures && (
          <div className="acts">
            <Go className="btn quiet" href={path + '/lectures'}>
              {bookOnly ? 'Open course book' : 'Open lectures'}
            </Go>
          </div>
        )}
      </>
    );
  const all = new Set(weeks.flatMap(w => w.ids)),
    missed = misses(marks, legacy);
  const done = [...all].filter(id => marks[id]);
  // This page can be older than the course. The version finds each question under its new number.
  const versions = new Map(weeks.flatMap(w => w.questions.map(q => [questionId(q), q.version])));
  const review = missed.map(id => [id, versions.get(id)].filter(Boolean).join('.')).join(',');
  return (
    <>
      <div className="prog">
        <p>
          {done.length ? (
            <>
              <b>
                {done.length} of {all.size}
              </b>{' '}
              done, {done.filter(id => marks[id]?.correct).length} right
            </>
          ) : (
            summary || many(all.size, 'free past question') + ' in ' + many(weeks.length, 'week')
          )}
        </p>
        {left && (
          <Go soon href={left.href}>
            {left.expired ? 'See exam score' : 'Continue ' + left.title.toLowerCase()}
          </Go>
        )}
      </div>
      <ul className="weeks">
        {weeks.map(({ week: w, ids }) => {
          const n = ids.length,
            seen = ids.filter(id => marks[id]).length,
            correct = ids.filter(id => marks[id]?.correct).length;
          return (
            <li key={w}>
              <Go
                href={path + '/week/' + w}
                soon={w === week || 'later'}
                className={w === week ? 'now' : seen === n ? 'full' : ''}
              >
                <b>Week {w}</b>
                <span>
                  {!seen
                    ? w === week
                      ? 'Start here'
                      : many(n, 'question')
                    : seen === n
                      ? correct + ' of ' + n + ' right'
                      : seen + ' of ' + n + ' done'}
                </span>
              </Go>
            </li>
          );
        })}
      </ul>
      <h2>More ways to practise</h2>
      <ul className="subs ways">
        <Way
          icon="list"
          color="h0"
          title="Make a quiz"
          detail="Pick weeks"
          open={() => make(true)}
        />
        <Way
          icon="cards"
          color="h5"
          title="Flashcards"
          detail="Flip to check"
          href={path + '/flashcards?week=' + (cardWeek ?? studyWeek ?? weeks[0]?.week)}
        />
        <Way
          icon="read"
          color="h2"
          title="Answers"
          detail="Read a week"
          href={path + '/week/' + (studyWeek ?? weeks[0]?.week) + '/answers'}
        />
        {missed.length > 0 && (
          <Way
            icon="redo"
            color="h1"
            title="Your mistakes"
            detail={missed.length + ' to retry'}
            href={path + '/quiz?review=' + review + '&attempt=' + attempt}
          />
        )}
      </ul>
      <h2>Previous years’ assignment answers</h2>
      <p className="byweek">
        {weeks.map(({ week: w }) => (
          <Go key={w} href={path + '/week/' + w + '/answers'}>
            Week {w}
          </Go>
        ))}
      </p>
      {making && <Make path={path} weeks={weeks} close={() => make(false)} />}
    </>
  );
}
