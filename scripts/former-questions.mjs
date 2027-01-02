// Writes which earlier question each one was, so that browsers find the answers they hold again:
// node scripts/former-questions.mjs <data> <data of an earlier release>...
// Run it on every release, with the data as it was before. It writes <data>/former/<code>.json.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';

// The site's own files leave out the endings of what they import.
registerHooks({
  resolve: (name, context, next) =>
    next(/^\.{1,2}\/[^.]+$/.test(name) ? name + '.ts' : name, context),
});
const { recordFormer } = await import('../lib/former.ts');
const { parseCourse, parseFormer } = await import('../lib/validate.ts');
const { courseKey, formerKey } = await import('../lib/course-data.ts');

const [, , data, ...earlier] = process.argv;
if (!data || !earlier.length) throw Error('Give the data directory and the one it replaces');
mkdirSync(join(data, 'former'), { recursive: true });
let courses = 0,
  questions = 0;
for (const file of readdirSync(join(data, 'courses'))) {
  const code = file.replace('.json', ''),
    now = readFileSync(join(data, courseKey(code)), 'utf8');
  const before = earlier
    .map(folder => join(folder, courseKey(code)))
    .flatMap(path => (existsSync(path) ? [readFileSync(path, 'utf8')] : []))
    .filter((text, i, all) => text !== now && all.indexOf(text) === i);
  const path = join(data, formerKey(code)),
    known = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  if (!before.length) continue;
  const course = parseCourse(JSON.parse(now));
  if (!course) throw Error('Invalid course ' + code);
  const former = recordFormer(
    before.flatMap(text => parseCourse(JSON.parse(text)) ?? []),
    course,
    (known && parseFormer(JSON.parse(known))) || {}
  );
  const text = JSON.stringify(former);
  if (text === (known ?? '{}')) continue;
  writeFileSync(path, text);
  courses++;
  questions += Object.values(former).reduce((n, week) => n + Object.keys(week).length, 0);
}
console.log('Earlier versions of ' + questions + ' questions in ' + courses + ' courses');
