'use client';
import { useState, useLayoutEffect, useMemo } from 'react';
import { loadBookmarks, saveBookmarks } from '@/lib/storage';
import { lectures, taskSources, videoEmbed, videoId } from '@/lib/materials';
import type { Material } from '@/lib/course-data';
import { Icon } from '@/components/icon';
import { Search, Segments, Action } from '@/components/controls';
import { TaskSheet, type TaskSource } from '@/components/tasks';
import { Toast } from '@/components/sheet';

type Row = ReturnType<typeof lectures>[number];
function Player({ row }: { row: Row }) {
  const { item, title, number, transcript } = row;
  const doc = item.type === 'video' ? transcript : item;
  return (
    <div className="player">
      {item.type === 'video' &&
        (videoId(item.url) ? (
          <iframe src={videoEmbed(item.url)} title={title} allowFullScreen />
        ) : (
          <video key={item.id} controls preload="metadata" src={item.url} />
        ))}
      <div className="ph">
        <b>
          {number && number + '. '}
          {title}
        </b>
        {doc && (
          <div className="languages">
            {doc.links.map(({ url, language }, i) => (
              <a key={url + i} href={url} target="_blank" rel="noopener">
                {doc.type === 'transcript' ? 'Transcript' : doc.type === 'book' ? 'Book' : 'Audio'}
                {doc.links.length > 1 ? ' · ' + (language || i + 1) : ''}
              </a>
            ))}
          </div>
        )}
      </div>
      {item.type === 'audio' &&
        item.links.map(link => (
          <audio key={link.url} aria-label={link.language} controls preload="none" src={link.url} />
        ))}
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
  useLayoutEffect(() => set(loadBookmarks(code, materials)), [code, materials]);
  const active = rows.find(r => r.item.id === current || r.transcript?.id === current);
  function bookmark(row: Row) {
    return saved.includes(row.item.id) || (!!row.transcript && saved.includes(row.transcript.id));
  }
  function toggle(row: Row) {
    const on = bookmark(row),
      next = on
        ? saved.filter(id => id !== row.item.id && id !== row.transcript?.id)
        : [...saved, row.item.id];
    saveBookmarks(code, next);
    set(next);
    say(on ? 'Removed from saved' : 'Saved');
  }
  const show = rows.filter(
    r =>
      (filter !== 'saved' || bookmark(r)) &&
      (filter !== 'docs' || r.item.type !== 'video' || r.transcript) &&
      [r.number, r.title, r.item.type].join(' ').toLowerCase().includes(query.toLowerCase().trim())
  );
  if (!rows.length) return <p className="none">No lectures yet.</p>;
  return (
    <>
      {active && <Player row={active} />}
      <div className="tools">
        <Search label="Search lectures" value={query} change={search} />
        <Segments
          label="Lectures"
          options={[
            ['all', 'All'],
            ['docs', 'Documents'],
            ['saved', 'Saved'],
          ]}
          value={filter}
          choose={choose}
        />
      </div>
      {show.length ? (
        <ul className="rows">
          {show.map(row => {
            const { item, title, number, transcript } = row,
              doc = filter === 'docs' && transcript ? transcript : item;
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
                      : (number ? 'Lecture ' + number : '') +
                        (doc.type === 'transcript'
                          ? ' transcript'
                          : doc.type === 'audio'
                            ? ' audio'
                            : '')}
                  </small>
                </span>
              </>
            );
            const file =
              !video && doc.type !== 'audio' && doc.links.length === 1 ? doc.links[0] : undefined;
            return (
              <li className="row" key={item.id}>
                {file ? (
                  <a href={file.url} target="_blank" rel="noopener">
                    {text}
                  </a>
                ) : (
                  <button
                    onClick={() => {
                      play(item.id);
                      window.scrollTo(0, 0);
                    }}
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
                    <button
                      className="mini"
                      onClick={() => {
                        play(item.id);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Transcript
                    </button>
                  ))}
                <Action
                  name="calendar"
                  label="Add to planner"
                  click={() => add({ id: item.id, title })}
                />
                <Action
                  name="bookmark"
                  label={bookmark(row) ? 'Remove from saved' : 'Save'}
                  pressed={bookmark(row)}
                  click={() => toggle(row)}
                />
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
