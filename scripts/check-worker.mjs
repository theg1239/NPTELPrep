import assert from 'node:assert/strict';

const origin = 'http://127.0.0.1:' + (process.argv[2] || 4173);
const course = '/courses/106106126';
const checks = [
  ['/', 'Explore Courses'],
  ['/about', 'Course Catalog'],
  ['/courses', 'Programming and Data Structures'],
  [course, 'Quiz Options'],
  [course + '/practice', 'first in, first out'],
  [course + '/practice?week=2', 'How many bits'],
  ...['practice', 'progress', 'quick', 'timed', 'weekly'].map(type => [
    course + '/quiz/' + type,
    'first in, first out',
  ]),
  [course + '/quiz/weekly?weeks=2', 'How many bits'],
  [course + '/quiz/progress?review=2-1', 'How many bits'],
  [course + '/materials', 'Introduction transcript'],
  [course + '/materials/transcript-1', 'lecture.pdf'],
  [course + '/videos', 'Introduction to programming'],
  [course + '/study-planner', 'Study Planner'],
  [course + '/discussions', 'No discussions found'],
  ['/courses/106106127', 'Introduction to Algorithms'],
  ['/courses/106106127/materials', 'Reading list'],
  ['/sitemap.xml', 'https://nptelprep.in' + course],
  ['/robots.txt', 'sitemap.xml'],
  [course + '/quiz/bogus', '', 404],
  [course + '/practice?week=99', '', 404],
  ['/courses/999999999', '', 404],
  ['/courses/invalid', '', 404],
  [course + '/materials/no-such-material', '', 404],
  ['/api/auth/session', '{}'],
  ['/api/auth/providers', '{}'],
];
const errors = [];
await Promise.all(
  checks.map(async ([path, marker, status = 200]) => {
    const response = await fetch(origin + path);
    const body = await response.text();
    const cache = response.headers.get('cache-control');
    const expectedPrivate =
      path.includes('?') ||
      path.endsWith('/quick') ||
      path.endsWith('/timed') ||
      path.includes('discussions') ||
      path.startsWith('/api/') ||
      status !== 200;
    console.log(response.status, path, cache, body.includes(marker) ? 'ok' : 'missing ' + marker);
    if (
      response.status !== status ||
      !body.includes(marker) ||
      !cache?.includes(expectedPrivate ? 'no-store' : 'public')
    )
      errors.push(path);
  })
);
for (const headers of [
  { cookie: '__Secure-next-auth.session-token=example' },
  { authorization: 'example' },
  { RSC: '1' },
]) {
  const response = await fetch(origin + course, { headers });
  assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  await response.text();
}
assert.deepEqual(errors, []);

const returning = await fetch(origin + course, { headers: { cookie: '_ga=analytics' } });
assert.match(returning.headers.get('cache-control') ?? '', /public/);
await returning.text();
