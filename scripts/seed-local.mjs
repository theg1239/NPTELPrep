import { execFileSync } from 'node:child_process';
import { catalog, courses } from '../tests/fixtures.ts';
import { CATALOG_KEY, courseKey } from '../lib/course-data.ts';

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
for (const course of courses) put(courseKey(course.code), course);
