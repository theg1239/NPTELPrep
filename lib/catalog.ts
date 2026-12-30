import type { CourseSummary } from './course-data';
import { count, isCourseCode } from './validate';

export type Listing = Omit<CourseSummary, 'weeks'>;

export function coursePath(course: Listing) {
  return '/courses/' + course.code + (course.questionCount ? '' : '/lectures');
}

export function indexRow(course: Listing) {
  const {
    code,
    name,
    professor,
    institute,
    questionCount,
    videoCount,
    transcriptCount,
    popularity,
  } = course;
  return [
    code,
    name,
    professor,
    institute,
    questionCount,
    videoCount,
    transcriptCount,
    popularity,
  ] as const;
}

export function parseIndex(input: unknown): Listing[] {
  if (!Array.isArray(input)) throw new Error('Invalid search index');
  return input.map((row: unknown) => {
    if (!Array.isArray(row) || row.length !== 8) throw new Error('Invalid course row');
    const [
      code,
      name,
      professor,
      institute,
      questionCount,
      videoCount,
      transcriptCount,
      popularity,
    ]: unknown[] = row;
    if (
      !isCourseCode(code) ||
      typeof name !== 'string' ||
      (professor !== null && typeof professor !== 'string') ||
      (institute !== null && typeof institute !== 'string') ||
      !count(questionCount) ||
      !count(videoCount) ||
      !count(transcriptCount) ||
      !count(popularity)
    )
      throw new Error('Invalid course listing');
    return {
      code,
      name,
      professor,
      institute,
      questionCount,
      videoCount,
      transcriptCount,
      popularity,
    };
  });
}

function matching(courses: Listing[], search: string) {
  const terms = search.trim().toLowerCase().split(/\s+/);
  if (!search.trim()) return courses.slice();
  return courses.filter(course => {
    const haystack = [course.code, course.name, course.professor, course.institute]
      .join(' ')
      .toLowerCase();
    return terms.every(term => haystack.includes(term));
  });
}

export function filterCourses(courses: Listing[], search: string, sort: 'popular' | 'questions') {
  return matching(courses, search).sort((a, b) =>
    sort === 'popular' ? b.popularity - a.popularity : b.questionCount - a.questionCount
  );
}

export function clean(text: string) {
  return text
    .replace(/^\s*NOC\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([?,:])/g, '$1')
    .replace(/([,:])(?=[A-Za-z])/g, '$1 ')
    .trim();
}
export function teacherCredit(credit: string) {
  return credit
    .trim()
    .replace(/Prof\s*\.\s*/g, 'Prof. ')
    .replace(
      /\b[a-z]+(?=(?: [a-z]+)*\s*(?:,|$))/g,
      word => word.charAt(0).toUpperCase() + word.slice(1)
    );
}
export function people(c: Listing) {
  const professor = teacherCredit(c.professor ?? '');
  return [
    professor.split(',').length > 2 ? professor.split(',')[0] + ' and others' : professor,
    c.institute,
  ]
    .filter(Boolean)
    .join(', ');
}
export function many(n: number, word: string) {
  return n.toLocaleString('en-IN') + ' ' + word + (n === 1 ? '' : 's');
}
const ascii = /^[\x00-\x7f]*$/;
const asciiWord = /[a-z0-9]+(?:\+\+|#)?/g;
const unicodeWord = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:\+\+|#)?/gu;
function words(text: string) {
  const plain = ascii.test(text);
  const lower = (plain ? text : text.normalize('NFC')).toLowerCase();
  const tokens = lower.match(plain ? asciiWord : unicodeWord);
  return tokens?.join(' ') ?? '';
}
let row0 = new Int32Array(64);
let row1 = new Int32Array(64);
let row2 = new Int32Array(64);
function editDistance(a: string, b: string, limit: number) {
  const al = a.length,
    bl = b.length;
  if (Math.abs(al - bl) > limit) return limit + 1;
  if (bl + 1 > row0.length) {
    const size = Math.max(bl + 1, row0.length * 2);
    row0 = new Int32Array(size);
    row1 = new Int32Array(size);
    row2 = new Int32Array(size);
  }
  let prev2 = row0,
    prev = row1,
    curr = row2;
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    let rowMin = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      let val = Math.min(
        (prev[j] ?? limit + 1) + 1,
        (curr[j - 1] ?? limit + 1) + 1,
        (prev[j - 1] ?? limit + 1) + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        ca === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === b.charCodeAt(j - 1)
      )
        val = Math.min(val, (prev2[j - 2] ?? limit + 1) + 1);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > limit) return limit + 1;
    const next = prev2;
    prev2 = prev;
    prev = curr;
    curr = next;
  }
  return prev[bl] ?? limit + 1;
}
function fuzzyMatch(terms: string[], tokens: string[]) {
  if (!terms.some(p => p.length >= 4)) return false;
  return terms.every(p => {
    const limit = p.length >= 7 ? 2 : p.length >= 4 ? 1 : 0;
    return tokens.some(
      w =>
        w.startsWith(p) ||
        (limit > 0 &&
          (editDistance(p, w, limit) <= limit ||
            (p.length >= 5 &&
              w.length > p.length + 1 &&
              editDistance(p, w.slice(0, p.length + 1), 1) <= 1)))
    );
  });
}
/** Short forms students type, which no course name spells out. */
const shortForms = new Map([
  ['ai', 'artificial intelligence'],
  ['ml', 'machine learning'],
  ['dl', 'deep learning'],
  ['iot', 'internet of things'],
  ['os', 'operating system'],
  ['cn', 'computer network'],
  ['dsa', 'data structure algorithm'],
  ['ds', 'data structure'],
  ['daa', 'design analysis algorithm'],
  ['dbms', 'database'],
  ['oop', 'object oriented'],
  ['oops', 'object oriented'],
  ['toc', 'theory of computation'],
  ['nlp', 'natural language processing'],
  ['se', 'software engineering'],
]);
type SearchText = {
  name: string;
  joined: string;
  initials: string;
  teacher: string;
  every: string;
  tokens?: string[];
  raw: string;
};
const searchTexts = new WeakMap<Listing, SearchText>();
function searchText(c: Listing): SearchText {
  const known = searchTexts.get(c);
  if (known) return known;
  const name = words(clean(c.name)),
    teacher = words(c.professor ?? ''),
    every = [name, c.code, teacher, words(c.institute ?? '')].join(' ');
  const text: SearchText = {
    name,
    joined: name.replaceAll(' ', ''),
    initials: name
      .split(' ')
      .filter(x => !/^(and|of|to|the|in|for|a|an|on|with|its|their)$/.test(x))
      .map(x => x[0])
      .join(''),
    teacher,
    every,
    raw: [name, c.code, c.professor, c.institute].join(' ').toLowerCase(),
  };
  searchTexts.set(c, text);
  return text;
}
export function searchCatalog(courses: Listing[], query: string) {
  const t = words(query);
  if (!t) return [];
  const terms = t.split(' '),
    joined = terms.join(''),
    meant = shortForms.get(t)?.split(' ');
  const inside = (text: string, all = terms) => all.every(p => (' ' + text).includes(' ' + p));
  function rank(score: (c: Listing, text: SearchText) => number) {
    return courses
      .flatMap(c => {
        const found = score(c, searchText(c));
        return found ? [{ c, rank: found + (c.questionCount ? 0.2 : 0) }] : [];
      })
      .sort((a, b) => b.rank - a.rank || b.c.popularity - a.c.popularity)
      .map(hit => hit.c);
  }
  const hits = rank((c, { name, joined: whole, initials, teacher, every, raw }) =>
    c.code.startsWith(t)
      ? 4
      : meant && (inside(name, meant) || whole.includes(meant.join('')))
        ? 3.5
        : name.startsWith(t) || (joined.length > 5 && whole.startsWith(joined))
          ? 3
          : t.length > 1 && initials.startsWith(t)
            ? 2.5
            : inside(name) || (joined.length > 5 && whole.includes(joined))
              ? 2
              : t.length < 3
                ? 0
                : inside(teacher)
                  ? 1.8
                  : inside(every)
                    ? 1.5
                    : terms.every(p => raw.includes(p))
                      ? 1
                      : 0
  );
  // Guess at a misspelling only when nothing matches as typed.
  return hits.length
    ? hits
    : rank((_, text) => {
        // "database" is two words in some names, so neighbours count as one word too.
        const list = text.every.split(' ');
        const tokens = (text.tokens ??= [
          ...list,
          ...list.slice(1).map((word, i) => list[i] + word),
        ]);
        return fuzzyMatch(terms, tokens) ? 1 : 0;
      });
}
