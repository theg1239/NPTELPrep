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

export function loadTasks(courseCode: string): StudyTask[] {
  const saved = readStorage('studyPlan_' + courseCode);
  if (!record(saved) || !Array.isArray(saved['tasks'])) return [];
  return saved['tasks'].filter(
    (task: unknown): task is StudyTask =>
      record(task) &&
      typeof task['id'] === 'string' &&
      typeof task['materialId'] === 'string' &&
      typeof task['title'] === 'string' &&
      typeof task['completed'] === 'boolean' &&
      typeof task['notes'] === 'string' &&
      typeof task['dueDate'] === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(task['dueDate']) &&
      Number.isFinite(Date.parse(task['dueDate']))
  );
}

export function saveTasks(courseCode: string, tasks: StudyTask[]) {
  saveStorage('studyPlan_' + courseCode, {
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
