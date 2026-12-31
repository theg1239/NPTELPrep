import type { Question } from './course-data';
import { inOrder } from './tidy-question';

const half = 4;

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

const repeated = (all: string[], one: string) => all.indexOf(one) !== all.lastIndexOf(one);

/**
 * All questions of one week with their versions. An answer is saved with the version of its
 * question, which has two halves. The first changes with every word. The second stands for the
 * choices, so it stays the same when only the wording is corrected. True and False, numbers, and
 * choices that another question of the week has too say little, so they count with the last words.
 */
export function versioned<Q extends Question>(week: Q[]): (Q & { version: string })[] {
  const all = week.map(choices);
  const asked = week.map(q => {
    const own = choices(q);
    const vague = q.kind === 'text' || own.length < 12 || repeated(all, own);
    return vague ? own + '\n' + ending(q) : own;
  });
  return week.map((q, i) => {
    const words = wording(q),
      own = asked[i] ?? '';
    return { ...q, version: short(words) + short(repeated(asked, own) ? words : hash(own)) };
  });
}

/** False for a version saved before 2027, which has the first half only. */
export const whole = (version: string) => version.length === 2 * half;

/** Whether an answer saved with one version is an answer to the question that has the other now. */
export function sameVersion(saved: string | undefined, now: string | undefined) {
  if (saved === undefined || now === undefined) return false;
  const first = (version: string) => (whole(version) ? version.slice(0, half) : short(version));
  return (
    first(saved) === first(now) ||
    (whole(saved) && whole(now) && saved.slice(half) === now.slice(half))
  );
}
