'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useLayoutEffect, useState, useRef } from 'react';
import {
  advance,
  examTime,
  filled,
  marked,
  start,
  stray,
  timeNotice,
  type Attempt,
  type Event,
} from '@/lib/attempt';
import { answerText, blankName, needsContext, questionId } from '@/lib/quiz';
import {
  closeAttempt,
  listAttempt,
  restoreAttempt,
  saveAttempt,
  saveDrafts,
  savedQuiz,
  watchAttempt,
  weekKey,
  withDrafts,
} from '@/lib/saved-attempt';
import { many } from '@/lib/catalog';
import { opened, persist, rememberWeek, resumeWeek, syncWeek, watchWeek } from '@/lib/progress';
import { sameQuestion } from '@/lib/question-version';
import type { QuestionView } from '@/lib/question-view';
import { Go, savingData } from './go';
import { Mark } from './icon';
import { focusWithoutRing, scrolls, Segments } from './controls';
import { Back, eitherNote, Note, Report, Solution } from './question';
import { Sheet, Toast } from './sheet';
type Item = QuestionView & { week: number };
type State = Attempt<Item>;
type Props = {
  code: string;
  name: string;
  mode: State['mode'];
  attemptKey?: string | undefined;
  backHref?: string | undefined;
  fallbackLabel?: string | undefined;
  weeks: number[];
  questions: Item[];
  /** More questions were asked for than there are. */
  short?: boolean;
};
/** More questions than this are listed in a sheet, as their numbers would push the question down. */
const stripRoom = 12;
export function Strip({
  state,
  ready = true,
  sheet,
  send,
}: {
  state: State;
  ready?: boolean;
  /** The sheet it is in: the list of every question, or the blank ones before an exam ends. */
  sheet?: 'list' | 'end';
  send: (event: Event) => void;
}) {
  const list = useRef<HTMLOListElement>(null);
  const finished = state.phase.kind === 'result';
  useEffect(() => {
    if (!sheet) return;
    // The sheet around the list opens after this.
    const frame = requestAnimationFrame(() =>
      list.current?.querySelector('.blank')?.scrollIntoView({ block: 'center' })
    );
    return () => cancelAnimationFrame(frame);
  }, [sheet]);
  return (
    <ol className={sheet ? 'strip all' : 'strip'} ref={list}>
      {state.questions.map((q, i) => {
        const id = questionId(q),
          a = state.answers[id],
          s = marked(a) ? (a.correct ? 'ok' : 'no') : filled(a) ? 'did' : 'blank';
        if (sheet === 'end' && s !== 'blank') return null;
        return (
          <li key={id}>
            <button
              type="button"
              disabled={!ready || finished}
              aria-current={i === state.at && !finished ? 'step' : undefined}
              className={s}
              aria-label={
                'Question ' +
                (i + 1) +
                { ok: ', right', no: ', wrong', did: ', answered', blank: ', not answered' }[s]
              }
              onClick={() => send({ type: 'go', at: i })}
            >
              {(sheet || !marked(a)) && i + 1}
              {marked(a) && <Mark name={a.correct ? 'yes' : 'no'} />}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
const step = 8;
function Result({
  code,
  weeks,
  state,
  whole,
  inWeek,
  send,
}: {
  code: string;
  weeks: number[];
  state: State;
  whole: boolean;
  /** On a week's page, also after its mistakes were retried there. */
  inWeek: boolean;
  send: (event: Event) => void;
}) {
  const wrong = state.questions.filter(q => state.answers[questionId(q)]?.correct === false);
  const n = state.questions.length,
    score = Object.values(state.answers).filter(a => a.correct).length,
    skipped = n - score - wrong.length;
  const [view, set] = useState<'mistakes' | 'all'>(wrong.length || !skipped ? 'mistakes' : 'all');
  const week = state.questions[0]?.week;
  const next = inWeek && week !== undefined ? weeks.find(w => w > week) : undefined;
  const rows = view === 'all' ? state.questions : wrong;
  // Drawing hundreds of questions holds up the tap that asked for them. The first ones fill the
  // screen, and the rest follow a few at a time. After Back they are all needed to find the place.
  const [shown, grow] = useState(whole ? rows.length : step);
  useEffect(() => {
    if (shown >= rows.length) return;
    const timer = setTimeout(() => grow(shown + step));
    return () => clearTimeout(timer);
  }, [shown, rows.length]);
  return (
    <>
      <h1 tabIndex={-1} aria-describedby="sum">
        {score} out of {n}
      </h1>
      <p className="sum" id="sum">
        {state.phase.kind === 'result' && state.phase.expired ? 'Time is up. ' : ''}
        {Math.round((score / n) * 100)}% right{wrong.length ? ', ' + wrong.length + ' wrong' : ''}
        {skipped ? ', ' + skipped + ' not answered' : ''}.
      </p>
      <div className="acts">
        {next !== undefined && (
          <Go soon className="btn" href={'/courses/' + code + '/week/' + next}>
            Start week {next}
          </Go>
        )}
        {wrong.length > 0 && (
          <button
            className={next === undefined ? 'btn' : 'btn quiet'}
            onClick={() => send({ type: 'retry' })}
          >
            Retry {wrong.length === 1 ? 'your mistake' : 'your ' + wrong.length + ' mistakes'}
          </button>
        )}
        <button className="btn quiet" onClick={() => send({ type: 'restart' })}>
          Start over
        </button>
      </div>
      <div className="tools">
        <Segments
          label="Review"
          value={view}
          choose={next => {
            set(next);
            grow(Math.max(step, Math.min(shown, rows.length)));
          }}
          options={[
            ['mistakes', 'Mistakes'],
            ['all', 'Every question'],
          ]}
        />
      </div>
      {rows.length ? (
        <ol className="wrongs">
          {rows.slice(0, shown).map(q => {
            const id = questionId(q),
              a = state.answers[id];
            return (
              <li key={id} lang={q.lang}>
                <div className="t">{q.content}</div>
                <div className="t">
                  <Solution
                    q={q}
                    mistake={a?.correct === false ? a : undefined}
                    skipped={!marked(a)}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="none">{skipped ? 'No wrong answers.' : 'No mistakes.'}</p>
      )}
    </>
  );
}
function Timer({
  ends,
  duration,
  tick: send,
}: {
  ends: number;
  duration: number;
  tick: () => void;
}) {
  const [now, set] = useState(ends - duration),
    [notice, say] = useState('');
  const left = (time: number) => Math.max(0, Math.ceil((ends - time) / 1000));
  const tick = useEffectEvent(() => {
    const time = Date.now();
    if (time >= ends || ends - time > duration) send();
    else {
      set(time);
      say(said => timeNotice(left(now), left(time)) ?? said);
    }
  });
  useEffect(() => {
    const first = requestAnimationFrame(tick);
    const id = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      cancelAnimationFrame(first);
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, [ends]);
  const seconds = Math.min(left(now), duration / 1000);
  return (
    <>
      <span
        className={seconds < 30 ? 'clock low' : 'clock'}
        role="timer"
        // Going from 10:00 to 9:59 must not move the text beside it.
        style={{ minWidth: String(duration / 60000).length + 2.6 + 'ch' }}
      >
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </span>
      <span className="sr" role="status">
        {notice}
      </span>
    </>
  );
}
/** Enter advances after a mouse click on an option, while keeping Tab + Enter on focused controls. */
export function enterAdvances(
  el: { closest(selector: string): unknown } | null,
  clickedOption = false
) {
  return clickedOption || !el?.closest('button,a');
}
const unpressed = { action: '', time: -Infinity };
const warmedFigures = new Set<string>();
/** Two columns only when option pictures are narrow enough to stay readable beside each other. */
export function optionGrid(options: { figure?: { width: number } }[]) {
  const widest = Math.max(0, ...options.map(o => o.figure?.width ?? 0));
  if (!widest) return 'opts';
  if (widest > 320) return 'opts pics full';
  if (widest > 240) return 'opts pics stack';
  if (widest > 160) return 'opts pics mid';
  return 'opts pics';
}
export function Quiz({
  code,
  name,
  questions,
  mode,
  weeks,
  attemptKey,
  short,
  backHref,
  fallbackLabel,
}: Props) {
  const [state, update] = useState(() => start(questions, mode, Date.now())),
    [ready, settle] = useState(false),
    [restored, act] = useState(true),
    [sheet, show] = useState<'list' | 'end'>(),
    [message, say] = useState('');
  const router = useRouter();
  const main = useRef<HTMLElement>(null),
    button = useRef<HTMLButtonElement>(null),
    pressed = useRef(unpressed),
    clickedOption = useRef<HTMLButtonElement>(null),
    warned = useRef(false);
  // Once is enough: it would fail again after every answer.
  function warn() {
    if (!warned.current) say('Could not save your progress on this device.');
    warned.current = true;
  }
  const { at, answers, phase } = state,
    q = state.questions[at],
    current = q ? answers[questionId(q)] : undefined;
  const ended = phase.kind === 'result',
    checked = marked(current),
    last = at === state.questions.length - 1,
    long = state.questions.length > stripRoom,
    blank = state.questions.filter(q => !filled(answers[questionId(q)])).length;
  // Time ran out, or the exam was ended in another tab.
  if (ended && sheet) show(undefined);
  const syncExternalWeek = useEffectEvent((marks: Parameters<typeof syncWeek>[1]) => {
    const synced = syncWeek(state, marks, Date.now());
    if (synced === state) return;
    saveAttempt(undefined, synced, name);
    update(synced);
  });
  const syncExternalRetry = useEffectEvent((next: State) => {
    if (state.mode !== 'mistakes') return;
    saveAttempt(undefined, next, name);
    update(next);
  });
  const initialize = useEffectEvent(() => {
    const week = opened(questions);
    const left = attemptKey ? savedQuiz(attemptKey) : undefined;
    const elsewhere = left && !location.href.endsWith(left.href) ? left.href : undefined;
    if (!week) {
      if (elsewhere) return router.replace(elsewhere);
      // Its questions were all taken out of the course, so nothing should lead back here.
      if (attemptKey && left?.open) closeAttempt(attemptKey);
      return;
    }
    let savedStorage = true;
    const now = Date.now();
    const initial =
      mode === 'week' ? withDrafts(code, resumeWeek(code, questions)) : start(questions, mode, now);
    const weekRetryKey = !attemptKey && mode === 'week' ? weekKey(code, week.week) : undefined;
    const restored = restoreAttempt(attemptKey, initial, weekRetryKey);
    // After a change to the course, this address picks other questions than the ones being answered.
    const here = (version: string) => questions.some(q => sameQuestion(version, q));
    if (elsewhere && (!restored || !left?.versions.every(here))) return router.replace(elsewhere);
    const saved = restored ?? initial;
    const resumed = advance(saved, { type: 'tick' }, now);
    // The page's own copy can hold answers that did not fit in storage.
    const stored = mode === 'week' ? initial : saved;
    if (resumed !== stored)
      savedStorage =
        persist(code, weeks.length, resumed, stored, attemptKey ?? weekRetryKey) && savedStorage;
    // After a reload in the middle of a retry, home must still lead to it and not to the week.
    if (weekRetryKey && resumed.mode === 'mistakes' && savedQuiz(weekRetryKey)?.open)
      savedStorage = listAttempt(weekRetryKey, resumed, name) && savedStorage;
    else if (mode === 'week') savedStorage = rememberWeek(code, name, week) && savedStorage;
    update(resumed);
    settle(true);
    if (short && !restored) say('Only ' + many(questions.length, 'question') + ' available.');
    if (attemptKey) {
      savedStorage = saveAttempt(attemptKey, resumed, name) && savedStorage;
      if (!savedStorage) warn();
      return watchAttempt(attemptKey, initial, update);
    }
    if (!savedStorage) warn();
    if (mode === 'week') {
      const stopWeek = watchWeek(code, syncExternalWeek);
      const stopRetry = weekRetryKey
        ? watchAttempt(weekRetryKey, initial, syncExternalRetry)
        : undefined;
      return () => {
        stopWeek();
        stopRetry?.();
      };
    }
  });
  useLayoutEffect(() => initialize(), []);
  function send(event: Event) {
    // Saved answers are not read yet, and this would write over them.
    if (!ready) return;
    if (event.type === 'pick' || event.type === 'type') pressed.current = unpressed;
    const next = advance(state, event, Date.now());
    if (next === state) return;
    let saved = saveAttempt(attemptKey, next, name);
    if (next.mode === 'week') saved = saveDrafts(code, next, state) && saved;
    // Mistakes retried on a week's page have no address, so each week's are listed under one.
    const activeKey =
      attemptKey ?? (next.mode === 'mistakes' && q ? weekKey(code, q.week) : undefined);
    if (!attemptKey && activeKey) saved = listAttempt(activeKey, next, name) && saved;
    update(next);
    act(false);
    const entry = q ? next.answers[questionId(q)] : undefined;
    const grading = marked(entry) && !checked;
    if (
      grading ||
      next.phase.kind === 'result' ||
      (event.type === 'restart' && next.mode === 'week')
    )
      saved = persist(code, weeks.length, next, state, activeKey) && saved;
    if (!saved) warn();
    if (next.at !== at || ended || next.phase.kind === 'result') {
      requestAnimationFrame(() => {
        main.current?.querySelector('h1')?.focus({ preventScroll: true });
        window.scrollTo(0, 0);
      });
    } else if (grading) {
      requestAnimationFrame(() => {
        if (!button.current) return;
        // On a phone it was the Done key that sent the answer.
        if (window.matchMedia('(pointer: coarse)').matches) focusWithoutRing(button.current);
        else button.current.focus({ preventScroll: true });
      });
    }
  }
  function open(next: 'list' | 'end') {
    // The sheet gets a history entry of its own, copied from this one. Both must lead to this attempt.
    saveAttempt(attemptKey, state, name);
    // Closing it goes back to this entry, where the browser would scroll the question that was
    // picked to the place of the one before it.
    history.scrollRestoration = 'manual';
    window.addEventListener(
      'popstate',
      () => setTimeout(() => (history.scrollRestoration = 'auto')),
      { once: true }
    );
    show(next);
  }
  function finish() {
    if (phase.kind === 'exam' && blank) open('end');
    else send({ type: 'finish' });
  }
  const needCheck = phase.kind === 'practice' && !checked && filled(current);
  const action = needCheck ? 'Check' : last ? 'Finish' : filled(current) ? 'Next' : 'Skip';
  function next() {
    const press = { action, time: performance.now() },
      before = pressed.current;
    pressed.current = press;
    if (stray(before, press)) return;
    if (needCheck) send({ type: 'check' });
    else if (last) finish();
    else send({ type: 'go', at: at + 1 });
  }
  const keydown = useEffectEvent((e: KeyboardEvent) => {
    if (
      e.metaKey ||
      e.altKey ||
      e.ctrlKey ||
      e.isComposing ||
      ended ||
      !q ||
      document.querySelector('dialog[open]')
    )
      return;
    const el = document.activeElement;
    // Holding the key down must not run through the rest of the quiz.
    if (e.key === 'Enter' && (e.repeat || enterAdvances(el, el === clickedOption.current))) {
      e.preventDefault();
      if (!e.repeat && !(el?.matches('input') && !filled(current))) next();
      return;
    }
    if (el?.matches('input,textarea,select') || (e.key.startsWith('Arrow') && scrolls(el))) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (!e.repeat) next();
    } else if (e.key === 'ArrowLeft' && at) {
      e.preventDefault();
      send({ type: 'go', at: at - 1 });
    } else if (q.kind === 'choice') {
      const i = q.options.findIndex(o => o.label.toUpperCase() === e.key.toUpperCase());
      const index = i >= 0 ? i : Number(e.key) - 1;
      if (q.options[index]) {
        e.preventDefault();
        send({ type: 'pick', index });
      }
    }
  });
  useEffect(() => {
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, []);
  // Preload upcoming pictures one at a time after the current question's images settle,
  // so later questions still show if the connection drops without starving the current load.
  useEffect(() => {
    if (savingData()) return;
    const keys: string[] = [];
    for (const { figures = [], ...later } of state.questions.slice(at + 1, at + 21)) {
      const options = later.kind === 'choice' ? later.options : [];
      for (const figure of [...figures, ...options.map(o => o.figure)]) {
        if (figure && !warmedFigures.has(figure.key) && !keys.includes(figure.key))
          keys.push(figure.key);
      }
    }
    if (!keys.length) return;
    let cancelled = false,
      index = 0,
      active = false,
      timer: ReturnType<typeof setTimeout> | undefined;
    function preloadNext() {
      if (cancelled || active || !navigator.onLine) return;
      while (index < keys.length && warmedFigures.has(keys[index] ?? '')) index++;
      const key = keys[index];
      if (!key) return;
      active = true;
      const image = new Image();
      image.fetchPriority = 'low';
      image.onload = () => {
        warmedFigures.add(key);
        active = false;
        index++;
        preloadNext();
      };
      image.onerror = () => {
        active = false;
        if (navigator.onLine) {
          index++;
          preloadNext();
        }
      };
      image.src = '/' + key;
    }
    const pending = [...(main.current?.querySelectorAll('img') ?? [])].filter(img => !img.complete);
    if (!pending.length) {
      timer = setTimeout(preloadNext, 300);
    } else {
      let left = pending.length;
      const settled = () => {
        if (--left <= 0 && !cancelled) timer = setTimeout(preloadNext, 300);
      };
      for (const img of pending) {
        img.addEventListener('load', settled, { once: true });
        img.addEventListener('error', settled, { once: true });
      }
    }
    window.addEventListener('online', preloadNext);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      window.removeEventListener('online', preloadNext);
    };
  }, [state.questions, at]);
  useEffect(() => {
    const viewport = window.visualViewport;
    function keepVisible() {
      const input = main.current?.querySelector<HTMLInputElement>('.typed:focus');
      input?.scrollIntoView({ block: 'center' });
    }
    viewport?.addEventListener('resize', keepVisible);
    return () => viewport?.removeEventListener('resize', keepVisible);
  }, []);
  if (!q) {
    const destination = backHref ?? '/courses/' + code;
    const action = fallbackLabel ?? (weeks.length > 0 ? 'Open practice' : undefined);
    return (
      <main className="quiz">
        <header className="qhead">
          <Back code={code} name={name} href={destination} />
          <h1>
            <span className="sr">{name} </span>Quiz
          </h1>
        </header>
        <p className="none">No questions here.</p>
        {action && (
          <div className="acts">
            <Go className="btn quiet" href={destination}>
              {action}
            </Go>
          </div>
        )}
      </main>
    );
  }
  const title =
    state.mode === 'week'
      ? 'Week ' + q.week
      : state.mode === 'exam'
        ? 'Exam'
        : state.mode === 'mistakes'
          ? 'Mistakes'
          : 'Quiz';
  const answersPage = '/courses/' + code + '/week/' + q.week + '/answers';
  const hint = q.kind === 'choice' && q.multiple && !/all that apply/i.test(q.text);
  const correction = q.kind === 'text' ? 'Wrong, it’s ' + answerText(q) : '';
  const asked = blankName(q.text);
  const statusNote = [eitherNote(q), q.noteWords].filter(Boolean).join(' ');
  return (
    <main
      className={ended ? 'quiz end' : 'quiz play'}
      data-ready={ready || undefined}
      aria-busy={!ready}
      ref={main}
    >
      <header className="qhead">
        <Back code={code} name={name} />
        {/* Without a space a translated title runs into the link after it. */}
        <b>{title}</b>{' '}
        {!ended && state.mode === 'week' && (
          <Go className="also" href={answersPage}>
            <span className="sr">{title}</span> Answers
          </Go>
        )}
        {!ended && (
          <Report
            key={questionId(q)}
            code={code}
            week={q.week}
            number={q.number}
            version={q.version}
          />
        )}
      </header>
      <noscript>
        <p className="none">
          This quiz needs JavaScript.
          {mode === 'week' && (
            <>
              {' '}
              You can still <a href={answersPage}>read the answers</a>.
            </>
          )}
        </p>
      </noscript>
      {!long && <Strip ready={ready} state={state} send={send} />}
      {ended ? (
        <Result
          state={state}
          weeks={weeks}
          code={code}
          whole={restored}
          inWeek={mode === 'week'}
          send={send}
        />
      ) : (
        <>
          {(state.mode !== 'week' || long) && (
            <div className="status">
              {phase.kind === 'exam' && (
                <Timer
                  duration={examTime(state.questions)}
                  ends={phase.ends}
                  tick={() => send({ type: 'tick' })}
                />
              )}
              {long ? (
                <button
                  className="jump"
                  aria-haspopup="dialog"
                  disabled={!ready}
                  onClick={() => open('list')}
                >
                  <span>
                    Question {at + 1} of {state.questions.length}
                    <span className="sr">. See all questions</span>
                  </span>
                  <Mark name="down" />
                </button>
              ) : (
                <span>
                  Question {at + 1} of {state.questions.length}
                </span>
              )}
              <button className="endq" disabled={!ready} onClick={finish}>
                {phase.kind === 'exam' ? 'End exam' : 'End quiz'}
              </button>
            </div>
          )}
          <div className="pair" lang={q.lang}>
            <div className="t">
              <h1
                className={q.text.length > 170 ? 'ask long' : 'ask'}
                tabIndex={-1}
                aria-describedby={hint ? 'hint' : undefined}
              >
                <span className="sr">
                  Question {at + 1} of {state.questions.length}.{' '}
                </span>
                {/* On its own, as a translator skips changed text that has other text beside it. */}
                <span>{q.content}</span>
              </h1>
              {state.mode === 'mistakes' && needsContext(q) && (
                <a
                  className="context"
                  href={'/courses/' + code + '/week/' + q.week + '/answers#q' + q.number}
                >
                  See question {q.number} in week {q.week}
                </a>
              )}
              {hint && (
                <p className="hint" id="hint">
                  Pick every right answer.
                </p>
              )}
            </div>
            {q.kind === 'choice' ? (
              <div className={optionGrid(q.options)}>
                {q.options.map((o, i) => {
                  const selected = !!current?.selectedOptions.includes(i);
                  const s = checked
                    ? q.answers.includes(o.label)
                      ? 'ok'
                      : selected
                        ? 'no'
                        : 'rest'
                    : selected
                      ? 'on'
                      : '';
                  return (
                    <button
                      key={o.label}
                      data-label={o.label}
                      className={'opt ' + s}
                      aria-pressed={selected}
                      disabled={checked}
                      onClick={e => {
                        clickedOption.current = e.detail ? e.currentTarget : null;
                        send({ type: 'pick', index: i });
                      }}
                      onBlur={() => {
                        clickedOption.current = null;
                      }}
                    >
                      <span className="l" translate="no">
                        {s === 'ok' || s === 'no' ? (
                          <>
                            {o.label}
                            <Mark name={s === 'ok' ? 'yes' : 'no'} />
                          </>
                        ) : (
                          o.label
                        )}
                      </span>
                      <span className="t">{q.choices[i]}</span>
                      {(s === 'ok' || s === 'no') && (
                        <span className="sr">
                          {s === 'ok' ? 'Right answer' : 'Your answer, wrong'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <input
                className={'typed ' + (checked ? (current.correct ? 'ok' : 'no') : '')}
                aria-label={['Your answer', asked].filter(Boolean).join(', ')}
                placeholder={asked ? asked + ': type your answer' : 'Type your answer'}
                enterKeyHint="done"
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                disabled={!ready || checked}
                value={current?.text ?? ''}
                onChange={e => send({ type: 'type', value: e.target.value })}
              />
            )}
            <Note q={q} hidden={!checked} />
            {correction && phase.kind === 'practice' && (!checked || current.correct) && (
              <p className="typed-room later" aria-hidden="true">
                {correction}
              </p>
            )}
          </div>
          <footer className="foot">
            <p
              role="status"
              className={
                current?.correct ? 'ok' : checked && q.kind === 'text' ? 'no typed-feedback' : 'no'
              }
            >
              {!ready ? (
                <span className="late">Loading…</span>
              ) : !checked ? (
                ''
              ) : (
                <>
                  {current.correct ? (
                    'Right'
                  ) : q.kind === 'text' ? (
                    correction
                  ) : (
                    <>
                      Wrong
                      <span className="sr">. Right answer: {q.right}</span>
                    </>
                  )}
                  {statusNote && <span className="sr">. Note: {statusNote}</span>}
                </>
              )}
            </p>
            {at > 0 && (
              <button className="btn quiet prev" onClick={() => send({ type: 'go', at: at - 1 })}>
                Previous
              </button>
            )}
            <button
              ref={button}
              disabled={!ready}
              className={filled(current) ? 'btn' : 'btn quiet'}
              onClick={next}
            >
              {action}
            </button>
          </footer>
        </>
      )}
      {sheet && !ended && (
        <Sheet
          title={blank ? many(blank, 'question') + ' not answered' : 'All questions answered'}
          submit={sheet === 'end' ? 'End exam' : undefined}
          onSubmit={() => send({ type: 'finish' })}
          close={() => show(undefined)}
        >
          <Strip
            sheet={sheet}
            state={state}
            send={event => {
              show(undefined);
              send(event);
            }}
          />
        </Sheet>
      )}
      <Toast message={message} clear={() => say('')} />
    </main>
  );
}
