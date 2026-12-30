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
  if (!summary.weeks.length) continue;
  const course = parseCourse(read(courseKey(summary.code)));
  if (!course || course.code !== summary.code) throw Error('Invalid course ' + summary.code);
  summary.weeks = course.weeks;
}
process.stdout.write(JSON.stringify({ ...catalog, playableWeeks: true }));
