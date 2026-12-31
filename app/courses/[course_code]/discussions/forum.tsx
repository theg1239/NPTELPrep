'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createPost,
  createReply,
  togglePostLike,
  toggleReplyLike,
  deletePost,
  deleteReply,
  updatePost,
} from '@/lib/actions/discussions';
import { Field, Action, Search } from '@/components/controls';
import { Sheet, Toast, value } from '@/components/sheet';
import { Icon } from '@/components/icon';
import { many } from '@/lib/catalog';
type Entry = {
  id: string;
  by: string;
  own: boolean;
  edit: boolean;
  when: string;
  content: string;
  likes: number;
  liked: boolean;
};
type Post = Entry & { title: string; tags: string[]; week: number | null; replies: Entry[] };
export function Forum({
  code,
  weeks,
  posts,
  signed,
  enabled,
}: {
  code: string;
  weeks: number[];
  posts: Post[];
  signed: boolean;
  enabled: boolean;
}) {
  const [query, search] = useState(''),
    [week, select] = useState(''),
    [filter, choose] = useState('recent');
  const [open, expand] = useState(''),
    [editing, edit] = useState<Post | 'new'>(),
    [remove, confirm] = useState<Post>();
  const [message, say] = useState('');
  const router = useRouter();
  const list = posts.filter(
    p =>
      (!week || String(p.week) === week) &&
      (filter !== 'mine' || p.own) &&
      (filter !== 'open' || !p.replies.length) &&
      [p.title, p.content, ...p.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  );
  if (filter === 'popular') list.sort((a, b) => b.likes - a.likes);
  async function run(action: Promise<unknown>) {
    try {
      await action;
      router.refresh();
      return true;
    } catch {
      say('Could not save. Try again.');
      return false;
    }
  }
  function likes(p: Entry, reply = false) {
    return signed ? (
      <button
        className={'pb ' + (p.liked ? 'on' : '')}
        aria-pressed={p.liked}
        onClick={() => run((reply ? toggleReplyLike : togglePostLike)(p.id, code))}
      >
        <Icon name="like" />
        {p.likes}
        <span className="sr">{p.likes === 1 ? ' like' : ' likes'}</span>
      </button>
    ) : null;
  }
  const closed = !signed && !enabled && 'New posts are off for now.';
  const existing = editing === 'new' ? undefined : editing;
  return (
    <>
      {(posts.length > 0 || signed || enabled) && (
        <div className="tools">
          {posts.length > 0 && <Search label="Search posts" value={query} change={search} />}
          {signed ? (
            <button className="btn" onClick={() => edit('new')}>
              New post
            </button>
          ) : enabled ? (
            <a
              className="btn"
              href={'/api/auth/signin?callbackUrl=/courses/' + code + '/discussions'}
            >
              Sign in
            </a>
          ) : null}
        </div>
      )}
      {posts.length > 0 && (
        <div className="tools">
          <label className="sel">
            <span className="sr">Show</span>
            <select value={filter} onChange={e => choose(e.target.value)}>
              <option value="recent">Newest</option>
              <option value="popular">Most liked</option>
              <option value="open">No replies</option>
              {signed && <option value="mine">My posts</option>}
            </select>
          </label>
          {weeks.length > 0 && (
            <label className="sel">
              <span className="sr">Week</span>
              <select value={week} onChange={e => select(e.target.value)}>
                <option value="">Every week</option>
                {weeks.map(w => (
                  <option key={w} value={w}>
                    Week {w}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <span role="status" className="sr">
        {(query || week || filter !== 'recent') &&
          (list.length ? many(list.length, 'post') : 'Nothing matches that.')}
      </span>
      {(!list.length || closed) && (
        <p className="none">
          {[!list.length && (posts.length ? 'Nothing matches that.' : 'No posts yet.'), closed]
            .filter(Boolean)
            .join(' ')}
        </p>
      )}
      {list.map(p => (
        <article className="post" key={p.id}>
          <h3>{p.title}</h3>
          <p>{p.content}</p>
          <p className="by">
            {p.by}, {p.when}
            {p.week !== null && '. Week ' + p.week}
            {p.tags.length > 0 && '. ' + p.tags.map(t => '#' + t).join(' ')}
          </p>
          <div className="pa">
            {likes(p)}
            <button
              className="pb"
              aria-expanded={open === p.id}
              onClick={() => expand(open === p.id ? '' : p.id)}
            >
              <Icon name="chat" />
              {p.replies.length}
              <span className="sr">{p.replies.length === 1 ? ' reply' : ' replies'}</span>
            </button>
            <span className="gap" />
            {p.edit && (
              <>
                <Action name="edit" label="Edit" click={() => edit(p)} />
                <Action name="bin" label="Delete" click={() => confirm(p)} />
              </>
            )}
          </div>
          {open === p.id && (
            <div className="re">
              {p.replies.map(r => (
                <div className="r" key={r.id}>
                  <p>{r.content}</p>
                  <p className="by">
                    {r.by}, {r.when}
                  </p>
                  {likes(r, true)}
                  {r.edit && (
                    <Action
                      name="bin"
                      label="Delete reply"
                      click={() => run(deleteReply(r.id, code))}
                    />
                  )}
                </div>
              ))}
              {signed && (
                <form
                  className="rw"
                  onSubmit={async e => {
                    e.preventDefault();
                    const form = e.currentTarget,
                      content = value(new FormData(form), 'reply');
                    if (
                      content &&
                      (await run(createReply({ postId: p.id, courseCode: code, content })))
                    )
                      form.reset();
                  }}
                >
                  <input
                    name="reply"
                    placeholder="Write a reply"
                    aria-label="Your reply"
                    maxLength={20000}
                    required
                  />
                  <button className="btn">Reply</button>
                </form>
              )}
            </div>
          )}
        </article>
      ))}
      {editing && (
        <Sheet
          title={existing ? 'Edit post' : 'New post'}
          submit={existing ? 'Save' : 'Post'}
          busyText={existing ? 'Saving…' : 'Posting…'}
          close={() => edit(undefined)}
          onSubmit={async data => {
            const title = value(data, 'title'),
              content = value(data, 'body'),
              w = value(data, 'week');
            if (!title || !content) return 'Add a title and some details.';
            const fields = { title, content, courseCode: code };
            if (existing) await updatePost({ ...fields, postId: existing.id });
            else
              await createPost({
                ...fields,
                weekNumber: w ? Number(w) : null,
                tags: value(data, 'tags')
                  .split(',')
                  .map(t => t.trim())
                  .filter(Boolean),
              });
            router.refresh();
          }}
        >
          <Field label="Title">
            <input name="title" maxLength={20000} defaultValue={existing?.title} />
          </Field>
          <Field label="Details">
            <textarea name="body" rows={4} maxLength={20000} defaultValue={existing?.content} />
          </Field>
          {!existing && (
            <div className="two">
              <Field label="Week">
                <select name="week">
                  <option value="">Any</option>
                  {weeks.map(w => (
                    <option key={w} value={w}>
                      Week {w}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Tags">
                <input name="tags" placeholder="doubt, exam" />
              </Field>
            </div>
          )}
        </Sheet>
      )}
      {remove && (
        <Sheet
          title="Delete this post?"
          submit="Delete"
          busyText="Deleting…"
          close={() => confirm(undefined)}
          onSubmit={async () => {
            await deletePost(remove.id, code);
            router.refresh();
          }}
        >
          <p className="none">Its replies go too.</p>
        </Sheet>
      )}
      <Toast message={message} clear={() => say('')} />
    </>
  );
}
