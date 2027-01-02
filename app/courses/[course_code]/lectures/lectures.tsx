'use client';
import {
  memo,
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  loadBookmarks,
  recentLecture,
  rememberLecture,
  saveBookmarks,
  watchStorage,
  type RecentLecture,
} from '@/lib/storage';
import {
  languageLabel,
  lectures,
  searchLectures,
  taskMaterial,
  taskSources,
  videoEmbed,
  videoId,
} from '@/lib/materials';
import { many } from '@/lib/catalog';
import { skipFarRows } from '@/lib/far-rows';
import type { Material } from '@/lib/course-data';
import { Icon } from '@/components/icon';
import { Go } from '@/components/go';
import { Search, Segments, Action } from '@/components/controls';
import { isHydrated, isRestoring } from '@/components/ready';
import { TaskSheet } from '@/components/tasks';
import { Toast } from '@/components/sheet';

const initialStep = 24;
const growStep = 32;

type Row = ReturnType<typeof lectures>[number];
const titles = (rows: Row[]) => rows.map(({ item, title }) => ({ id: item.id, title }));
const kinds = { transcript: 'Transcript', book: 'Book', audio: 'Audio', notes: 'Notes' };
/** NPTEL no longer has the file for some lectures, or the connection dropped. */
export function Unplayable({
  code,
  offline,
  watchUrl,
  onRetry,
}: {
  code: string;
  offline: boolean;
  watchUrl?: string;
  onRetry: () => void;
}) {
  return (
    <div className="unplayable" role="status">
      <span>{offline ? 'You’re offline.' : 'This video didn’t load.'}</span>
      <span>
        <button type="button" onClick={onRetry}>
          Try again
        </button>
        {watchUrl && (
          <a href={watchUrl} target="_blank" rel="noopener">
            Open on YouTube
          </a>
        )}
        <a href={'https://nptel.ac.in/courses/' + code} target="_blank" rel="noopener">
          Find it on NPTEL
        </a>
      </span>
    </div>
  );
}
function YouTube({ code, url, title }: { code: string; url: string; title: string }) {
  const [failed, fail] = useState<'offline' | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const embed = videoEmbed(url);
  useEffect(() => {
    if (failed) {
      const retry = () => {
        fail(null);
        setAttempt(n => n + 1);
      };
      window.addEventListener('online', retry);
      return () => window.removeEventListener('online', retry);
    }
    const probe = new AbortController();
    // A blocked frame reports nothing, so ask for YouTube's icon. Ad blockers let that through.
    const check = navigator.onLine
      ? fetch(new URL('/favicon.ico', embed).href, {
          mode: 'no-cors',
          cache: 'no-store',
          signal: probe.signal,
        })
      : Promise.reject();
    void check.catch(() => {
      if (!probe.signal.aborted) fail(navigator.onLine ? 'error' : 'offline');
    });
    return () => probe.abort();
  }, [embed, failed, attempt]);
  if (!failed)
    return (
      <iframe
        key={attempt}
        src={embed}
        title={title}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    );
  return (
    <Unplayable
      code={code}
      offline={failed === 'offline'}
      watchUrl={url}
      onRetry={() => {
        fail(null);
        setAttempt(n => n + 1);
      }}
    />
  );
}
function Video({ code, url, title }: { code: string; url: string; title: string }) {
  const [failed, fail] = useState<'offline' | 'error' | null>(null);
  useEffect(() => {
    if (!failed) return;
    const retry = () => fail(null);
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [failed]);
  if (!failed)
    return (
      <video
        aria-label={title}
        controls
        playsInline
        preload="metadata"
        src={url}
        onError={() => fail(navigator.onLine ? 'error' : 'offline')}
      />
    );
  return <Unplayable code={code} offline={failed === 'offline'} onRetry={() => fail(null)} />;
}
/** Opens under its own row. */
function Player({ code, row, item }: { code: string; row: Row; item: Material }) {
  const { title, transcript } = row;
  const doc = item.type === 'video' ? transcript : item;
  return (
    <div className="player">
      {item.type === 'video' &&
        (videoId(item.url) ? (
          <YouTube code={code} url={item.url} title={title} />
        ) : (
          <Video code={code} url={item.url} title={title} />
        ))}
      {doc && (
        <p className="languages">
          {item.type === 'video' && doc.links.length > 1 && <span>Transcript</span>}
          {doc.links.map(({ url, language }, i) => {
            const label = languageLabel(language);
            return (
              <a key={url + i} href={url} target="_blank" rel="noopener">
                {doc.links.length > 1
                  ? label || kinds[doc.type] + ' ' + (i + 1)
                  : label && !/^English\b/.test(label)
                    ? kinds[doc.type] + ' (' + label + ')'
                    : kinds[doc.type]}
              </a>
            );
          })}
        </p>
      )}
    </div>
  );
}
const LectureRow = memo(function LectureRow({
  code,
  row,
  doc,
  active,
  bookmarked,
  onOpen,
  onPlan,
  onToggle,
}: {
  code: string;
  row: Row;
  doc: Material;
  active: boolean;
  bookmarked: boolean;
  onOpen: (row: Row, button: Element) => void;
  onPlan: (id: string) => void;
  onToggle: (row: Row) => void;
}) {
  const { item, title, number, transcript } = row;
  const video = doc.type === 'video',
    book = doc.type === 'book';
  const file = !video && doc.links.length === 1 ? doc.links[0] : undefined;
  const fileLanguage = file ? languageLabel(file.language) : '';
  const extraLanguage = fileLanguage && !/^English\b/.test(fileLanguage) ? fileLanguage : '';
  const transcriptLink = video && transcript?.links.length === 1 ? transcript.links[0] : undefined;
  const transcriptLanguage = transcriptLink ? languageLabel(transcriptLink.language) : '';
  const subtitle = book
    ? 'All transcripts in one file'
    : number
      ? 'Lecture ' +
        number +
        (doc.type === 'transcript'
          ? ' transcript'
          : doc.type === 'audio'
            ? ' audio'
            : doc.type === 'notes'
              ? ' notes'
              : '')
      : doc.type === 'transcript'
        ? 'Transcript'
        : doc.type === 'audio'
          ? 'Audio'
          : '';
  const text = (
    <>
      <Icon
        name={video || doc.type === 'audio' ? 'play' : 'doc'}
        color={book || active ? 'h1' : 'h0'}
      />
      <span className="t">
        <b>{title}</b>
        {(subtitle || extraLanguage) && (
          <small>{[subtitle, extraLanguage].filter(Boolean).join(' · ')}</small>
        )}
      </span>
    </>
  );
  return (
    <li data-active={active || undefined}>
      <div className="row">
        {file ? (
          <a href={file.url} target="_blank" rel="noopener">
            {text}
          </a>
        ) : (
          <button aria-expanded={active} onClick={e => onOpen(row, e.currentTarget)}>
            {text}
          </button>
        )}
        {video &&
          transcript?.links[0] &&
          (transcriptLink ? (
            <a className="mini" href={transcriptLink.url} target="_blank" rel="noopener">
              {transcriptLanguage && !/^English\b/.test(transcriptLanguage)
                ? 'Transcript (' + transcriptLanguage + ')'
                : 'Transcript'}
            </a>
          ) : (
            <button
              className="mini"
              aria-expanded={active}
              onClick={e => onOpen(row, e.currentTarget)}
            >
              Transcript
            </button>
          ))}
        <Action
          name="calendar"
          label={'Add ' + title + ' to planner'}
          click={() => onPlan(item.id)}
        />
        <Action
          name="bookmark"
          label={bookmarked ? 'Remove ' + title + ' from saved' : 'Save ' + title}
          pressed={bookmarked}
          click={() => onToggle(row)}
        />
      </div>
      {active && !file && <Player code={code} row={row} item={doc} />}
    </li>
  );
});
/** How far to scroll down so a newly opened lecture player fits on screen without hiding its row. */
export function revealOffset(top: number, bottom: number, viewportHeight: number, margin = 16) {
  const overflow = bottom - viewportHeight + margin;
  return overflow > 0 && top > margin ? Math.min(overflow, top - margin) : 0;
}
/** How far to scroll so an open lecture stays on screen after rotation or resize. */
export function keepOffset(top: number, bottom: number, viewportHeight: number, margin = 16) {
  return top < margin ? top - margin : revealOffset(top, bottom, viewportHeight, margin);
}
/** How many rows a new list starts with. Without its row for a moment, an open video starts again. */
export function firstRows(open: number) {
  return Math.max(initialStep, open + 1);
}
type Filter = 'all' | 'docs' | 'saved';
/** The search and filter a list had when it was left. Back needs the same rows to find the place. */
export function narrowed(state: unknown, code: string): { query: string; filter: Filter } {
  const kept = typeof state === 'object' && state ? state : {};
  // A link from another course's list can still show that list's entry.
  if (!('lectureList' in kept) || kept.lectureList !== code) return { query: '', filter: 'all' };
  const query = 'lectureSearch' in kept ? kept.lectureSearch : '',
    filter = 'lectureFilter' in kept ? kept.lectureFilter : '';
  return {
    query: typeof query === 'string' ? query : '',
    filter: filter === 'docs' || filter === 'saved' ? filter : 'all',
  };
}
function keep(code: string, query: string, filter: Filter) {
  history.replaceState(
    { ...history.state, lectureList: code, lectureSearch: query, lectureFilter: filter },
    ''
  );
}
/** The lecture that the address names. */
function addressed() {
  return new URLSearchParams(location.search).get('material') ?? '';
}
function visibleBottom() {
  const nav = document.querySelector('.hasnav .tabs');
  return nav && getComputedStyle(nav).position === 'fixed'
    ? nav.getBoundingClientRect().top
    : window.innerHeight;
}
function reveal(item: Element) {
  item.scrollIntoView();
  const { top, bottom } = item.getBoundingClientRect();
  const delta = revealOffset(top, bottom, visibleBottom());
  if (delta) window.scrollBy(0, delta);
}
/** True after a reload, Back or Forward, when the browser itself returns to the place that was left. */
export function keepsPlace(entry: object | undefined) {
  return !!entry && 'type' in entry && (entry.type === 'reload' || entry.type === 'back_forward');
}
export function Lectures({
  code,
  name = '',
  weeks,
  materials,
  target,
}: {
  code: string;
  name?: string;
  weeks: number[];
  materials: Material[];
  target: string;
}) {
  const rows = useMemo(() => lectures(materials), [materials]);
  const [left] = useState(() => narrowed(isHydrated() ? history.state : undefined, code)),
    [from, leave] = useState(target),
    [current, play] = useState(target),
    [filter, choose] = useState(left.filter),
    [query, search] = useState(left.query);
  if (from !== target) {
    leave(target);
    play(target);
  }
  const deferredQuery = useDeferredValue(query),
    deferredFilter = useDeferredValue(filter);
  const [saved, set] = useState<string[]>([]),
    [last, setLast] = useState<RecentLecture>(),
    [below, setBelow] = useState(''),
    [task, add] = useState(''),
    [message, say] = useState('');
  const list = useRef<HTMLUListElement>(null),
    held = useRef<{ row: Element; top: number } | null>(null),
    scrollTarget = useRef(''),
    opened = useRef('');
  useLayoutEffect(
    () =>
      watchStorage('bookmarks_' + code, () => {
        const next = loadBookmarks(code, materials);
        set(prev =>
          prev.length === next.length && prev.every((id, i) => id === next[i]) ? prev : next
        );
      }),
    [code, materials]
  );
  useLayoutEffect(
    () =>
      watchStorage('recentLecture', () => {
        const item = recentLecture(code);
        const id = item && taskMaterial({ ...item, materialId: item.id }, titles(rows));
        setLast(item && id ? { ...item, id } : item);
      }),
    [code, rows]
  );
  // Home leads to the lecture watched last by its ID, which a new list can give to another one.
  useLayoutEffect(() => {
    const item = recentLecture(code);
    if (!target || item?.id !== target) return;
    const id = taskMaterial({ ...item, materialId: target }, titles(rows));
    if (!id || id === target) return;
    scrollTarget.current = id;
    play(id);
  }, [code, rows, target]);
  // Opening one row closes another. When that one was above, keep the clicked row still,
  // then scroll just enough so a newly opened player does not sit below the screen.
  useLayoutEffect(() => {
    const prior = held.current;
    held.current = null;
    if (!prior) return;
    window.scrollBy(0, prior.row.getBoundingClientRect().top - prior.top);
    if (!current) return;
    const item = prior.row.closest('li');
    if (!item) return;
    const { top, bottom } = item.getBoundingClientRect();
    const delta = revealOffset(top, bottom, visibleBottom());
    if (delta) window.scrollBy(0, delta);
  }, [current]);
  // A link to one lecture opens it, wherever it is in the list. Closing a sheet also brings the
  // address of the lecture that is open, and must not scroll back to it.
  useLayoutEffect(() => {
    if (target === opened.current) return;
    const item = target ? list.current?.querySelector('[data-active],[aria-expanded=true]') : null;
    if (!item) return;
    // Safari and Firefox are there already, and this would pull the page away again.
    if (!isHydrated() && keepsPlace(performance.getEntriesByType('navigation')[0])) return;
    reveal(item);
    // The router goes to the top of a page it has just opened, right after this and before the
    // next frame. After Back it returns to the place that was left, which must stay.
    if (isHydrated() && !isRestoring()) {
      const frame = requestAnimationFrame(() => reveal(item));
      return () => cancelAnimationFrame(frame);
    }
    if (document.fonts.status === 'loaded') return;
    // Safari has no CSS scroll anchoring, so a late web font shifts rows below it.
    const landedTop = item.getBoundingClientRect().top;
    const landedY = window.scrollY;
    let live = true;
    void document.fonts.ready.then(() => {
      if (!live || Math.abs(window.scrollY - landedY) > 1) return;
      const drift = item.getBoundingClientRect().top - landedTop;
      if (Math.abs(drift) > 0.5) window.scrollBy(0, drift);
    });
    return () => {
      live = false;
    };
  }, [target]);
  useLayoutEffect(() => {
    opened.current = current;
  }, [current]);
  // Back and Forward between two addresses of this list do not always bring a new target.
  useEffect(() => {
    function follow() {
      if (location.pathname === '/courses/' + code + '/lectures') play(addressed());
    }
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, [code]);
  // A reload shows the whole list again, and so must Back after it.
  useEffect(() => {
    const { query, filter } = narrowed(history.state, code);
    if (query !== left.query || filter !== left.filter) keep(code, left.query, left.filter);
  }, [code, left]);
  // The address opens the same lecture for whoever it is sent to.
  useEffect(() => {
    if (current === addressed()) return;
    const query = current && '?' + new URLSearchParams({ material: current });
    history.replaceState(history.state, '', location.pathname + query);
  }, [current]);
  // Keep an open lecture on screen when a phone rotates between portrait and landscape.
  useEffect(() => {
    if (!current) return;
    let width = window.innerWidth;
    function align() {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      const item = list.current?.querySelector('[data-active]');
      if (!item) return;
      const { top, bottom } = item.getBoundingClientRect();
      const delta = keepOffset(top, bottom, visibleBottom());
      if (delta) window.scrollBy(0, delta);
    }
    window.addEventListener('resize', align);
    return () => window.removeEventListener('resize', align);
  }, [current]);
  const active = useMemo(
    () => rows.find(r => r.item.id === current || r.transcript?.id === current),
    [rows, current]
  );
  useEffect(() => {
    if (active && active.item.type !== 'book' && name)
      rememberLecture(code, name, {
        id: active.item.id,
        title: active.title,
        number: active.number,
      });
  }, [code, name, active]);
  const lastRow = useMemo(
    () =>
      last ? rows.find(r => r.item.id === last.id || r.transcript?.id === last.id) : undefined,
    [rows, last]
  );
  const resumeRow = !current ? lastRow : current === below ? active : undefined;
  const showResume = !!resumeRow && !deferredQuery && deferredFilter === 'all';
  useLayoutEffect(() => {
    if (showResume) document.documentElement.dataset['resumeLecture'] = '';
    else delete document.documentElement.dataset['resumeLecture'];
    return () => {
      delete document.documentElement.dataset['resumeLecture'];
    };
  }, [showResume]);
  const savedSet = useMemo(() => new Set(saved), [saved]);
  const open = useCallback((row: Row, button: Element) => {
    held.current = { row: button, top: button.getBoundingClientRect().top };
    play(prev => (prev === row.item.id || prev === row.transcript?.id ? '' : row.item.id));
  }, []);
  const toggle = useCallback(
    (row: Row) => {
      const latest = loadBookmarks(code, materials),
        on =
          latest.includes(row.item.id) || (!!row.transcript && latest.includes(row.transcript.id)),
        next = on
          ? latest.filter(id => id !== row.item.id && id !== row.transcript?.id)
          : [...new Set([...latest, row.item.id])];
      if (!saveBookmarks(code, next, materials))
        return say('Could not save the change on this device.');
      set(next);
      say(on ? 'Removed from saved' : 'Saved');
    },
    [code, materials]
  );
  const show = useMemo(() => {
    const pool =
      deferredFilter === 'saved'
        ? rows.filter(
            row =>
              savedSet.has(row.item.id) || (!!row.transcript && savedSet.has(row.transcript.id))
          )
        : rows;
    return searchLectures(pool, deferredQuery, deferredFilter === 'docs');
  }, [rows, deferredFilter, deferredQuery, savedSet]);
  const whole = !isHydrated() || !!target || isRestoring();
  const [shown, grow] = useState(() => (whole ? rows.length : initialStep));
  const [listKey, setListKey] = useState(() => deferredFilter + '\0' + deferredQuery);
  const nextListKey = deferredFilter + '\0' + deferredQuery;
  if (listKey !== nextListKey) {
    setListKey(nextListKey);
    if (!whole) grow(firstRows(show.findIndex(({ row }) => row === active)));
  }
  const visibleCount = target ? show.length : Math.min(show.length, shown);
  const complete = visibleCount >= show.length;
  useLayoutEffect(() => {
    if (!scrollTarget.current || scrollTarget.current !== current) return;
    const item = list.current?.querySelector('[data-active],[aria-expanded=true]');
    if (!item) return;
    scrollTarget.current = '';
    reveal(item);
  }, [current, visibleCount]);
  // Without its search the list can put the open lecture far below the screen. Scrolling to it would
  // take the search box away from whoever types the next search, so Continue leads there.
  const measured = useRef(listKey);
  useLayoutEffect(() => {
    if (measured.current === listKey) return;
    measured.current = listKey;
    const item = list.current?.querySelector('[data-active]');
    setBelow(item && item.getBoundingClientRect().top > visibleBottom() ? current : '');
  }, [listKey, current]);
  useEffect(() => {
    if (complete) return;
    const timer = setTimeout(() => grow(n => Math.min(show.length, n + growStep)), 0);
    return () => clearTimeout(timer);
  }, [complete, visibleCount, show.length]);
  const hasTask = !!task;
  const plannerItems = useMemo(
    () => (hasTask ? taskSources(weeks, materials) : []),
    [hasTask, weeks, materials]
  );
  useEffect(() => {
    if (complete && show.length > initialStep)
      return skipFarRows([...(list.current?.children ?? [])]);
  }, [complete, deferredQuery, deferredFilter, show.length]);
  const empty =
    !deferredQuery && deferredFilter === 'saved'
      ? 'Nothing saved yet. Use the bookmark beside a lecture.'
      : !deferredQuery && deferredFilter === 'docs'
        ? 'No transcripts for this course.'
        : 'Nothing matches that.';
  if (!rows.length)
    return (
      <>
        <p className="none">No lectures yet.</p>
        {weeks.length > 0 && (
          <div className="acts">
            <Go className="btn quiet" href={'/courses/' + code}>
              Open practice
            </Go>
          </div>
        )}
      </>
    );
  return (
    <>
      <div className="tools">
        <Search
          label="Search lectures"
          value={query}
          change={text => {
            search(text);
            keep(code, text, filter);
          }}
        />
        <Segments
          label="Lectures"
          options={[
            ['all', 'All'],
            ['docs', 'Transcripts'],
            ['saved', 'Saved'],
          ]}
          value={filter}
          choose={next => {
            choose(next);
            keep(code, query, next);
          }}
        />
        <span role="status" className="sr">
          {(deferredQuery || deferredFilter !== 'all') &&
            (show.length ? many(show.length, 'result') : empty)}
        </span>
      </div>
      <div className="held-lecture">
        {showResume && resumeRow && (
          <button
            type="button"
            className="resume"
            onClick={() => {
              const open = list.current?.querySelector('[data-active]');
              if (open) return reveal(open);
              scrollTarget.current = resumeRow.item.id;
              grow(rows.length);
              play(resumeRow.item.id);
            }}
          >
            <span className="t">
              <b>{resumeRow.title}</b>
              <span>{resumeRow.number ? 'Lecture ' + resumeRow.number : 'Last watched'}</span>
            </span>
            <span className="cont">Continue</span>
          </button>
        )}
      </div>
      {show.length ? (
        <ul className="rows media" ref={list}>
          {show.slice(0, visibleCount).map(({ row, doc }) => (
            <LectureRow
              key={row.item.id}
              code={code}
              row={row}
              doc={doc}
              active={row === active}
              bookmarked={
                savedSet.has(row.item.id) || (!!row.transcript && savedSet.has(row.transcript.id))
              }
              onOpen={open}
              onPlan={add}
              onToggle={toggle}
            />
          ))}
        </ul>
      ) : (
        <p className="none">{empty}</p>
      )}
      {task && (
        <TaskSheet
          source={task}
          items={plannerItems}
          code={code}
          close={() => add('')}
          saved={() => say('Added to your planner')}
        />
      )}
      <Toast message={message} clear={() => say('')} />
    </>
  );
}
