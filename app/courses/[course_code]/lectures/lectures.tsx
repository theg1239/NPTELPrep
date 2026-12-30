'use client';
import { useState, useLayoutEffect, useMemo, useRef } from 'react';
import { loadBookmarks, saveBookmarks, watchStorage } from '@/lib/storage';
import { lectures, lectureMaterial, taskSources, videoEmbed, videoId } from '@/lib/materials';
import type { Material } from '@/lib/course-data';
import { Icon } from '@/components/icon';
import { Search, Segments, Action } from '@/components/controls';
import { TaskSheet, type TaskSource } from '@/components/tasks';
import { Toast } from '@/components/sheet';

type Row = ReturnType<typeof lectures>[number];
const kinds = { transcript: 'Transcript', book: 'Book', audio: 'Audio' };
/** Opens under its own row. */
function Player({ row, item }: { row: Row; item: Material }) {
  const { title, transcript } = row;
  const doc = item.type === 'video' ? transcript : item;
  return (
    <div className="player">
      {item.type === 'video' &&
        (videoId(item.url) ? (
          <iframe src={videoEmbed(item.url)} title={title} allowFullScreen />
        ) : (
          <video controls preload="metadata" src={item.url} />
        ))}
      {item.type === 'audio' &&
        item.links.map(link => (
          <audio key={link.url} aria-label={link.language} controls preload="none" src={link.url} />
        ))}
      {doc && (
        <p className="languages">
          {item.type === 'video' && doc.links.length > 1 && <span>Transcript</span>}
          {doc.links.map(({ url, language }, i) => (
            <a key={url + i} href={url} target="_blank" rel="noopener">
              {doc.links.length > 1 ? language || kinds[doc.type] + ' ' + (i + 1) : kinds[doc.type]}
            </a>
          ))}
        </p>
      )}
    </div>
  );
}
export function Lectures({
  code,
  weeks,
  materials,
  target,
}: {
  code: string;
  weeks: number[];
  materials: Material[];
  target: string;
}) {
  const rows = useMemo(() => lectures(materials), [materials]);
  const [current, play] = useState(target),
    [filter, choose] = useState<'all' | 'docs' | 'saved'>('all'),
    [query, search] = useState('');
  const [saved, set] = useState<string[]>([]),
    [task, add] = useState<TaskSource>(),
    [message, say] = useState('');
  const list = useRef<HTMLUListElement>(null),
    held = useRef<{ row: Element; top: number } | null>(null);
  useLayoutEffect(
    () => watchStorage('bookmarks_' + code, () => set(loadBookmarks(code, materials))),
    [code, materials]
  );
  // Opening one row closes another. When that one was above, this keeps the clicked row still.
  useLayoutEffect(() => {
    if (held.current)
      window.scrollBy(0, held.current.row.getBoundingClientRect().top - held.current.top);
    held.current = null;
  }, [current]);
  // A link to one lecture opens it, wherever it is in the list.
  useLayoutEffect(() => {
    if (target) list.current?.querySelector('[aria-expanded=true]')?.scrollIntoView();
  }, [target]);
  const active = rows.find(r => r.item.id === current || r.transcript?.id === current);
  function open(row: Row, button: Element) {
    held.current = { row: button, top: button.getBoundingClientRect().top };
    play(row === active ? '' : row.item.id);
  }
  function bookmark(row: Row) {
    return saved.includes(row.item.id) || (!!row.transcript && saved.includes(row.transcript.id));
  }
  function toggle(row: Row) {
    const latest = loadBookmarks(code, materials),
      on = bookmark(row),
      next = on
        ? latest.filter(id => id !== row.item.id && id !== row.transcript?.id)
        : [...new Set([...latest, row.item.id])];
    if (!saveBookmarks(code, next)) return say('Could not save the change on this device.');
    set(next);
    say(on ? 'Removed from saved' : 'Saved');
  }
  const show = rows.flatMap(row => {
    if (filter === 'saved' && !bookmark(row)) return [];
    const doc = lectureMaterial(row, query, filter === 'docs');
    return doc ? [{ row, doc }] : [];
  });
  if (!rows.length) return <p className="none">No lectures yet.</p>;
  return (
    <>
      <div className="tools">
        <Search label="Search lectures" value={query} change={search} />
        <Segments
          label="Lectures"
          options={[
            ['all', 'All'],
            ['docs', 'Transcripts'],
            ['saved', 'Saved'],
          ]}
          value={filter}
          choose={choose}
        />
      </div>
      {show.length ? (
        <ul className="rows media" ref={list}>
          {show.map(({ row, doc }) => {
            const { item, title, number, transcript } = row;
            const video = doc.type === 'video',
              book = doc.type === 'book';
            const text = (
              <>
                <Icon
                  name={video || doc.type === 'audio' ? 'play' : 'doc'}
                  color={book || row === active ? 'h1' : 'h0'}
                />
                <span className="t">
                  <b>{title}</b>
                  <small>
                    {book
                      ? 'All transcripts in one file'
                      : number
                        ? 'Lecture ' +
                          number +
                          (doc.type === 'transcript'
                            ? ' transcript'
                            : doc.type === 'audio'
                              ? ' audio'
                              : '')
                        : doc.type === 'transcript'
                          ? 'Transcript'
                          : doc.type === 'audio'
                            ? 'Audio'
                            : ''}
                  </small>
                </span>
              </>
            );
            const file =
              !video && doc.type !== 'audio' && doc.links.length === 1 ? doc.links[0] : undefined;
            return (
              <li key={item.id}>
                <div className="row">
                  {file ? (
                    <a href={file.url} target="_blank" rel="noopener">
                      {text}
                    </a>
                  ) : (
                    <button
                      aria-expanded={row === active}
                      onClick={e => open(row, e.currentTarget)}
                    >
                      {text}
                    </button>
                  )}
                  {video &&
                    transcript?.links[0] &&
                    (transcript.links.length === 1 ? (
                      <a
                        className="mini"
                        href={transcript.links[0].url}
                        target="_blank"
                        rel="noopener"
                      >
                        Transcript
                      </a>
                    ) : (
                      <button className="mini" onClick={e => open(row, e.currentTarget)}>
                        Transcript
                      </button>
                    ))}
                  <Action
                    name="calendar"
                    label={'Add ' + title + ' to planner'}
                    click={() => add({ id: item.id, title })}
                  />
                  <Action
                    name="bookmark"
                    label={bookmark(row) ? 'Remove ' + title + ' from saved' : 'Save ' + title}
                    pressed={bookmark(row)}
                    click={() => toggle(row)}
                  />
                </div>
                {row === active && !file && <Player row={row} item={doc} />}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="none">
          {!query && filter === 'saved'
            ? 'Nothing saved yet. Use the bookmark beside a lecture.'
            : 'Nothing matches that.'}
        </p>
      )}
      {task && (
        <TaskSheet
          source={task}
          items={taskSources(weeks, materials)}
          code={code}
          close={() => add(undefined)}
          saved={() => say('Added to your planner')}
        />
      )}
      <Toast message={message} clear={() => say('')} />
    </>
  );
}
