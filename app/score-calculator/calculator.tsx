'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { blank, lengths, loadEntry, readMark, saveEntry, standing, type Entry } from '@/lib/score';

const names = ['Pass', 'Elite', 'Silver', 'Gold'];

export function Calculator() {
  const [entry, set] = useState(blank),
    [cleared, setCleared] = useState<Entry>(),
    [said, say] = useState(''),
    root = useRef<HTMLDivElement>(null),
    written = useRef<HTMLDivElement>(null);
  const { length, marks, exam } = entry,
    weeks = Number(length),
    { now, best } = standing(entry),
    more = best.assignments > now.assignments,
    wrongWeek = marks.findIndex((mark, i) => i < weeks && readMark(mark) === null),
    wrongExam = readMark(exam) === null;
  const boxes = () => [...(root.current?.querySelectorAll('input') ?? [])];
  useLayoutEffect(() => {
    // Before this runs the boxes can already hold marks, typed or put back by the page's script.
    const typed = boxes().map(box => box.value),
      saved = loadEntry();
    if (typed.some(Boolean))
      set({
        length: saved?.length ?? blank.length,
        marks: typed.slice(0, -1),
        exam: typed.at(-1) ?? '',
      });
    else if (saved) set(saved);
    delete root.current?.dataset['restored'];
  }, []);
  // On Android the keyboard takes its height off the page and can leave the result under it. From the
  // first box down there is room for both. An iPhone keeps the height, and moves the page by itself.
  useEffect(() => {
    let height = window.innerHeight;
    function resized() {
      const keyboard = height - window.innerHeight > 150;
      height = window.innerHeight;
      if (keyboard && written.current?.contains(document.activeElement))
        written.current.scrollIntoView();
    }
    window.addEventListener('resize', resized);
    return () => window.removeEventListener('resize', resized);
  }, []);
  function change(next: Entry, before?: Entry) {
    set(next);
    setCleared(before);
    saveEntry(next);
  }
  function box(value: string, type: (value: string) => void, next?: number) {
    return (
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint={next === undefined ? 'done' : 'next'}
        aria-invalid={readMark(value) === null}
        aria-describedby={readMark(value) === null ? 'calc-say' : undefined}
        value={value}
        onChange={e => type(e.target.value)}
        onBlur={() => say(summary(now))}
        onKeyDown={e => {
          if (e.key !== 'Enter') return;
          // Leaving the last box closes the keyboard of a phone.
          if (next === undefined) e.currentTarget.blur();
          else boxes()[next]?.focus();
        }}
      />
    );
  }
  return (
    <div className="calc" data-length={length} ref={root} suppressHydrationWarning>
      <div className="seg" role="group" aria-label="Course length">
        {lengths.map(([weeks, text]) => (
          <button
            type="button"
            key={weeks}
            aria-pressed={weeks === length}
            onClick={() => change({ ...entry, length: weeks })}
          >
            {text}
          </button>
        ))}
      </div>
      <div className="calc-marks" ref={written}>
        <p id="calc-say" role="status">
          {wrongWeek >= 0 ? (
            <b>Week {wrongWeek + 1} has to be from 0 to 100</b>
          ) : wrongExam ? (
            <b>The exam mark has to be from 0 to 100</b>
          ) : (
            'Weekly marks out of 100'
          )}
        </p>
        <div className="calc-weeks" role="group" aria-label="Weekly marks out of 100">
          {marks.map((mark, i) => (
            <label key={i}>
              <span className="sr">Week </span>
              {i + 1}
              {box(
                mark,
                value =>
                  change({ ...entry, marks: marks.map((old, n) => (n === i ? value : old)) }),
                i + 1 < weeks ? i + 1 : marks.length
              )}
            </label>
          ))}
        </div>
        <div className="calc-exam">
          <label>
            Exam out of 100
            {box(exam, value => change({ ...entry, exam: value }))}
          </label>
          <button
            type="button"
            className={cleared || [...marks, exam].some(Boolean) ? undefined : 'calc-over'}
            onClick={() => (cleared ? change(cleared) : change({ ...blank, length }, entry))}
          >
            {cleared ? 'Undo' : 'Clear'}
          </button>
        </div>
      </div>
      <section className="calc-result" aria-label="Your score">
        <dl>
          <div>
            <dt>Assignments</dt>
            <dd>
              <b>{now.assignments}</b> / 25
            </dd>
            <dd>{more && 'up to ' + best.assignments}</dd>
          </div>
          <div>
            <dt>Final score</dt>
            <dd>
              <b>{now.final ?? '–'}</b>{' '}
              {now.final !== undefined && (
                <span className={now.certificate ? 'calc-pass' : 'calc-fail'}>
                  {now.certificate ?? (best.certificate ? 'Not yet' : 'No certificate')}
                </span>
              )}
            </dd>
            <dd>
              {now.final !== undefined &&
                ((readMark(exam) ?? 0) < 40_000
                  ? 'Exam is under 40'
                  : more && best.certificate && 'up to ' + best.final)}
            </dd>
          </div>
        </dl>
        <table>
          <caption>Exam mark you need</caption>
          <thead>
            <tr>
              <td />
              {names.map(name => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">With these marks</th>
              <Needs marks={now.needs} otherwise="You need 10 / 25 in assignments" />
            </tr>
            <tr className={more ? undefined : 'calc-over'}>
              <th scope="row">With 100 in the rest</th>
              <Needs marks={best.needs} otherwise="Still under 10 / 25" />
            </tr>
          </tbody>
        </table>
        <p className="sr" role="status">
          {said}
        </p>
      </section>
    </div>
  );
}

function Needs({ marks, otherwise }: { marks: number[] | undefined; otherwise: string }) {
  if (!marks)
    return (
      <td colSpan={names.length}>
        <small>{otherwise}</small>
      </td>
    );
  return marks.map((mark, i) => (
    <td key={names[i]}>{mark > 100 ? <small>Over 100</small> : mark}</td>
  ));
}

/** What a screen reader says after a box is left. */
function summary({ assignments, final, certificate, needs }: ReturnType<typeof standing>['now']) {
  return [
    `Assignments ${assignments} out of 25`,
    final !== undefined && `final score ${final}, ${certificate ?? 'no certificate'}`,
    needs
      ? 'exam mark you need: ' +
        needs.map((mark, i) => `${names[i]} ${mark > 100 ? 'over 100' : mark}`).join(', ')
      : 'you need 10',
  ]
    .filter(Boolean)
    .join(', ');
}
