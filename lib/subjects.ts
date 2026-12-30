export const subjects = {
  '112': { name: 'Mechanical', title: 'Mechanical Engineering', color: 'h0' },
  '109': { name: 'Humanities', title: 'Humanities and Social Sciences', color: 'h1' },
  '106': { name: 'Computer Science', title: 'Computer Science', color: 'h2' },
  '108': { name: 'Electrical', title: 'Electrical Engineering', color: 'h3' },
  '105': { name: 'Civil', title: 'Civil Engineering', color: 'h4' },
  '111': { name: 'Mathematics', title: 'Mathematics', color: 'h5' },
  '110': { name: 'Management', title: 'Management', color: 'h1' },
  '103': { name: 'Chemical', title: 'Chemical Engineering', color: 'h2' },
  '115': { name: 'Physics', title: 'Physics', color: 'h0' },
  '102': { name: 'Biotechnology', title: 'Biotechnology', color: 'h4' },
  '104': { name: 'Chemistry', title: 'Chemistry', color: 'h5' },
  '113': { name: 'Metallurgy and Materials', title: 'Metallurgy and Materials', color: 'h3' },
  '117': { name: 'Electronics', title: 'Electronics', color: 'h0' },
  '127': { name: 'Mixed subjects', title: 'Multidisciplinary', color: 'h1' },
  '101': { name: 'Aerospace', title: 'Aerospace Engineering', color: 'h2' },
  '124': { name: 'Architecture', title: 'Architecture', color: 'h5' },
  '122': { name: 'First year', title: 'First year', color: 'h0' },
  '126': { name: 'Agriculture', title: 'Agriculture', color: 'h4' },
  '107': { name: 'Design', title: 'Engineering Design', color: 'h1' },
  '114': { name: 'Ocean', title: 'Ocean Engineering', color: 'h2' },
  '128': { name: 'Special Series', title: 'Special Series', color: 'h3' },
  '116': { name: 'Textile', title: 'Textile Engineering', color: 'h5' },
  '129': { name: 'Law', title: 'Law', color: 'h0' },
  '130': { name: 'Economics', title: 'Economics', color: 'h4' },
  '121': { name: 'General', title: 'General', color: 'h2' },
  '123': { name: 'Mining', title: 'Mining Engineering', color: 'h3' },
  '118': { name: 'Nanotechnology', title: 'Nanotechnology', color: 'h2' },
  '120': { name: 'Environment', title: 'Environmental Science', color: 'h4' },
  '119': { name: 'Atmospheric Science', title: 'Atmospheric Science', color: 'h0' },
} as const;
export type Subject = keyof typeof subjects;
function known(prefix: string): prefix is Subject {
  return Object.hasOwn(subjects, prefix);
}
export function subjectOf(code: string) {
  const prefix = code.slice(0, 3);
  return known(prefix) ? prefix : undefined;
}
/** The page that lists a subject's courses. */
export function subjectPath(id: Subject) {
  return '/subjects/' + subjects[id].title.toLowerCase().replaceAll(' ', '-');
}
export function subjectFrom(slug: string) {
  return Object.keys(subjects)
    .filter(known)
    .find(id => subjectPath(id) === '/subjects/' + slug);
}
export function subjectCounts(courses: { code: string; questionCount: number }[]) {
  const counts = new Map<Subject, number>();
  for (const c of courses) {
    const key = subjectOf(c.code);
    if (key && c.questionCount) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}
