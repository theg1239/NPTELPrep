import type { CourseDocument, Former, Question } from './course-data';
import { copied } from './question-index';
import { sameVersion, versionLength } from './question-version';
import { weekQuestions } from './quiz';
import { inOrder, tidy } from './tidy-question';

type Asked = Question & { week: number; version: string };

/** A formula and the plain text it was read as before come out alike. Its signs and digits count. */
function plainly(text: string) {
  return copied(text.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1/$2'))
    .normalize('NFKD')
    .replace(/&|[^\p{L}\p{N}\p{S}*/'-]+/gu, '');
}
const letters = (text: string) => plainly(text).replace(/[^\p{L}\p{N}]+/gu, '');
const digits = (text: string) => text.replace(/\P{N}+/gu, '');

function pairs(text: string) {
  const counts = new Map<string, number>();
  for (let i = 0; i + 1 < text.length; i++) {
    const pair = text.slice(i, i + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return counts;
}
/** From 0 for nothing in common to 1 for the same. */
function likeness(a: string, b: string) {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const other = pairs(b);
  let shared = 0;
  for (const [pair, n] of pairs(a)) shared += Math.min(n, other.get(pair) ?? 0);
  return (2 * shared) / (a.length + b.length - 2);
}

function read(question: Asked) {
  const { text, ...q } = inOrder(tidy(question));
  const options =
    q.kind === 'choice' ? q.options.map(o => plainly(o.text) || (o.figure?.key ?? o.text)) : [];
  const own = text.split(/\bThis question:/i).at(-1) ?? text;
  return {
    question,
    options,
    drawn: q.kind === 'choice' && q.options.some(o => !o.text),
    own: letters(own),
    whole: letters(text),
    // A scan can hold the options, or the statements they name, in the text as well.
    all: letters([text, ...(q.kind === 'choice' ? q.options.map(o => o.text) : [])].join(' ')),
  };
}
type Read = ReturnType<typeof read>;

function asksTheSame(a: Read, b: Read) {
  const [short = '', long = ''] = [a.own, b.own].sort((x, y) => x.length - y.length);
  return Math.max(
    likeness(a.own, b.own),
    likeness(a.whole, b.whole),
    likeness(a.whole, b.all),
    likeness(a.all, b.whole),
    // A correction often puts the words a question needs in front of it.
    short.length >= 20 && long.endsWith(short) ? 1 : 0
  );
}

/** Where each of the old options is now, or -1 for one that is not clearly among the new ones. */
function places(before: string[], now: string[], drawn: boolean) {
  const like = before.map(a => now.map(b => (digits(a) === digits(b) ? likeness(a, b) : 0)));
  const score = (i: number, j: number) => like[i]?.[j] ?? 0;
  const found = before.map((_, i) => {
    const best = now.reduce((top, _, k) => (score(i, k) > score(i, top) ? k : top), 0);
    const rival =
      now.some((_, k) => k !== best && score(i, k) >= score(i, best)) ||
      before.some((_, k) => k !== i && score(k, best) >= score(i, best));
    return score(i, best) >= 0.6 && !rival ? best : -1;
  });
  const numbers = before.map(digits);
  const counted = new Set(numbers).size > 1 && numbers.every((n, i) => n === digits(now[i] ?? ''));
  // One that was misread as a whole is still in its place when the others are in theirs.
  const still =
    before.length === now.length &&
    found.every((j, i) => j < 0 || j === i) &&
    (counted || found.some(j => j >= 0));
  return found.map((j, i) => {
    const [a = '', b = ''] = [before[i], now[i]];
    const words = Math.max(a.length, b.length) > 8 && !drawn;
    const fits = digits(a) === digits(b) || drawn;
    return j < 0 && still && fits && (!words || score(i, i) >= 0.3) ? i : j;
  });
}

const gone = '-';
/** One sign for each option: its place now, or `-` when it is gone. Nothing when all are in place. */
function written(found: number[]) {
  return found.every((j, i) => j === i)
    ? ''
    : found.map(j => (j < 0 ? gone : j.toString(36))).join('');
}
/** Words of the question can have become options of their own, which leaves its version as it was. */
function shifted(from: Asked, to: Asked) {
  const options = (q: Asked) => q.version.slice(versionLength / 2);
  if (from.kind === 'text' || options(from) === options(to)) return '';
  return written(places(read(from).options, read(to).options, false));
}
/** Where the options went in two steps. */
function onwards(first: string, then: string) {
  if (!first || !then) return first || then;
  return Array.from(first, place =>
    place === gone ? gone : (then[parseInt(place, 36)] ?? gone)
  ).join('');
}

function asked(course: CourseDocument): Asked[] {
  return course.weeks.flatMap(week =>
    weekQuestions(course.assignments, week).map(q => ({ ...q, week }))
  );
}

/** The questions that were given other options, or other words and options, with their old version. */
function rewritten(before: Asked[], now: Asked[]) {
  const same = (a: Asked, b: Asked) => sameVersion(a.version, b.version);
  const old = before.filter(a => !now.some(b => same(a, b))).map(read),
    fresh = now.filter(b => !before.some(a => same(a, b))).map(read);
  const table = old.map(a =>
    fresh.map(b => {
      const words = asksTheSame(a, b),
        found = places(a.options, b.options, a.drawn || b.drawn),
        kept = found.filter(j => j >= 0).length / (found.length || 1);
      const { week, number, kind } = a.question;
      // The same few words can ask about something else, which the options then show.
      const sure =
        words >= 0.8 && (kind !== 'choice' || kept >= 0.5 || (words >= 0.9 && b.own.length >= 40));
      const near = b.question.week === week ? (b.question.number === number ? 0.2 : 0.1) : 0;
      return { a, b, found, rank: sure ? words + kept + near : 0 };
    })
  );
  return table.flatMap((row, i) =>
    row.flatMap(({ a, b, found, rank }, j) => {
      if (!rank) return [];
      const rival =
        row.some((other, k) => k !== j && other.rank >= rank) ||
        table.some((other, k) => k !== i && (other[j]?.rank ?? 0) >= rank);
      return rival ? [] : [{ from: a.question, to: b.question, moved: written(found) }];
    })
  );
}

/**
 * The record for a release, from the course as it was in earlier ones. What `known` says about a
 * question is carried along to its new version.
 */
export function recordFormer(
  earlier: CourseDocument[],
  course: CourseDocument,
  known: Former = {}
) {
  const now = asked(course),
    lists = new Map(now.map(q => [q, new Map<string, string>()]));
  function add(to: Asked, was: string, moved = '') {
    const version = was.slice(0, versionLength),
      list = lists.get(to);
    const places = onwards(was.slice(versionLength), moved);
    if (!list || list.has(version) || (!places && sameVersion(version, to.version))) return;
    list.set(version, places);
  }
  const before = (q: Asked) => known[q.week]?.[q.version] ?? [];
  for (const q of now) for (const was of before(q)) add(q, was);
  for (const old of earlier.map(asked)) {
    const kept = old.flatMap(from => {
      const same = now.filter(q => sameVersion(from.version, q.version)),
        to = same.find(q => q.week === from.week) ?? same[0];
      return to ? [{ from, to, moved: shifted(from, to) }] : [];
    });
    for (const { from, to, moved } of [...kept, ...rewritten(old, now)]) {
      add(to, from.version, moved);
      for (const was of before(from)) add(to, was, moved);
    }
  }
  const result: Former = {};
  for (const [{ week, version }, list] of lists)
    if (list.size) (result[week] ??= {})[version] = Array.from(list, parts => parts.join(''));
  return result;
}
