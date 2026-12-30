export type StudyTask = {
  id: string;
  materialId: string;
  title: string;
  completed: boolean;
  dueDate: string;
  notes: string;
};

export function loadTasks(courseCode: string): StudyTask[] {
  const saved = localStorage.getItem('studyPlan_' + courseCode);
  return saved ? (JSON.parse(saved).tasks ?? []) : [];
}

export function saveTasks(courseCode: string, tasks: StudyTask[]) {
  localStorage.setItem(
    'studyPlan_' + courseCode,
    JSON.stringify({ courseCode, tasks, lastUpdated: new Date().toISOString() })
  );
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
