import type { CourseDocument } from './course-data';

/** The courses of earlier semesters by their SWAYAM code, `{ "noc25-mm02": "113108632" }`. */
export const RUNS_KEY = 'questions/runs.json';

const swayam = /(?:^|[^a-z\d])noc[-_ ]?(\d\d)[-_ ]?([a-z]{2})[-_ ]?(\d{1,3})(?!\d)/i;

/** "noc27-cs66" for noc27_cs66, NOC27CS66 or an address with either of them. */
export function swayamCode(text: string) {
  const [, year, department = '', number = ''] = swayam.exec(text) ?? [];
  return year && `noc${year}-${department.toLowerCase()}${number.padStart(2, '0')}`;
}

/** The SWAYAM codes that NPTEL wrote in the titles of assignments. */
export function earlierRuns(documents: CourseDocument[]) {
  const runs = new Map<string, string>();
  for (const { code, assignments } of documents)
    for (const { title } of assignments) {
      const run = swayamCode(title);
      if (run && !runs.has(run)) runs.set(run, code);
    }
  return Object.fromEntries(runs);
}
