import assert from 'node:assert/strict';

const origin = 'http://127.0.0.1:' + (process.argv[2] || 4173);
const course = '/courses/106106126';
const checks = [
  ['/', 'Practise past NPTEL assignments'],
  ['/about', 'Streamline'],
  ['/courses', 'All courses'],
  ['/semester', 'NPTEL courses in January 2027'],
  ['/subjects/computer-science', 'Computer Science'],
  ['/subjects/no-such-subject', '', 404],
  [course, 'Make a quiz'],
  [course + '/week/1', 'first in, first out'],
  [course + '/week/2', 'How many bits'],
  [course + '/week/99', '', 404],
  [course + '/week/0x1', '', 404],
  [course + '/week/1/answers', 'first in, first out'],
  [course + '/week/99/answers', '', 404],
  [course + '/flashcards?week=2', 'How many bits'],
  [course + '/flashcards?week=1&week=2', '', 404],
  [course + '/quiz', 'first in, first out'],
  [course + '/quiz?weeks=2&style=exam', 'How many bits'],
  [course + '/quiz?review=2-1', 'How many bits'],
  [course + '/lectures', 'Introduction to programming'],
  [course + '/lectures?material=transcript-1', 'lecture.pdf'],
  [course + '/study-planner', 'Add a task'],
  [course + '/discussions', 'No posts here yet'],
  ['/courses/106106127', 'No questions yet'],
  ['/courses/106106127/lectures', 'Reading list'],
  ['/sitemap.xml', 'https://nptelprep.in/courses/'],
  ['/robots.txt', 'sitemap.xml'],
  [course + '/quiz/bogus', '', 404],
  ['/courses/999999999', '', 404],
  ['/courses/invalid', '', 404],
  ['/no-such-page', 'Page not found', 404],
  ['/courses/999999999/materials/no-such-material', '', 404],
  ['/api/auth/session', '{}'],
  ['/api/auth/providers', '{}'],
];
const errors = [];
for (const [old, target] of [
  ['/materials', '/lectures'],
  ['/videos', '/lectures'],
  ['/materials/no-such-material', '/lectures'],
  ['/materials/old%20file.pdf', '/lectures'],
  ['/materials/transcript-1', '/lectures?material=transcript-1'],
  ['/quiz/practice', '/quiz?count=all'],
  ['/quiz/timed', '/quiz?style=exam&count=50'],
  ['/quiz/quick', '/quiz?style=exam&count=10'],
  ['/quiz/progress', ''],
  ['/quiz/progress?review=2-1', '/quiz?review=2-1'],
  ['/quiz/weekly?weeks=2', '/week/2'],
  ['/quiz/weekly', '/quiz?count=all'],
]) {
  const response = await fetch(origin + course + old, { redirect: 'manual' });
  assert.equal(response.status, 308, old);
  assert.equal(response.headers.get('location'), course + target);
}

await Promise.all(
  checks.map(async ([path, marker, status = 200]) => {
    const response = await fetch(origin + path);
    const body = await response.text();
    const cache = response.headers.get('cache-control');
    if (status === 404) {
      assert.match(body, /name="viewport"/);
      assert.match(body, /href="\/"/);
    }
    if (path === course + '/week/1') assert.ok(!body.includes('How many bits'));
    if (path === '/sitemap.xml') {
      assert.doesNotMatch(body, /\/(materials|videos)</);
      assert.ok(body.includes(course + '/week/2'));
    }
    if (path === course + '/discussions') assert.doesNotMatch(body, />New post<|>Reply</);
    const expectedPrivate =
      path.includes('?') ||
      path.endsWith('/quiz') ||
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
