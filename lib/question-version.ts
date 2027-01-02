import type { Question } from './course-data';
import { inOrder } from './tidy-question';

const half = 4;
export const versionLength = 2 * half;

function hash(text: string) {
  let value = 0;
  for (const letter of text)
    value = Math.imul(value ^ (letter.codePointAt(0) ?? 0), 0x01000193) + 1;
  return (value >>> 0).toString(36);
}

const short = (hashed: string) => hashed.slice(-half).padStart(half, '0');

/** The words and the options as they are. This alone was the version of an answer until 2027. */
export function wording(input: Question) {
  const question = inOrder(input);
  const parts = [question.kind, question.text || question.figures?.[0]?.key];
  if (question.kind === 'choice')
    parts.push(...question.options.map(option => option.text || option.figure?.key));
  return hash(
    parts
      .join('\n')
      .replace(/[\s$\\{}]+/g, '')
      .toLowerCase()
  );
}

/** Text without what makes no difference to a reader. */
export function plain(text: string) {
  return text
    .replace(/[‐‑‒–—−﹣－]/g, '-')
    .replace(/[\s$\\{}_]+|[.:;,?]+\s*$/g, '')
    .toLowerCase();
}

/** What an answer was picked from: the options in their order, or the answers that are accepted. */
function choices(input: Question) {
  const question = inOrder(input);
  if (question.kind === 'text') return JSON.stringify(question.answers);
  return question.options.map(({ text, figure }) => plain(text) || figure?.key || text).join('\n');
}

/** Corrections mostly put something in front of a question, so its last words tell it apart. */
function ending({ text }: Question) {
  const [own = ''] = text.split(/\bThis question:/i).slice(-1);
  return own
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase()
    .slice(-60);
}

const pictures = (q: Question) => (q.figures ?? []).map(figure => figure.key).join('\n');

const repeated = (all: string[], one: string) => all.indexOf(one) !== all.lastIndexOf(one);

/**
 * All questions of one week with their versions. An answer is saved with the version of its
 * question, which has two halves. The first changes with every word. The second stands for the
 * choices, so it stays the same when only the wording is corrected. True and False, numbers, and
 * choices that another question of the week has too say little, so they count with the last words.
 * Questions of one week can also have the same words and differ in their pictures, which then count.
 */
export function versioned<Q extends Question>(week: Q[]): (Q & { version: string })[] {
  const all = week.map(choices);
  const asked = week.map(q => {
    const own = choices(q);
    const vague = q.kind === 'text' || own.length < 12 || repeated(all, own);
    return vague ? own + '\n' + ending(q) : own;
  });
  const worded = week.map(wording);
  return week.map((q, i) => {
    const own = asked[i] ?? '',
      same = worded[i] ?? '';
    const words = repeated(worded, same) ? hash(same + '\n' + pictures(q)) : same;
    return { ...q, version: short(words) + short(repeated(asked, own) ? words : hash(own)) };
  });
}

/** False for a version saved before 2027, which has the first half only. */
export const whole = (version: string) => version.length === versionLength;

/** Whether an answer saved with one version is an answer to the question that has the other now. */
export function sameVersion(saved: string | undefined, now: string | undefined) {
  if (saved === undefined || now === undefined) return false;
  const first = (version: string) => (whole(version) ? version.slice(0, half) : short(version));
  return (
    first(saved) === first(now) ||
    (whole(saved) && whole(now) && saved.slice(half) === now.slice(half))
  );
}

/** A question as it is asked now. `was` holds its earlier versions, as `Former` has them. */
export type Current = { version?: string | undefined; was?: readonly string[] | undefined };

/**
 * Where the options are now that an answer saved with this version was picked from: one sign for
 * each, or nothing when they have not moved. Undefined when it answers another question.
 */
export function placesNow(saved: string | undefined, now: Current | undefined) {
  if (saved === undefined) return;
  if (saved === now?.version) return '';
  const before = (same: (was: string) => boolean) =>
    now?.was?.find(was => same(was.slice(0, versionLength)))?.slice(versionLength);
  // Words that went from the question to its options leave the first half of its version as it was.
  const own = before(was => (whole(saved) ? was === saved : sameVersion(saved, was)));
  return own ?? (sameVersion(saved, now?.version) ? '' : before(was => sameVersion(saved, was)));
}

/** Whether something saved with this version belongs to the question, whatever its options are now. */
export function sameQuestion(saved: string | undefined, now: Current | undefined) {
  return placesNow(saved, now) !== undefined;
}

/**
 * True when only `was` tells that it belongs to the question. A page can come from the cache for an
 * hour after a release, and would not know the new version, so that one is only saved by a page of
 * the question itself.
 */
export function formerly(saved: string | undefined, now: Current) {
  const places = placesNow(saved, now);
  return places !== undefined && (places !== '' || !sameVersion(saved, now.version));
}

type Saved = { id: string; version?: string | undefined };
type Placed = Current & { week: number; number: number };
/**
 * The question each saved one is now. It can have another number, or be in another week. One that is
 * not in the course any more gives way to the question with its number, unless that is another of them.
 */
export function findAgain<Q extends Placed>(saved: readonly Saved[], questions: readonly Q[]) {
  const taken = new Set<Q>();
  const take = (q: Q | undefined) => {
    if (q) taken.add(q);
    return q;
  };
  const byId = new Map(questions.map(q => [q.week + '-' + q.number, q]));
  const found = saved.map(({ id, version }) => {
    const own = byId.get(id);
    return version === undefined || sameQuestion(version, own) ? take(own) : undefined;
  });
  for (const [i, { id, version }] of saved.entries()) {
    if (found[i] || version === undefined) continue;
    const same = questions.filter(q => !taken.has(q) && sameQuestion(version, q));
    found[i] = take(same.find(q => id.startsWith(q.week + '-')) ?? same[0]);
  }
  return saved.map(({ id }, i) => {
    const own = byId.get(id);
    return { question: found[i] ?? (own && !taken.has(own) ? own : undefined), exact: !!found[i] };
  });
}
