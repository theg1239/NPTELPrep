import { execFileSync } from 'node:child_process';
import { catalog, courses, semester, updated } from '../tests/fixtures.ts';
import { CATALOG_KEY, courseKey, SEMESTER_KEY, UPDATED_KEY } from '../lib/course-data.ts';

function put(key, data) {
  execFileSync(
    'node_modules/.bin/cf',
    [
      'r2',
      'objects',
      'put',
      key,
      '--local',
      '--mode',
      'preview',
      '--bucket-name',
      'nptelprep-data',
      '--body',
      JSON.stringify(data),
    ],
    { stdio: 'inherit' }
  );
}
put(CATALOG_KEY, catalog);
put(SEMESTER_KEY, semester);
put(UPDATED_KEY, updated);
for (const course of courses) put(courseKey(course.code), course);
