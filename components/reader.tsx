'use client';
import { useRef, useState, useEffect, useEffectEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { QuestionView } from '@/lib/question-view';
import { answerText, untagged } from '@/lib/quiz';
import { recordStudy } from '@/lib/storage';
import { Toast } from './sheet';
import { Go } from './go';
import { Icon, Mark } from './icon';
import { Back, Report, Solution } from './question';
export type SpeechItem = { number: number; text: string };
export function Reader({
  code,
  name,
  weeks,
  week,
  cards,
  questions = [],
  speech,
  children,
}: {
  code: string;
  name: string;
  weeks: number[];
  week: number;
  cards: boolean;
  questions?: QuestionView[];
  speech?: readonly SpeechItem[];
  children?: ReactNode;
}) {
  const [at, set] = useState(0),
    [flipped, flip] = useState(false),
    [speaking, talk] = useState(false),
    [message, say] = useState('');
  const touch = useRef<{ x: number; y: number } | null>(null),
    utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const router = useRouter(),
    base = '/courses/' + code,
    path = (w: number | string) =>
      base + (cards ? '/flashcards?week=' + w : '/week/' + w + '/answers');
  const next = weeks[weeks.indexOf(week) + 1],
    q = questions[at];
  const count = speech ? speech.length : questions.length;
  useEffect(() => {
    recordStudy(code, weeks.length, week);
    return () => {
      utterance.current = null;
      window.speechSynthesis?.cancel();
    };
  }, [code, weeks.length, week]);
  function stop() {
    utterance.current = null;
    window.speechSynthesis?.cancel();
    talk(false);
  }
  function speak(i: number) {
    const line = speech?.[i];
    const item = questions[i];
    if (!line && !item) {
      stop();
      return;
    }
    if (!window.speechSynthesis) {
      say('This browser cannot read aloud.');
      return;
    }
    const num = line ? line.number : item ? item.number : 0;
    if (cards) {
      set(i);
      flip(false);
    } else document.getElementById('q' + num)?.scrollIntoView({ block: 'center' });
    const spoken = line
      ? line.text
      : item
        ? untagged(item.text + '. Answer: ' + answerText(item))
            .replace(/\\times/g, ' times ')
            .replace(/[$\\]/g, '')
        : '';
    const u = new SpeechSynthesisUtterance(spoken);
    utterance.current = u;
    talk(true);
    u.onend = () => {
      if (utterance.current === u) speak(i + 1);
    };
    u.onerror = () => {
      if (utterance.current === u) {
        stop();
        say('This browser cannot read aloud.');
      }
    };
    window.speechSynthesis.speak(u);
  }
  function move(offset: number) {
    stop();
    set((at + offset + questions.length) % questions.length);
    flip(false);
    window.scrollTo(0, 0);
  }
  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (!cards || e.altKey || e.ctrlKey || e.metaKey || document.activeElement?.matches('select'))
      return;
    if (e.key === 'ArrowLeft') move(-1);
    else if (e.key === 'ArrowRight') move(1);
    else if (e.key === ' ' && !document.activeElement?.matches('button,a,input,textarea,select')) {
      e.preventDefault();
      flip(f => !f);
    }
  });
  useEffect(() => {
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);
  if (cards ? !q : !count) return null;
  return (
    <main className={cards ? 'quiz cards' : 'quiz read'}>
      <header className="qhead">
        <Back code={code} name={name} />
        {cards && q ? (
          <h1>
            <span className="sr">{name} </span>Flashcards
          </h1>
        ) : (
          <h1>
            <span className="sr">{name} </span>Week {week} answers
          </h1>
        )}
      </header>
      <div className="tools">
        <label className="sel">
          <span className="sr">Week</span>
          <select value={week} onChange={e => router.push(path(e.target.value))}>
            {weeks.map(w => (
              <option key={w} value={w}>
                Week {w}
              </option>
            ))}
          </select>
        </label>
        <button
          className="btn quiet talk"
          onClick={() => (speaking ? stop() : speak(cards ? at : 0))}
        >
          <Icon name="speak" />
          <span>{speaking ? 'Stop' : 'Listen'}</span>
        </button>
        <span className="gap" />
        {!cards && (
          <Go className="btn" href={base + '/week/' + week}>
            Take quiz
          </Go>
        )}
        {next !== undefined && (
          <Go className={cards ? 'btn quiet' : 'btn quiet following'} href={path(next)}>
            Next week
          </Go>
        )}
      </div>
      {cards && q ? (
        <>
          <button
            className={'card ' + (flipped ? 'back2' : '')}
            aria-pressed={flipped}
            onClick={() => flip(!flipped)}
            onTouchStart={e => {
              const scroller =
                e.target instanceof Element ? e.target.closest('.katex,.overflow-x-auto') : null;
              const p = e.touches[0];
              touch.current =
                p &&
                e.touches.length === 1 &&
                !(scroller && scroller.scrollWidth > scroller.clientWidth)
                  ? { x: p.clientX, y: p.clientY }
                  : null;
            }}
            onTouchEnd={e => {
              const p = e.changedTouches[0],
                start = touch.current;
              touch.current = null;
              if (!p || !start) return;
              const dx = p.clientX - start.x;
              if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(p.clientY - start.y))
                move(dx < 0 ? 1 : -1);
            }}
          >
            <span className="side">{flipped ? 'Answer' : 'Question'}</span>
            <span className="ct">
              {flipped ? (
                <Solution q={q} />
              ) : (
                <>
                  <span className="t">{q.content}</span>
                  {q.kind === 'choice' && (
                    <span className="co">
                      {q.options.map((o, i) => (
                        <span key={o.label}>
                          <i>{o.label}</i>
                          <span className="t">{q.choices[i]}</span>
                        </span>
                      ))}
                    </span>
                  )}
                </>
              )}
            </span>
            <span className="hintc">
              {flipped ? 'Flip for the question' : 'Flip for the answer'}
            </span>
          </button>
          <footer className="foot">
            <p aria-live="polite">
              {at + 1} of {questions.length}
            </p>
            <button className="btn quiet" onClick={() => move(-1)}>
              Previous
            </button>
            <button className="btn" onClick={() => move(1)}>
              Next
            </button>
          </footer>
        </>
      ) : (
        <>
          {children ?? (
            <ol className="wrongs">
              {questions.map(item => (
                <li key={item.number} id={'q' + item.number}>
                  <div className="rq">
                    <div className="t">{item.content}</div>
                    <Report code={code} week={week} number={item.number} />
                  </div>
                  {item.kind === 'choice' ? (
                    <ul className="ro">
                      {item.options.map((o, j) => {
                        const good = item.answers.includes(o.label);
                        return (
                          <li key={o.label} className={good ? 'good' : ''}>
                            <span>
                              {good ? (
                                <>
                                  <Mark name="yes" />
                                  <span className="sr">Right answer</span>
                                </>
                              ) : (
                                o.label
                              )}
                            </span>
                            <span className="t">{item.choices[j]}</span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="ro">
                      <Solution q={item} />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          <div className="acts">
            <Go className="btn" href={base + '/week/' + week}>
              Take week {week} as a quiz
            </Go>
            {next !== undefined && (
              <Go className="btn quiet" href={path(next)}>
                Next week
              </Go>
            )}
          </div>
        </>
      )}
      <Toast message={message} clear={() => say('')} />
    </main>
  );
}
