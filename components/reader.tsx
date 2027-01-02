'use client';
import {
  startTransition,
  useRef,
  useState,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import type { QuestionView, spoken } from '@/lib/question-view';
import { skipFarRows } from '@/lib/far-rows';
import { cardPlace, flashcardAt, recordStudy, saveFlashcard } from '@/lib/storage';
import { count } from '@/lib/validate';
import { Toast } from './sheet';
import { Go, savingData } from './go';
import { PageMenu, scrolls } from './controls';
import { Icon, Mark } from './icon';
import { Back, Solution } from './question';
function Asked({ q }: { q: QuestionView }) {
  return (
    <>
      <span className="t" data-number={q.number}>
        {q.content}
      </span>
      {q.kind === 'choice' && (
        <span className="co">
          {q.options.map((o, i) => (
            <span key={o.label}>
              <i translate="no">{o.label}</i>
              <span className="t">{q.choices[i]}</span>
            </span>
          ))}
        </span>
      )}
    </>
  );
}
/**
 * Browsers print only the pictures that are there already. Chrome does load the lazy ones first, but
 * it waits two seconds for each print when a script has made them eager, so it gets them in its cache.
 */
function loadPictures() {
  const chrome = 'userAgentData' in navigator;
  return [...document.querySelectorAll<HTMLImageElement>('.wrongs img')].map(img => {
    if (img.loading !== 'lazy') return img;
    const picture = chrome ? new Image() : img;
    if (chrome) picture.src = img.src;
    else img.loading = 'eager';
    return picture;
  });
}
export function Reader({
  code,
  name,
  apart,
  weeks,
  week,
  speech,
  lecturesLabel,
  cards,
  children,
  after,
}: {
  code: string;
  name: string;
  apart?: string | undefined;
  weeks: number[];
  week: number;
  speech: ReturnType<typeof spoken>[];
  lecturesLabel?: string | undefined;
  /** The questions as flashcards. Without them the reader shows its children. */
  cards?: QuestionView[];
  children?: ReactNode;
  /** Comes after the buttons at the end. */
  after?: ReactNode;
}) {
  const [at, set] = useState(0),
    [flipped, flip] = useState(false),
    [speaking, talk] = useState(false),
    [listened, listen] = useState(false),
    [listed, list] = useState(false),
    [message, say] = useState('');
  const touch = useRef<{ x: number; y: number } | null>(null),
    utterance = useRef<SpeechSynthesisUtterance | null>(null),
    header = useRef<HTMLElement>(null),
    paused = useRef<{ line: number; scroll: number } | null>(null),
    warned = useRef(false);
  const base = '/courses/' + code,
    path = (w: number) => base + (cards ? '/flashcards?week=' + w : '/week/' + w + '/answers');
  const next = weeks[weeks.indexOf(week) + 1],
    q = cards?.[at];
  useEffect(() => {
    let active = true;
    if (!recordStudy(code, weeks.length, week) && !warned.current) {
      warned.current = true;
      queueMicrotask(() => {
        if (active) say('Could not save your progress on this device.');
      });
    }
    return () => {
      active = false;
    };
  }, [code, weeks.length, week]);
  useEffect(() => {
    // Some browsers go on speaking after a reload.
    function silence() {
      utterance.current = null;
      window.speechSynthesis?.cancel();
      talk(false);
    }
    window.addEventListener('pagehide', silence);
    return () => {
      window.removeEventListener('pagehide', silence);
      silence();
    };
  }, []);
  useEffect(() => {
    if (!cards) return skipFarRows([...document.querySelectorAll('.read .wrongs > li')]);
  }, [cards]);
  // Safari prints no picture of a list that is added as the printing starts, and sometimes an empty page.
  const printed = useMemo(
    () =>
      cards && (
        <ol className="wrongs" ref={list => void (list && loadPictures())}>
          {cards.map(card => (
            <li key={card.number} lang={card.lang}>
              <Asked q={card} />
              <Solution q={card} />
            </li>
          ))}
        </ol>
      ),
    [cards]
  );
  useEffect(() => {
    function prepare() {
      startTransition(() => list(true));
      loadPictures();
    }
    function printAll() {
      flushSync(() => list(true));
      loadPictures();
    }
    window.addEventListener('beforeprint', printAll);
    if (!savingData()) {
      if (document.readyState === 'complete') queueMicrotask(prepare);
      else window.addEventListener('load', prepare, { once: true });
    }
    return () => {
      window.removeEventListener('beforeprint', printAll);
      window.removeEventListener('load', prepare);
    };
  }, [cards]);
  // Reopen on the card that was left, across tabs and after closing the browser.
  const reopen = useEffectEvent(() => {
    if (!cards?.length) return;
    const card: unknown = history.state?.card;
    const saved = count(card)
      ? cardPlace(cards, card, history.state?.cardVersion)
      : (flashcardAt(code, week, cards) ?? 0);
    // A new visit after the last card starts over.
    const open = saved < cards.length - (count(card) ? 0 : 1) ? saved : 0;
    set(open);
    saveFlashcard(code, week, open, cards[open]?.version);
  });
  useLayoutEffect(() => reopen(), []);
  function show(card: number) {
    set(card);
    flip(false);
    const cardVersion = cards?.[card]?.version;
    if (cards && !saveFlashcard(code, week, card, cardVersion) && !warned.current) {
      warned.current = true;
      say('Could not save your progress on this device.');
    }
    history.replaceState({ ...history.state, card, cardVersion }, '');
  }
  function stop() {
    utterance.current = null;
    window.speechSynthesis?.cancel();
    talk(false);
  }
  async function printPage() {
    // Browsers inside other apps often cannot print.
    if (typeof window.print !== 'function') {
      say('This browser cannot print. Open the page in Chrome or Safari.');
      return;
    }
    const missing = loadPictures().filter(img => !img.complete);
    if (missing.length) {
      const slow = setTimeout(() => say('Loading the pictures first.'), 400);
      const late = new Promise(resolve => setTimeout(resolve, 10000));
      await Promise.race([late, Promise.allSettled(missing.map(img => img.decode()))]);
      clearTimeout(slow);
    }
    window.print();
  }
  const row = (i: number) => document.getElementById('q' + speech[i]?.number);
  /** The card on screen, or the question at the top of it. After Stop it goes on where it was. */
  function place() {
    if (cards) return at;
    if (paused.current?.scroll === window.scrollY) return paused.current.line;
    const top = (header.current?.getBoundingClientRect().bottom ?? 0) + 40;
    return Math.max(
      0,
      speech.findIndex((_, i) => (row(i)?.getBoundingClientRect().bottom ?? 0) > top)
    );
  }
  function speak(i: number) {
    const line = speech[i];
    if (!line) {
      paused.current = null;
      stop();
      return;
    }
    if (!window.speechSynthesis) {
      say('This browser cannot read aloud.');
      return;
    }
    if (cards) show(i);
    else {
      window.scrollBy(
        0,
        (row(i)?.getBoundingClientRect().top ?? 0) - (header.current?.offsetHeight ?? 0)
      );
      listen(true);
      paused.current = { line: i, scroll: window.scrollY };
    }
    const u = new SpeechSynthesisUtterance(line.text);
    // An English voice is silent on Hindi, Tamil, Japanese and Korean.
    if (line.lang) u.lang = line.lang;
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
    // Without a voice some browsers never start, and never say so.
    const silent = setTimeout(() => {
      if (utterance.current !== u || window.speechSynthesis.getVoices().length) return;
      stop();
      say('This browser cannot read aloud.');
    }, 4000);
    u.onstart = () => clearTimeout(silent);
  }
  function move(offset: number) {
    if (speech.length <= 1) return;
    stop();
    show((at + offset + speech.length) % speech.length);
    window.scrollTo(0, 0);
  }
  const keys = useEffectEvent((e: KeyboardEvent) => {
    const el = document.activeElement;
    if (!cards || e.altKey || e.ctrlKey || e.metaKey || el?.matches('select') || scrolls(el))
      return;
    if (e.key === 'ArrowLeft') move(-1);
    else if (e.key === 'ArrowRight') move(1);
    else if (e.key === ' ' && !el?.matches('button,a,input,textarea,select')) {
      e.preventDefault();
      flip(f => !f);
    }
  });
  useEffect(() => {
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);
  return (
    <main className={cards ? 'quiz cards' : 'quiz read'}>
      <header className={listened ? 'qhead along' : 'qhead'} ref={header}>
        <Back code={code} name={name} apart={apart} />
        <button
          className={speaking ? 'talk on' : 'talk'}
          onClick={() => (speaking ? stop() : speak(place()))}
        >
          <Icon name="speak" />
          <span>{speaking ? 'Stop' : 'Listen'}</span>
        </button>
      </header>
      <div className="lead">
        {/* The title is the week menu: the menu lies over it, unseen. */}
        <div className="pick">
          <h1>
            <span className="sr">{name + (apart ? ` (${apart}) ` : ' ')}</span>
            {/* One text, as Chrome leaves a space on its own out of the name it gives. */}
            {`Week\u00a0${week} ${cards ? 'flashcards' : ''}`}
            {!cards && (
              <>
                <span className="sr">assignment </span>answers
              </>
            )}
          </h1>
          {weeks.length > 1 && (
            <>
              <Mark name="down" />
              <PageMenu
                label="Week"
                value={path(week)}
                options={weeks.map(w => [path(w), 'Week ' + w] as const)}
              />
            </>
          )}
        </div>
        {next !== undefined && (
          <Go soon className={cards ? 'btn quiet' : 'btn quiet following'} href={path(next)}>
            Next week
          </Go>
        )}
        {!cards && (
          <Go soon className="btn" href={base + '/week/' + week}>
            Take quiz
          </Go>
        )}
      </div>
      {q ? (
        <>
          <button
            className={'card ' + (flipped ? 'back2' : '')}
            aria-pressed={flipped}
            aria-live={speaking ? 'off' : 'polite'}
            aria-atomic
            onClick={() => flip(!flipped)}
            onTouchStart={e => {
              const scroller =
                e.target instanceof Element ? e.target.closest('.math,.overflow-x-auto,pre') : null;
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
            <span className="ct" lang={q.lang}>
              {flipped ? <Solution q={q} /> : <Asked q={q} />}
            </span>
            <span className="hintc">
              {flipped ? 'Flip for the question' : 'Flip for the answer'}
            </span>
          </button>
          {listed && printed}
          <footer className="foot">
            <p aria-live="polite">
              {at + 1} of {speech.length}
            </p>
            {speech.length > 1 && (
              <>
                <button className="btn quiet" onClick={() => move(-1)}>
                  Previous
                </button>
                <button className="btn" onClick={() => move(1)}>
                  Next
                </button>
              </>
            )}
          </footer>
        </>
      ) : (
        <>
          {children}
          <div className="acts">
            {speech.length > 3 && (
              <Go soon className="btn" href={base + '/week/' + week}>
                Take week {week} as a quiz
              </Go>
            )}
            {next !== undefined && (
              <Go
                className={speech.length > 3 ? 'btn quiet' : 'btn quiet following-mobile'}
                href={path(next)}
              >
                Next week
              </Go>
            )}
            {lecturesLabel && (
              <Go className="btn quiet" href={base + '/lectures'}>
                {lecturesLabel}
              </Go>
            )}
            <button className="btn quiet" onClick={() => void printPage()}>
              Print or save as PDF
            </button>
          </div>
          {after}
        </>
      )}
      <Toast message={message} clear={() => say('')} />
    </main>
  );
}
