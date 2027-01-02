import { people, searchCatalog, type Listing } from './catalog';
import { CATALOG_KEY, SEMESTER_KEY, type Run } from './course-data';
import { today } from './days';
import { inLatin } from './other-scripts';
import type { FoundQuestion } from './question-index';
import { runCredit } from './semester';
import { RUNS_KEY, swayamCode } from './swayam';
import { parseCatalog, parseSemester, record } from './validate';

const listed = (code: string): FoundQuestion => ({
  code,
  course: '',
  week: 0,
  number: 0,
  text: '',
});

/**
 * The courses that the browser's own list does not lead to: by SWAYAM code, by a name in another
 * script, or because they run this semester and are not on this site.
 */
export async function findCourses(
  query: string,
  read: (key: string) => Promise<unknown>
): Promise<FoundQuestion[]> {
  const semester = parseSemester(await read(SEMESTER_KEY)),
    run = swayamCode(query);
  const absent = ({ name, ...run }: Run): FoundQuestion => ({
    code: '',
    course: name,
    week: 0,
    number: 0,
    text: `${people(runCredit({ name, ...run }))} · Runs in ${semester?.name}, not here yet`,
  });
  if (run) {
    const now = semester?.courses.find(c => c.id === run),
      earlier = now ? undefined : await read(RUNS_KEY);
    const code = now?.code ?? (record(earlier) ? earlier[run] : undefined);
    if (typeof code === 'string') return [listed(code)];
    return now ? [absent(now)] : [];
  }
  const catalog = /[\u0900-\u0d7f]/.test(query) && parseCatalog(await read(CATALOG_KEY));
  if (catalog) {
    const reading = inLatin(query, catalog.courses);
    return reading === query
      ? []
      : searchCatalog(catalog.courses, reading)
          .slice(0, 20)
          .map(c => listed(c.code));
  }
  const runs = new Map<Listing, Run>();
  for (const run of semester?.courses ?? [])
    if (!run.code && run.exam >= today())
      runs.set(
        {
          code: '',
          name: run.name,
          ...runCredit(run),
          questionCount: 0,
          videoCount: 0,
          transcriptCount: 0,
          popularity: 0,
        },
        run
      );
  return searchCatalog([...runs.keys()], query)
    .slice(0, 3)
    .flatMap(c => runs.get(c) ?? [])
    .map(absent);
}
