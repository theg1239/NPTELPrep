import type { CourseDocument, Question } from './course-data';

/**
 * Finds a question from a line of it. `scripts/question-index.mjs` writes:
 *
 *   questions/index.json          QuestionIndex
 *   questions/<version>/<n>.json  { word: places }, for the words whose `shardOf` is n
 *
 * A place is a question packed into one number. Each list of places holds the first and then the
 * steps between them, which are shorter to write.
 */
export interface QuestionIndex {
  version: string;
  questions: number;
  courses: string[];
  /** How many questions hold each frequent word. A word held by more than `most` has no places. */
  common: Record<string, number>;
}

export const INDEX_KEY = 'questions/index.json';
export const SHARDS = 512;
export const most = 3000;
export const shardKey = (version: string, shard: number) => `questions/${version}/${shard}.json`;

/** A question and its options, as they are copied together. */
export function allText(question: Question) {
  return question.kind === 'choice'
    ? [question.text, ...question.options.map(o => o.text)].join('\n')
    : question.text;
}

const signs = new Map(
  Array.from(
    (
      'alpha α beta β gamma γ delta δ epsilon ε varepsilon ε zeta ζ eta η theta θ kappa κ lambda λ ' +
      'mu μ nu ν xi ξ pi π rho ρ sigma σ tau τ phi φ varphi φ chi χ psi ψ omega ω ne ≠ neq ≠ le ≤ ' +
      'leq ≤ ge ≥ geq ≥ in ∈ cap ∩ cup ∪ times × cdot · to → infty ∞ sum ∑ int ∫ partial ∂ sqrt √'
    ).matchAll(/(\w+) (\S)/g),
    ([, name = '', sign = '']) => [name, sign] as const
  )
);
/** A line as it is copied, with β1y2 for $\beta_1y_2$. */
export function copied(text: string) {
  return text
    .replace(/\\([a-zA-Z]+)/g, (_, name: string) =>
      /^(?:log|ln|exp|sin|cos|tan|max|min|lim|det)$/.test(name)
        ? name
        : (signs.get(name.toLowerCase()) ?? '')
    )
    .replace(/<\/?(?:sub|sup|i)>/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/−/g, '-')
    .replace(/[$_^{}\\]/g, '');
}

/** How an algorithm grows, such as O(n log n) or Θ(n²). */
const growth = /(^|[^\p{L}\p{N}])([oθω]\((?:[^()\n]|\([^()\n]*\)){1,24}\))/gu;

const line = (text: string) => copied(text.replace(/\\[,;:! ]/g, ''));

/** O(n log n) as one word, o(nlogn). A formula has its log as a command, which is no word. */
function growths(text: string) {
  return Array.from(
    line(text).matchAll(growth),
    ([, , whole = '']) => whole.slice(0, 2) + whole.slice(2).replace(/[\s()*·×]/g, '') + ')'
  );
}
export const isGrowth = (word: string) => word[1] === '(';

/** The words to look for. The log in O(n log n) is not one, as few questions have it as a word. */
export function askedWords(text: string) {
  const grown = growths(text);
  return grown.length
    ? [...questionWords(line(text).replace(growth, '$1 ')), ...grown]
    : questionWords(text);
}

/** The words of a question, without the formula commands that a copied line does not have. */
export function questionWords(text: string) {
  return [
    ...new Set([
      ...(text
        .replace(/\\[a-zA-Z]+/g, ' ')
        .replace(/<\/?(?:sub|sup|i)>/g, '')
        .normalize('NFKC')
        .toLowerCase()
        .match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? []),
      ...growths(text),
    ]),
  ].filter(word => word.length > 1 && word.length < 40);
}

export function shardOf(word: string) {
  let hash = 0;
  for (let i = 0; i < word.length; i++) hash = (Math.imul(hash, 31) + word.charCodeAt(i)) >>> 0;
  return hash % SHARDS;
}

export type Place = { course: number; week: number; number: number };

export function pack({ course, week, number }: Place) {
  return (course * 64 + week) * 256 + number;
}

export function unpack(place: number): Place {
  const rest = Math.floor(place / 256);
  return { course: Math.floor(rest / 64), week: rest % 64, number: place % 256 };
}

/** The contents of the index for the questions of these courses. The version is a name for exactly these contents. */
export function indexQuestions(
  documents: CourseDocument[],
  versionOf: (contents: string) => string
) {
  const places = new Map<string, number[]>();
  let questions = 0;
  for (const [course, { weeks, assignments }] of documents.entries()) {
    for (const { week, questions: listed } of assignments) {
      if (!weeks.includes(week) || week >= 64) continue;
      for (const question of listed) {
        if (question.number >= 256) continue;
        questions++;
        const place = pack({ course, week, number: question.number });
        for (const word of questionWords(allText(question))) {
          const known = places.get(word);
          if (known) known.push(place);
          else places.set(word, [place]);
        }
      }
    }
  }
  const shards = Array.from({ length: SHARDS }, (): [string, number[]][] => []);
  const common: Record<string, number> = {};
  for (const [word, list] of [...places].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (list.length >= 200) common[word] = list.length;
    if (list.length > most) continue;
    list.sort((a, b) => a - b);
    shards[shardOf(word)]?.push([word, list.map((place, i) => place - (list[i - 1] ?? 0))]);
  }
  const courses = documents.map(c => c.code);
  const files = shards.map(shard => JSON.stringify(Object.fromEntries(shard)));
  const version = versionOf(courses.join() + files.join());
  const index: QuestionIndex = { version, questions, courses, common };
  return new Map([
    ...files.map((file, n) => [shardKey(version, n), file] as const),
    // Last, because the site reads it to find the others.
    [INDEX_KEY, JSON.stringify(index)] as const,
  ]);
}

/** A question, or a whole course, whose number is 0. */
export type FoundQuestion = {
  /** Empty for a course that is not on this site. */
  code: string;
  course: string;
  week: number;
  number: number;
  /** The start of the question, as plain text, or who teaches the course. */
  text: string;
};
