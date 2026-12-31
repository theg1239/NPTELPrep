'use client';
import { useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Action, Field, Segments } from './controls';
import { Go } from './go';
import { Sheet, Toast, value } from './sheet';
import { watchStorage } from '@/lib/storage';
import { taskMaterial } from '@/lib/materials';
import { Mark } from './icon';
import {
  calendarDate,
  dueLabel,
  loadTasks,
  localDay,
  msUntilMidnight,
  saveTasks,
  type StudyTask,
} from '@/lib/study-plan';
export type TaskSource = { id: string; title: string };

export function taskHref(
  code: string,
  task: Pick<StudyTask, 'materialId' | 'title'>,
  sources: TaskSource[]
) {
  const materialId = taskMaterial(task, sources);
  if (!materialId) return;
  const week = /^week-(\d+)$/.exec(materialId)?.[1];
  if (week) return '/courses/' + code + '/week/' + week;
  return '/courses/' + code + '/lectures?material=' + encodeURIComponent(materialId);
}
export function TaskSheet({
  code,
  items,
  source,
  task,
  close,
  saved,
}: {
  code: string;
  items: TaskSource[];
  source?: string;
  task?: StudyTask | undefined;
  close: () => void;
  saved: () => void;
}) {
  const [title, set] = useState(task?.title ?? items.find(i => i.id === source)?.title ?? '');
  // A course can have hundreds of lectures, and the sheet must not wait for a menu that is closed.
  const listed = useDeferredValue(
    items,
    items.filter(i => i.id === source)
  );
  return (
    <Sheet
      title={task ? 'Edit task' : 'Add a task'}
      submit={task ? 'Save' : 'Add'}
      close={close}
      onSubmit={data => {
        const dueDate = value(data, 'due');
        if (!title.trim() || !dueDate) return 'Add a title and a date.';
        const list = loadTasks(code);
        const current = task && list.find(t => t.id === task.id);
        if (task && !current) return 'This task has been deleted.';
        const next = {
          id: task?.id ?? crypto.randomUUID(),
          title: title.trim(),
          dueDate,
          materialId: task?.materialId ?? value(data, 'from'),
          completed: current?.completed ?? false,
          notes: value(data, 'notes'),
        };
        const tasks = task ? list.map(t => (t.id === task.id ? next : t)) : [...list, next];
        if (!saveTasks(code, tasks)) return 'Could not save the task on this device.';
        saved();
      }}
    >
      {!task && (
        <Field label="Lecture or week">
          <select
            name="from"
            defaultValue={source ?? ''}
            onChange={e => {
              const next = items.find(i => i.id === e.target.value)?.title ?? '';
              // A title the student typed stays.
              set(now => (!now || items.some(i => i.title === now) ? next : now));
            }}
          >
            <option value="">Something else</option>
            {listed.map(item => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Title">
        <input name="title" value={title} onChange={e => set(e.target.value)} />
      </Field>
      <Field label="Due">
        <input
          type="date"
          name="due"
          min="2000-01-01"
          max="2999-12-31"
          defaultValue={task ? (calendarDate(task.dueDate) ?? '') : localDay(new Date(), 1)}
        />
      </Field>
      <Field label="Notes">
        <textarea name="notes" rows={2} defaultValue={task?.notes} />
      </Field>
    </Sheet>
  );
}
export function Planner({ code, items }: { code: string; items: TaskSource[] }) {
  const [loaded, set] = useState<StudyTask[]>(),
    [today, setToday] = useState(() => localDay()),
    [filter, choose] = useState<'todo' | 'done'>('todo'),
    [edit, open] = useState<StudyTask | 'add'>(),
    [message, say] = useState('');
  const listRef = useRef<HTMLUListElement>(null),
    addRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(
    () =>
      watchStorage('studyPlan_' + code, () => {
        set(loadTasks(code));
        setToday(localDay());
      }),
    [code]
  );
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      setToday(localDay());
      timer = setTimeout(tick, msUntilMidnight());
    }
    timer = setTimeout(tick, msUntilMidnight());
    return () => clearTimeout(timer);
  }, []);
  const tasks = loaded ?? [];
  function restoreFocus(index: number, selector: string) {
    requestAnimationFrame(() => {
      const rows = listRef.current?.querySelectorAll('li');
      const row = rows?.[Math.min(index, rows.length - 1)];
      const next = row?.querySelector<HTMLElement>(selector);
      (next ?? addRef.current)?.focus({ preventScroll: true });
    });
  }
  function update(list: StudyTask[], text: string) {
    if (!saveTasks(code, list)) {
      say('Could not save the change on this device.');
      return false;
    }
    set(list);
    say(text);
    return true;
  }
  const done = tasks.filter(t => t.completed).length,
    show = tasks
      .filter(t => t.completed === (filter === 'done'))
      .sort((a, b) => (filter === 'done' ? -1 : 1) * a.dueDate.localeCompare(b.dueDate));
  return (
    <>
      <div className="tools tasks-filter">
        <Segments
          label="Tasks"
          options={[
            ['todo', 'To do ' + (tasks.length - done)],
            ['done', 'Done ' + done],
          ]}
          value={filter}
          choose={choose}
        />
        <button ref={addRef} className="btn" onClick={() => open('add')}>
          Add a task
        </button>
      </div>
      {show.length ? (
        <ul className="rows tasks" ref={listRef}>
          {show.map((t, index) => {
            const date = calendarDate(t.dueDate);
            const late = !t.completed && date && date < today;
            const href = taskHref(code, t, items);
            const details = (
              <>
                <b>{t.title}</b>
                {t.notes && <small>{t.notes}</small>}
                <span className={'due ' + (late ? 'overdue' : '')}>
                  {late ? 'Overdue, ' : ''}
                  {date ? dueLabel(date, today) : 'Date unknown'}
                </span>
              </>
            );
            return (
              <li className="row" key={t.id}>
                <button
                  className={'tick ' + (t.completed ? 'on' : '')}
                  role="checkbox"
                  aria-checked={t.completed}
                  aria-label={'Done: ' + t.title}
                  onClick={() => {
                    if (
                      update(
                        loadTasks(code).map(x =>
                          x.id === t.id ? { ...x, completed: !t.completed } : x
                        ),
                        t.completed ? 'Back on your list' : 'Done'
                      )
                    )
                      restoreFocus(index, '.tick');
                  }}
                >
                  {t.completed && <Mark name="yes" />}
                </button>
                {href ? (
                  <Go className="t" href={href}>
                    {details}
                  </Go>
                ) : (
                  <span className="t">{details}</span>
                )}
                <Action name="edit" label={'Edit ' + t.title} click={() => open(t)} />
                <Action
                  name="bin"
                  label={'Delete ' + t.title}
                  click={() => {
                    if (
                      update(
                        loadTasks(code).filter(x => x.id !== t.id),
                        'Task deleted'
                      )
                    )
                      restoreFocus(index, 'button:last-child');
                  }}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        loaded && (
          <p className="none">
            {filter === 'done'
              ? 'Finished tasks show up here.'
              : done > 0
                ? 'All done.'
                : 'Nothing planned. Add a lecture or a week you want to finish.'}
          </p>
        )
      )}
      {edit && (
        <TaskSheet
          code={code}
          items={items}
          task={edit === 'add' ? undefined : edit}
          close={() => open(undefined)}
          saved={() => {
            set(loadTasks(code));
            say(edit === 'add' ? 'Added to your planner' : 'Saved');
          }}
        />
      )}
      <Toast message={message} clear={() => say('')} />
    </>
  );
}
