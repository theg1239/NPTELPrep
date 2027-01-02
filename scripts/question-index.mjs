// Writes the files that let a pasted question be found: node scripts/question-index.mjs <data> <out>
// Upload everything under <out>/questions to the bucket, with questions/index.json last.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gradable, parseCatalog, parseCourse } from '../lib/validate.ts';
import { CATALOG_KEY, courseKey } from '../lib/course-data.ts';
import { INDEX_KEY, indexQuestions } from '../lib/question-index.ts';
import { earlierRuns, RUNS_KEY } from '../lib/swayam.ts';

const [, , directory, out] = process.argv;
if (!directory || !out) throw Error('Give the data directory and the output directory');
const read = key => JSON.parse(readFileSync(join(directory, key), 'utf8'));
const catalog = parseCatalog(read(CATALOG_KEY));
if (!catalog) throw Error('Invalid catalog');
const courses = catalog.courses
  .filter(c => c.weeks.length)
  .map(({ code }) => {
    const course = parseCourse(read(courseKey(code)));
    if (!course) throw Error('Invalid course ' + code);
    const assignments = course.assignments.map(a => ({
      ...a,
      questions: a.questions.filter(gradable),
    }));
    return { ...course, assignments };
  });
const files = indexQuestions(courses, contents =>
  createHash('sha256').update(contents).digest('hex').slice(0, 12)
);
files.set(RUNS_KEY, JSON.stringify(earlierRuns(courses)));
for (const [key, text] of files) {
  const path = join(out, key);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
const { questions, version } = JSON.parse(files.get(INDEX_KEY));
console.log(questions + ' questions in ' + courses.length + ' courses, version ' + version);
