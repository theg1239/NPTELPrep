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
    .replace(/(?:Prof\s*\.\s*)+/g, 'Prof. ')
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
  // Hindi writes the same nasal sound two ways, as in हिन्दी and हिंदी.
  const lower = (plain ? text : text.normalize('NFC').replace(/[नम]्(?=[क-भ])/g, 'ं')).toLowerCase();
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
function fuzzyTokenMatch(p: string, w: string) {
  if (w.startsWith(p)) return true;
  if (p.length < 4 || w.length < 4) return false;
  const limit = p.length >= 7 && w.length >= 7 ? 2 : 1;
  if (Math.abs(p.length - w.length) <= limit && editDistance(p, w, limit) <= limit) return true;
  return (
    w.length > p.length &&
    (p.charCodeAt(0) === w.charCodeAt(0) ||
      p.charCodeAt(1) === w.charCodeAt(0) ||
      p.charCodeAt(0) === w.charCodeAt(1)) &&
    (editDistance(p, w.slice(0, p.length), 1) <= 1 ||
      editDistance(p, w.slice(0, p.length + 1), 1) <= 1)
  );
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
  ['som', 'strength of material'],
  ['evs', 'environmental science'],
  ['intro', 'introduction'],
  ['हिंदी', 'hindi'],
  ['தமிழ்', 'tamil'],
  ['तमिल', 'tamil'],
  ['বাংলা', 'bengali'],
]);
const honorifics = /^(?:prof|professor|dr|mr|ms|mrs|sir)$/;
const smallWords = /^(?:and|of|to|the|in|for|a|an|on|with|its|their|using|through)$/;
/** Words about studying that students add to a course name. */
const studyWords = (
  'nptel swayam noc courses answers solutions solved keys assignments assessments quiz quizzes ' +
  'mcqs exams questions papers notes lectures videos weeks pdf download free mein me jan january july'
).split(' ');
function isStudyWord(term: string) {
  return (
    studyWords.includes(term) ||
    studyWords.includes(term + 's') ||
    /^(?:(?:week|assignment)\d{1,2}|20[12]\d)$/.test(term)
  );
}
/** True for a search such as "week 3 answers", which names no course. */
export function namesNoCourse(query: string) {
  const terms = words(query).split(' ').filter(Boolean);
  return terms.length > 0 && !withoutStudyWords(terms).length;
}
/** NPTEL adds the institute to some names, as in "Heat Transfer - IITKGP". */
const instituteTag = /\s*[-,(]\s*I{2,3}(?:T|Sc)[A-Z]*(?: [A-Z][A-Za-z]+)?\)?$/;
const opening =
  /^(?:an? )?(?:introduction|fundamental|foundation|principle|basics?|concept|element|essential) (?:to|of|in|for) (?:the )?(?=.)/;
const partNumber = / (?:part )?(?:i{1,3}|iv|v|\d)$/;
function singular(word: string) {
  if (word.length < 4) return word;
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  if (word.endsWith('ices') && word.length > 5) return word.slice(0, -4) + 'ix';
  if (/(?:s|x|z|ch|sh)es$/.test(word) && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && !/[aius]$/.test(word.slice(0, -1)) && !word.endsWith('ics'))
    return word.slice(0, -1);
  return word;
}
/** One spelling for plurals and for British and American forms. */
function stem(word: string) {
  return singular(word).replace('isat', 'izat').replace('aviour', 'avior');
}
function stemText(text: string) {
  return text ? text.split(' ').map(stem).join(' ') : '';
}
function instituteText(text: string) {
  if (!text) return '';
  const tags: string[] = [];
  for (const [, kind, place] of text.matchAll(/(?:^| )(i{2,3}t|iiser|nit) ([a-z]+)/g)) {
    if (!kind || !place) continue;
    if (place === 'kharagpur') tags.push(kind + 'kgp', 'kgp');
    else if (place.length <= 3) tags.push(kind + place);
    else tags.push(kind + place[0]);
  }
  return tags.length ? text + ' ' + tags.join(' ') : text;
}
function teacherText(text: string) {
  if (!text) return '';
  const plain = text
    .split(' ')
    .filter(w => !honorifics.test(w))
    .join(' ');
  const collapsed = plain.replace(/\b([a-z]) (?=[a-z]\b)/g, '$1');
  return collapsed === plain ? plain : plain + ' ' + collapsed;
}
function withoutStudyWords(terms: string[]) {
  return terms.filter(
    (term, i) => !isStudyWord(term) && !(/^\d{1,2}$/.test(term) && isStudyWord(terms[i - 1] ?? ''))
  );
}
/** The words that carry meaning, in one order, so "programming in C" equals "c programming". */
function contentKey(terms: string[]) {
  return terms
    .filter(x => !smallWords.test(x))
    .sort()
    .join(' ');
}
type SearchText = {
  name: string;
  core: string;
  key?: string;
  joined: string;
  initials: string;
  teacher: string;
  institute: string;
  every: string;
  views: number;
  tokens?: string[];
};
const searchTexts = new WeakMap<Listing, SearchText>();
function searchText(c: Listing): SearchText {
  const known = searchTexts.get(c);
  if (known) return known;
  const title = clean(c.name).replace(instituteTag, ''),
    name = stemText(words(title)),
    core =
      (title.includes('(') ? stemText(words(title.replace(/\([^)]*\)/g, ' '))) : name)
        .replace(opening, '')
        .replace(partNumber, '') || name,
    teacher = teacherText(words(c.professor ?? '')),
    institute = instituteText(words(c.institute ?? '')),
    text: SearchText = {
      name: ' ' + name + ' ',
      core: ' ' + core + ' ',
      joined: name.replaceAll(' ', ''),
      initials: core
        .split(' ')
        .filter(x => !smallWords.test(x))
        .map(x => x[0])
        .join(''),
      teacher: ' ' + teacher + ' ',
      institute: ' ' + institute + ' ',
      every: ' ' + [name, c.code, teacher, institute].filter(Boolean).join(' ') + ' ',
      views: Math.log1p(c.popularity),
    };
  searchTexts.set(c, text);
  return text;
}
/** Whether the name holds these letters from the start of a word, whatever its spaces. */
function holdsJoined(text: SearchText, joined: string) {
  if (joined.length < 4) return false;
  const at = text.joined.indexOf(joined);
  if (at < 0) return false;
  let letters = 0;
  for (const word of text.name.trim().split(' ')) {
    if (letters === at) return true;
    letters += word.length;
  }
  return false;
}
/** How well a course fits, from 0 for not at all. */
type Score = (c: Listing, text: SearchText) => number;
function scorer(terms: string[]): Score {
  const stemmed = terms.map(stem),
    phrase = stemmed.join(' '),
    letters = terms.join(' '),
    joined = stemmed.join(''),
    key = contentKey(stemmed),
    starts = stemmed.map(p => ' ' + p),
    whole = starts.map(p => p + ' '),
    teacherStarts = terms.map(p => ' ' + p),
    teacherWhole = teacherStarts.map(p => p + ' '),
    code = terms.join(''),
    digits = /^\d{3,}$/.test(code),
    long = phrase.length > 2,
    hasAll = (text: string, needles: string[]) => needles.every(n => text.includes(n)),
    // "hci hindi" is a short form and a word.
    initialsAndRest = (text: SearchText) =>
      terms.length > 1 &&
      terms.some(
        (p, i) =>
          p.length > 1 &&
          text.initials === p &&
          hasAll(
            text.every,
            starts.filter((_, j) => j !== i)
          )
      );
  return (c, text) => {
    if (digits && c.code.includes(code)) return c.code.startsWith(code) ? 5 : 4;
    // Most courses hold none of the words, so rule them out before the finer checks.
    if (!hasAll(text.every, stemmed)) {
      if (letters.length > 1 && text.initials.startsWith(letters))
        return text.initials === letters ? 3.1 : 2.2;
      if (holdsJoined(text, joined)) return 2.7;
      return initialsAndRest(text) ? 1.7 : 0;
    }
    if (key && (text.key ??= contentKey(text.core.trim().split(' '))) === key) return 3.3;
    if (text.core.startsWith(' ' + phrase + ' ') || text.name.startsWith(' ' + phrase + ' '))
      return 3.1;
    if (letters.length > 1 && text.initials === letters) return 3.1;
    if (hasAll(text.name, whole)) return 2.7;
    if (holdsJoined(text, joined)) return 2.7;
    if (text.core.startsWith(' ' + phrase) || text.name.startsWith(' ' + phrase)) return 2.6;
    if (hasAll(text.institute, whole)) return 2.3;
    if (long && hasAll(text.teacher, teacherWhole)) return 2.3;
    if (letters.length > 1 && text.initials.startsWith(letters)) return 2.2;
    if (hasAll(text.name, starts)) return 2.1;
    if (!long) return 0;
    if (hasAll(text.teacher, teacherStarts)) return 1.9;
    if (hasAll(text.institute, starts)) return 1.8;
    if (hasAll(text.every, starts)) {
      // "deep learning iit ropar" is a name and an institute, so the name still counts.
      const rest = stemmed.filter((_, i) => {
        const start = starts[i] ?? '';
        return !text.institute.includes(start) && !text.teacher.includes(start);
      });
      const fit = rest.length && rest.length < terms.length ? scorer(rest)(c, text) : 0;
      return Math.max(1.7, fit - 1.2);
    }
    if (initialsAndRest(text)) return 1.7;
    // A piece from the middle of a word.
    return stemmed.every((p, i) => text.every.includes(p.length < 4 ? (starts[i] ?? p) : p))
      ? 1
      : 0;
  };
}
/** Gets the courses ready a few at a time, so that the first letter typed is as quick as the rest. */
export function prepareSearch(courses: Listing[], from = 0) {
  const next = from + 200;
  for (const c of courses.slice(from, next)) {
    const text = searchText(c);
    text.tokens ??= guessable(text);
  }
  if (next < courses.length) setTimeout(() => prepareSearch(courses, next));
}
export function searchCatalog(courses: Listing[], query: string) {
  let most = 1;
  for (const c of courses) most = Math.max(most, searchText(c).views);
  function rank(score: Score) {
    const hits: { c: Listing; rank: number }[] = [];
    for (const c of courses) {
      const text = searchText(c),
        found = score(c, text);
      // A handful of questions is no more use than none.
      if (found)
        hits.push({
          c,
          rank: found + (c.questionCount >= 10 ? 0.1 : 0) + (0.9 * text.views) / most,
        });
    }
    return hits.sort((a, b) => b.rank - a.rank).map(hit => hit.c);
  }
  function exact(terms: string[]) {
    const typed = scorer(terms);
    if (!terms.some(p => shortForms.has(p))) return rank(typed);
    const spelled = scorer(terms.flatMap(p => shortForms.get(p)?.split(' ') ?? [p]));
    return rank((c, text) => Math.max(typed(c, text), spelled(c, text)));
  }
  const terms = words(query).split(' ').filter(Boolean);
  if (!terms.length) return [];
  const named = terms.filter(p => !honorifics.test(p));
  if (!named.length) return exact(terms);
  const tries = [named],
    kept = withoutStudyWords(named),
    last = kept.at(-1) ?? '';
  if (kept.length < named.length) tries.push(kept);
  // Someone still typing "iot week 3" is at "iot we", which should keep showing the course.
  if (kept.length > 1 && (/^20\d?$/.test(last) || studyWords.some(w => w.startsWith(last))))
    tries.push(kept.slice(0, -1));
  for (const attempt of tries) {
    const hits = attempt.length ? exact(attempt) : [];
    if (hits.length) return hits;
  }
  return guess(kept.map(stem), rank);
}
/** "database" is two words in some names, so neighbours in the name count as one word too. */
function guessable(text: SearchText) {
  const name = text.name.trim().split(' ');
  return text.every
    .trim()
    .split(' ')
    .concat(name.slice(1).map((word, i) => (name[i] ?? '') + word));
}
/** Reads each word as the nearest one the course has. Only for when nothing matches as typed. */
function guess(terms: string[], rank: (score: Score) => Listing[]) {
  if (!terms.some(p => p.length >= 4)) return [];
  const seen = terms.map(() => new Map<string, boolean>()),
    scorers = new Map<string, Score>();
  return rank((c, text) => {
    const tokens = (text.tokens ??= guessable(text)),
      read: string[] = [];
    for (const [i, p] of terms.entries()) {
      const word = tokens.find(w => {
        let near = seen[i]?.get(w);
        if (near === undefined) seen[i]?.set(w, (near = fuzzyTokenMatch(p, w)));
        return near;
      });
      if (!word) return 0;
      read.push(word);
    }
    const phrase = read.join(' ');
    let score = scorers.get(phrase);
    if (!score) scorers.set(phrase, (score = scorer(read)));
    return score(c, text);
  });
}
