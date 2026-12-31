import { readStorage, saveStorage } from './storage';
import { record } from './validate';
export type StudyTask = {
  id: string;
  materialId: string;
  title: string;
  completed: boolean;
  dueDate: string;
  notes: string;
};

export function calendarDate(raw: string) {
  const date = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}(?:T.+)?$/.test(raw) || !Number.isFinite(Date.parse(raw))) return;
  if (new Date(date).toISOString().slice(0, 10) === date) return date;
}

/** The year is left out only while it is the current one. */
export function dueLabel(date: string, today: string) {
  return new Date(date + 'T12:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(date.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
  });
}

export function localDay(now = new Date(), offset = 0) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const y = date.getFullYear(),
    m = String(date.getMonth() + 1).padStart(2, '0'),
    d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Milliseconds until the next local midnight, with a short buffer so the date has rolled over. */
export function msUntilMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1000, next.getTime() - now.getTime() + 500);
}

export function loadTasks(courseCode: string): StudyTask[] {
  const saved = readStorage('studyPlan_' + courseCode);
  if (!record(saved) || !Array.isArray(saved['tasks'])) return [];
  return saved['tasks'].flatMap((task: unknown): StudyTask[] => {
    if (!record(task)) return [];
    const { id, materialId, title, completed, notes, dueDate } = task;
    if (
      typeof id !== 'string' ||
      typeof materialId !== 'string' ||
      typeof title !== 'string' ||
      typeof completed !== 'boolean' ||
      typeof notes !== 'string'
    )
      return [];
    const raw = typeof dueDate === 'string' ? dueDate : '';
    return [{ id, materialId, title, completed, notes, dueDate: calendarDate(raw) ?? raw }];
  });
}

export function saveTasks(courseCode: string, tasks: StudyTask[]) {
  return saveStorage('studyPlan_' + courseCode, {
    courseCode,
    tasks,
    lastUpdated: new Date().toISOString(),
  });
}

export function summarizeTasks(tasks: StudyTask[]) {
  const upcomingTasks = tasks
    .filter(task => !task.completed)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const completedTasks = tasks
    .filter(task => task.completed)
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const progressPercentage = tasks.length
    ? Math.round((completedTasks.length / tasks.length) * 100)
    : 0;
  return { upcomingTasks, completedTasks, progressPercentage };
}
