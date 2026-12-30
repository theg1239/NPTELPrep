import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCatalog, parseCourse } from '../lib/validate.ts';
import { CATALOG_KEY, courseKey } from '../lib/course-data.ts';

const directory = process.argv[2];
function read(key) {
  return JSON.parse(readFileSync(join(directory, key), 'utf8'));
}
const input = read(CATALOG_KEY);
const catalog = parseCatalog(input);
if (!catalog || catalog.courses.length !== input.courses.length) throw Error('Invalid catalog');
for (const summary of catalog.courses) {
  if (!summary.weeks.length) {
    summary.questionCount = 0;
    continue;
  }
  const course = parseCourse(read(courseKey(summary.code)));
  if (!course || course.code !== summary.code) throw Error('Invalid course ' + summary.code);
  summary.weeks = course.weeks;
  summary.questionCount = course.questionCount;
}
catalog.totals.questions = catalog.courses.reduce((sum, c) => sum + c.questionCount, 0);
catalog.totals.assignments = catalog.courses.reduce((sum, c) => sum + c.weeks.length, 0);
process.stdout.write(JSON.stringify({ ...catalog, playableWeeks: true }));
