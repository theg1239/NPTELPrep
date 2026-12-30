export const subjects = {
  '112': { name: 'Mechanical', color: 'h0' },
  '109': { name: 'Humanities', color: 'h1' },
  '106': { name: 'Computer Science', color: 'h2' },
  '108': { name: 'Electrical', color: 'h3' },
  '105': { name: 'Civil', color: 'h4' },
  '111': { name: 'Mathematics', color: 'h5' },
  '110': { name: 'Management', color: 'h1' },
  '103': { name: 'Chemical', color: 'h2' },
  '115': { name: 'Physics', color: 'h0' },
  '102': { name: 'Biotechnology', color: 'h4' },
  '104': { name: 'Chemistry', color: 'h5' },
  '113': { name: 'Metallurgy and Materials', color: 'h3' },
  '117': { name: 'Electronics', color: 'h0' },
  '127': { name: 'Mixed subjects', color: 'h1' },
  '101': { name: 'Aerospace', color: 'h2' },
  '124': { name: 'Architecture', color: 'h5' },
  '122': { name: 'First year', color: 'h0' },
  '126': { name: 'Agriculture', color: 'h4' },
  '107': { name: 'Design', color: 'h1' },
  '114': { name: 'Ocean', color: 'h2' },
  '128': { name: 'Special Series', color: 'h3' },
  '116': { name: 'Textile', color: 'h5' },
  '129': { name: 'Law', color: 'h0' },
  '130': { name: 'Economics', color: 'h4' },
  '121': { name: 'General', color: 'h2' },
  '123': { name: 'Mining', color: 'h3' },
  '118': { name: 'Nanotechnology', color: 'h2' },
  '120': { name: 'Environment', color: 'h4' },
  '119': { name: 'Atmospheric Science', color: 'h0' },
} as const;
export type Subject = keyof typeof subjects;
function known(prefix: string): prefix is Subject {
  return Object.hasOwn(subjects, prefix);
}
export function subjectOf(code: string) {
  const prefix = code.slice(0, 3);
  return known(prefix) ? prefix : undefined;
}
export function subjectCounts(courses: { code: string; questionCount: number }[]) {
  const counts = new Map<Subject, number>();
  for (const c of courses) {
    const key = subjectOf(c.code);
    if (key && c.questionCount) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}
