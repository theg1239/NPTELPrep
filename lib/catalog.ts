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
function fuzzyTokenMatch(p: string, w: string) {
  if (w.startsWith(p)) return true;
  if (p.length < 4 || w.length < 4) return false;
  const limit = p.length >= 7 && w.length >= 7 ? 2 : 1;
  if (Math.abs(p.length - w.length) <= limit && editDistance(p, w, limit) <= limit) return true;
  return (
    p.length >= 5 &&
    w.length > p.length + 1 &&
    (p.charCodeAt(0) === w.charCodeAt(0) ||
      p.charCodeAt(1) === w.charCodeAt(0) ||
      p.charCodeAt(0) === w.charCodeAt(1)) &&
    editDistance(p, w.slice(0, p.length + 1), 1) <= 1
  );
}
function fuzzyMatch(terms: string[], tokens: string[]) {
  if (!terms.some(p => p.length >= 4)) return false;
  return terms.every(p => tokens.some(w => fuzzyTokenMatch(p, w)));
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
const honorifics = /^(?:prof|dr|mr|ms|mrs)$/;
const queryNoise =
  /^(?:nptel|swayam|answers?|solutions?|assignments?|mcqs?|quiz(?:zes)?|exams?|questions?|notes?|lectures?|mein|me|week)$/;
function singular(word: string) {
  if (word.length < 4) return word;
  if (word.endsWith('ies') && word.length > 4) return word.slice(0, -3) + 'y';
  if (word.endsWith('ices') && word.length > 5) return word.slice(0, -4) + 'ix';
  if (/(?:s|x|z|ch|sh)es$/.test(word) && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && !/[aius]$/.test(word.slice(0, -1)) && !word.endsWith('ics'))
    return word.slice(0, -1);
  return word;
}
function stemText(text: string) {
  return text ? text.split(' ').map(singular).join(' ') : '';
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
function stripNoise(terms: string[]) {
  const kept: string[] = [];
  for (let i = 0; i < terms.length; i++) {
    const term = terms[i] ?? '';
    if (queryNoise.test(term)) {
      if (
        (term === 'week' || term.startsWith('assignment')) &&
        /^\d{1,2}$/.test(terms[i + 1] ?? '')
      )
        i++;
      continue;
    }
    kept.push(term);
  }
  return kept;
}
type SearchText = {
  name: string;
  stemmedName: string;
  paddedName: string;
  joined: string;
  initials: string;
  paddedTeacher: string;
  paddedInstitute: string;
  paddedEvery: string;
  teacher: string;
  institute: string;
  nameTokens?: string[];
  allTokens?: string[];
  raw: string;
};
const searchTexts = new WeakMap<Listing, SearchText>();
function searchText(c: Listing): SearchText {
  const known = searchTexts.get(c);
  if (known) return known;
  const name = words(clean(c.name)),
    stemmedName = stemText(name),
    teacher = teacherText(words(c.professor ?? '')),
    institute = instituteText(words(c.institute ?? '')),
    every = [stemmedName, c.code, teacher, institute].filter(Boolean).join(' ');
  const text: SearchText = {
    name,
    stemmedName,
    paddedName: ' ' + stemmedName + ' ',
    joined: stemmedName.replaceAll(' ', ''),
    initials: name
      .split(' ')
      .filter(x => !/^(and|of|to|the|in|for|a|an|on|with|its|their)$/.test(x))
      .map(x => x[0])
      .join(''),
    teacher,
    institute,
    paddedTeacher: ' ' + teacher + ' ',
    paddedInstitute: ' ' + institute + ' ',
    paddedEvery: ' ' + every + ' ',
    raw: [name, c.code, c.professor, c.institute].join(' ').toLowerCase(),
  };
  searchTexts.set(c, text);
  return text;
}
export function searchCatalog(courses: Listing[], query: string) {
  const rawQuery = words(query);
  if (!rawQuery) return [];
  const hasAll = (padded: string, needles: string[]) => needles.every(n => padded.includes(n));
  function rank(score: (c: Listing, text: SearchText) => number) {
    return courses
      .flatMap(c => {
        const found = score(c, searchText(c));
        return found ? [{ c, rank: found + (c.questionCount ? 0.2 : 0) }] : [];
      })
      .sort((a, b) => b.rank - a.rank || b.c.popularity - a.c.popularity)
      .map(hit => hit.c);
  }
  function exact(terms: string[]) {
    const t = terms.join(' '),
      tSpace = t + ' ',
      stemmed = terms.map(singular),
      st = stemmed.join(' '),
      stSpace = st + ' ',
      joined = stemmed.join(''),
      pStem = stemmed.map(p => ' ' + p),
      wStem = stemmed.map(p => ' ' + p + ' '),
      hasExpansion = terms.some(p => shortForms.has(p)),
      expanded = hasExpansion
        ? terms.flatMap(p => shortForms.get(p)?.split(' ').map(singular) ?? [singular(p)])
        : [],
      pExpanded = hasExpansion ? expanded.map(p => ' ' + p) : [],
      expandedPhrase = expanded.join(' '),
      expandedSpace = expandedPhrase + ' ',
      expandedJoined = expanded.join(''),
      teacherTerms = terms.filter(p => !honorifics.test(p)),
      effectiveTeacher = teacherTerms.length ? teacherTerms : terms,
      pTeacher = effectiveTeacher.map(p => ' ' + p),
      wTeacher = effectiveTeacher.map(p => ' ' + p + ' '),
      rawChecks = terms.map(p => ({ p, prefix: ' ' + p })),
      initialsRest =
        terms.length > 1
          ? terms
              .map((p, i) => ({ p, rest: pStem.filter((_, j) => j !== i) }))
              .filter(({ p }) => p.length >= 2)
          : [];
    return rank(
      (
        c,
        {
          name,
          stemmedName,
          paddedName,
          joined: whole,
          initials,
          paddedTeacher,
          paddedInstitute,
          paddedEvery,
          raw,
        }
      ) => {
        if (c.code.startsWith(t)) return 4;
        if (hasExpansion) {
          if (stemmedName === expandedPhrase || stemmedName.startsWith(expandedSpace)) return 3.7;
          if (hasAll(paddedName, pExpanded) || whole.includes(expandedJoined)) return 3.5;
          if (hasAll(paddedEvery, pExpanded)) return 2.8;
        }
        if (
          name === t ||
          name.startsWith(tSpace) ||
          stemmedName === st ||
          stemmedName.startsWith(stSpace) ||
          (joined.length > 5 && whole.startsWith(joined))
        )
          return 3;
        if (t.length > 1 && initials === t) return 2.7;
        if (name.startsWith(t) || stemmedName.startsWith(st)) return 2.6;
        if (t.length > 1 && initials.startsWith(t)) return 2.4;
        if (hasAll(paddedName, wStem) || (joined.length > 5 && whole.includes(joined))) return 2.1;
        if (
          initialsRest.some(
            ({ p, rest }) =>
              (p.length === 2 ? initials === p : initials.startsWith(p)) &&
              hasAll(paddedEvery, rest)
          )
        )
          return 2.05;
        if (hasAll(paddedInstitute, wStem)) return 1.9;
        if (t.length >= 3 && hasAll(paddedTeacher, wTeacher)) return 1.9;
        if (hasAll(paddedName, pStem)) return 1.85;
        if (t.length < 3) return 0;
        if (hasAll(paddedTeacher, pTeacher)) return 1.65;
        if (hasAll(paddedInstitute, pStem)) return 1.6;
        if (hasAll(paddedEvery, pStem)) return 1.5;
        if (
          rawChecks.every(({ p, prefix }) =>
            p.length >= 4 ? raw.includes(p) : paddedEvery.includes(prefix)
          )
        )
          return 1;
        return 0;
      }
    );
  }
  const baseTerms = rawQuery.split(' ');
  const hits = exact(baseTerms);
  if (hits.length) return hits;
  const cleaned = stripNoise(baseTerms);
  if (!cleaned.length) return [];
  if (cleaned.length < baseTerms.length) {
    const cleanedHits = exact(cleaned);
    if (cleanedHits.length) return cleanedHits;
  }
  const fuzzyTerms = cleaned.map(singular);
  // Guess at a misspelling only when nothing matches as typed.
  return rank((_, text) => {
    // "database" is two words in some names, so neighbours in the title count as one word too.
    const nameTokens = (text.nameTokens ??= (() => {
      const list = text.stemmedName ? text.stemmedName.split(' ') : [];
      const set = new Set(list);
      for (let i = 1; i < list.length; i++) set.add((list[i - 1] ?? '') + (list[i] ?? ''));
      return [...set];
    })());
    if (fuzzyMatch(fuzzyTerms, nameTokens)) {
      const first = fuzzyTerms[0] ?? '';
      const head =
        (nameTokens[0] && fuzzyTokenMatch(first, nameTokens[0])) ||
        (nameTokens[1] && fuzzyTokenMatch(first, (nameTokens[0] ?? '') + nameTokens[1]));
      return head ? 2.5 : 2;
    }
    const allTokens = (text.allTokens ??= [
      ...new Set([
        ...nameTokens,
        ...(text.teacher ? text.teacher.split(' ') : []),
        ...(text.institute ? text.institute.split(' ') : []),
      ]),
    ]);
    return fuzzyMatch(fuzzyTerms, allTokens) ? 1 : 0;
  });
}
