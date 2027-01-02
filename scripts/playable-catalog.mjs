import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCatalog, parseCourse, thinWeeks } from '../lib/validate.ts';
import { CATALOG_KEY, courseKey, SEMESTER_KEY } from '../lib/course-data.ts';

const [, , directory, enrolmentFile, searchedFile] = process.argv;
// Maps course codes to the enrolments NPTEL shows on its course list.
const enrolments = enrolmentFile && JSON.parse(readFileSync(enrolmentFile, 'utf8'));
// The codes of courses that people have come to from a search.
const searched = searchedFile && new Set(JSON.parse(readFileSync(searchedFile, 'utf8')));
function read(key) {
  return JSON.parse(readFileSync(join(directory, key), 'utf8'));
}
const running = new Set(searched && read(SEMESTER_KEY).courses.map(run => run.code));
const input = read(CATALOG_KEY);
const catalog = parseCatalog(input);
if (!catalog || catalog.courses.length !== input.courses.length) throw Error('Invalid catalog');
for (const summary of catalog.courses) {
  delete summary.thinWeeks;
  delete summary.unsearched;
  if (enrolments) summary.popularity = Math.max(0, enrolments[summary.code] ?? 0);
  if (!summary.weeks.length) {
    summary.questionCount = 0;
    if (searched && !searched.has(summary.code) && !running.has(summary.code))
      summary.unsearched = true;
    continue;
  }
  const course = parseCourse(read(courseKey(summary.code)));
  if (!course || course.code !== summary.code) throw Error('Invalid course ' + summary.code);
  summary.weeks = course.weeks;
  const thin = thinWeeks(course);
  if (thin.length) summary.thinWeeks = thin;
  summary.questionCount = course.questionCount;
}
catalog.totals.questions = catalog.courses.reduce((sum, c) => sum + c.questionCount, 0);
catalog.totals.assignments = catalog.courses.reduce((sum, c) => sum + c.weeks.length, 0);
process.stdout.write(JSON.stringify({ ...catalog, playableWeeks: true }));
