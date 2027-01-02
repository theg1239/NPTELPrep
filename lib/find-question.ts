import { clean, editDistance, hasFormula } from './catalog';
import type { CourseDocument } from './course-data';
import { practiceWeek } from './quiz';
import { record } from './validate';
import { plain, short } from './seo';
import {
  INDEX_KEY,
  allText,
  askedWords,
  copied,
  isGrowth,
  most,
  questionWords,
  shardKey,
  shardOf,
  unpack,
  type FoundQuestion,
  type QuestionIndex,
} from './question-index';

type Store = {
  /** A file of the index, or undefined when it is not there. */
  read: (key: string) => Promise<unknown>;
  /** A course as it was when the index of this version was in use, or later. */
  course: (code: string, version: string) => Promise<CourseDocument | null>;
};

/** How many of the rarest words are looked up, and how many courses are opened to compare. */
const lookups = 10,
  opened = 5;

/** A piece of a formula, such as β1y2. It is copied in one run, where the index has single letters. */
const piece = /^(?!.\().*(?:\p{L}\p{N}|\p{N}\p{L}|\p{Script=Greek})/u;

/** Many questions share a piece such as y1, and most of them are not in the index under it. */
const slight = 0.3;

/** The formula of a search that is little else, such as P=NP. The index has none of its letters. */
export function askedFormula(query: string) {
  if (!hasFormula(query) || pastedWords(query).filter(word => !piece.test(word)).length > 2)
    return '';
  const [formula] = /\S+\s*[=≠≈≤≥∈]\s*\S+/.exec(query) ?? [query];
  return copied(formula)
    .replace(/\s/g, '')
    .replace(/[?.,;:]+$/, '');
}

/** Finds a formula whatever its spaces, but not P = NP in BPP = NP. */
function formulaIn(formula: string) {
  const characters = Array.from(formula, char => char.replace(/[.*+?()[\]|/]/, '\\$&'));
  return new RegExp(`(?<![\\p{L}\\p{N}])${characters.join('\\s*')}(?![\\p{L}\\p{N}])`, 'u');
}

/** "following" for "followig". The index counts the frequent words, which most slips are in. */
function corrected(word: string, common: QuestionIndex['common']) {
  if (!/^[a-z]{4,}$/.test(word)) return undefined;
  let right: string | undefined,
    fewest = word.length < 7 ? 1 : 2;
  for (const [known, count] of Object.entries(common)) {
    const wrong = editDistance(word, known, fewest);
    if (wrong < fewest || (wrong === fewest && count > (common[right ?? ''] ?? 0)))
      [right, fewest] = [known, wrong];
  }
  return right;
}

/** A line with nothing but its words, to look for one inside another. */
const spoken = (text: string) =>
  ` ${copied(text)
    .match(/[\p{L}\p{M}\p{N}]+/gu)
    ?.join(' ')} `;

/** The words of a pasted line. A PDF marks where a word may break with characters nobody sees. */
export function pastedWords(query: string) {
  return askedWords(
    query.replace(/[\u00ad\u200b\u2060\ufeff]/g, '').replace(/([a-z])-\r?\n\s*([a-z])/g, '$1$2')
  ).slice(0, 120);
}

function isIndex(value: unknown): value is QuestionIndex {
  return (
    record(value) &&
    typeof value['version'] === 'string' &&
    typeof value['questions'] === 'number' &&
    Array.isArray(value['courses']) &&
    record(value['common'])
  );
}

/** The questions that hold most of what was typed or pasted, best first. */
export async function findQuestions(query: string, store: Store): Promise<FoundQuestion[]> {
  const index = await store.read(INDEX_KEY);
  if (!isIndex(index)) return [];
  const { version, questions, courses, common } = index;
  let pasted = pastedWords(query);
  const held = (word: string) => (Object.hasOwn(common, word) ? (common[word] ?? 0) : 0);
  const scores = new Map<number, number>(),
    subjects = new Map<number, number>(),
    known = new Set<string>(),
    unknown = new Set<string>();
  async function look(words: string[]) {
    const rare = words
      .filter(word => held(word) <= most)
      .sort(
        (a, b) =>
          Number(piece.test(a)) - Number(piece.test(b)) || held(a) - held(b) || b.length - a.length
      )
      .slice(0, lookups);
    const shards = new Map(
      await Promise.all(
        [...new Set(rare.map(shardOf))].map(
          async n => [n, await store.read(shardKey(version, n))] as const
        )
      )
    );
    for (const word of rare) {
      const shard = shards.get(shardOf(word));
      const steps = record(shard) && Object.hasOwn(shard, word) ? shard[word] : undefined;
      if (!Array.isArray(steps)) {
        unknown.add(word);
        continue;
      }
      known.add(word);
      const worth = Math.log(questions / steps.length) * (piece.test(word) ? slight : 1);
      let place = 0;
      for (const step of steps) {
        place += Number(step);
        scores.set(place, (scores.get(place) ?? 0) + worth);
        const { course } = unpack(place);
        subjects.set(course, (subjects.get(course) ?? 0) + worth);
      }
    }
  }
  await look(pasted);
  const read = new Map([...unknown].map(word => [word, corrected(word, common) ?? word]));
  const fixed = new Set(pasted.map(word => read.get(word) ?? word));
  await look([...fixed].filter(word => !pasted.includes(word)));
  pasted = [...fixed];
  const words = pasted.filter(word => known.has(word) || !piece.test(word));
  // A word no question has is most likely a slip, so it counts for less.
  const weight = (word: string) =>
    Math.log(questions / Math.max(held(word), 20)) *
    (unknown.has(word) ? 0.4 : piece.test(word) ? slight : 1);
  const total = (list: string[]) => list.reduce((sum, word) => sum + weight(word), 0);
  // Half a question can fit many equally well. The course that uses these words most goes first.
  const subject = (place: number) => subjects.get(unpack(place).course) ?? 0;
  const best = [...scores]
    .sort((a, b) => b[1] - a[1] || subject(b[0]) - subject(a[0]))
    .slice(0, 40);
  const codes = [...new Set(best.map(([place]) => courses[unpack(place).course] ?? ''))];
  const documents = new Map(
    await Promise.all(
      codes.slice(0, opened).map(async code => [code, await store.course(code, version)] as const)
    )
  );
  const asked = total(words),
    typed = new Set(words),
    formula = askedFormula(query),
    written = formulaIn(formula),
    line = spoken(query),
    grown = pasted.filter(isGrowth);
  return best
    .flatMap(([place]) => {
      const { course, week, number } = unpack(place);
      const document = documents.get(courses[course] ?? '');
      const question =
        document && practiceWeek(document, String(week))?.questions.find(q => q.number === number);
      if (!question) return [];
      const text = copied(allText(question)),
        run = text.replace(/\s/g, ''),
        has = new Set(questionWords(allText(question)));
      if (formula && !(grown.length ? grown.every(word => has.has(word)) : written.test(text)))
        return [];
      const own = questionWords(question.text),
        shared = total(own.filter(word => typed.has(word))),
        held = shared / (total(own) || 1);
      const matched = words.filter(
          word => has.has(word) || (piece.test(word) && run.includes(word))
        ),
        share = total(matched) / asked;
      // A forwarded message carries names, times and other questions around the whole of this one.
      const sum = total(matched),
        whole = (shared > 20 && held > 0.8) || (sum > 20 && sum > 0.8 * total([...has]));
      // One word out of two is a different question. A long line may hold a slip or a stray label.
      if (
        !formula &&
        !whole &&
        matched.length < words.length &&
        (matched.length < 3 || share < 0.6)
      )
        return [];
      return {
        // Many questions can have the same words, but few have them in the same order.
        fit:
          share +
          (0.3 * shared) / asked +
          0.3 * held +
          (spoken(allText(question)).includes(line) ? 0.5 : 0),
        found: {
          code: document.code,
          course: clean(document.name),
          week,
          number,
          text: short(plain(question.text), 160),
        },
      };
    })
    .sort((a, b) => b.fit - a.fit)
    .slice(0, 5)
    .map(({ found }) => found);
}
