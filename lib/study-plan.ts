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
