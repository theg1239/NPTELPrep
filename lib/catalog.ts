import type { CourseSummary } from './course-data';
import { count, isCourseCode } from './validate';

export type Listing = Omit<CourseSummary, 'weeks'> & { weeks?: number[] };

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

/** The same row with its weeks as one number, whose bit n is set for week n. */
export function weekRow(course: Listing) {
  const weeks = (course.weeks ?? []).filter(week => week < 32);
  return [...indexRow(course), weeks.reduce((bits, week) => bits + 2 ** week, 0)] as const;
}

export function parseIndex(input: unknown): Listing[] {
  // Most courses have weeks 1 to 8 or 1 to 12, so few lists differ.
  const lists = new Map<number, number[]>();
  function weeksOf(bits: number) {
    let weeks = lists.get(bits);
    if (!weeks) {
      weeks = Array.from({ length: 32 }, (_, week) => week).filter(
        week => Math.floor(bits / 2 ** week) % 2
      );
      lists.set(bits, weeks);
    }
    return weeks;
  }
  if (!Array.isArray(input)) throw new Error('Invalid search index');
  return input.map((row: unknown) => {
    if (!Array.isArray(row) || row.length < 8 || row.length > 9)
      throw new Error('Invalid course row');
    const [
      code,
      name,
      professor,
      institute,
      questionCount,
      videoCount,
      transcriptCount,
      popularity,
      bits = 0,
    ]: unknown[] = row;
    if (
      !isCourseCode(code) ||
      typeof name !== 'string' ||
      (professor !== null && typeof professor !== 'string') ||
      (institute !== null && typeof institute !== 'string') ||
      !count(questionCount) ||
      !count(videoCount) ||
      !count(transcriptCount) ||
      !count(popularity) ||
      !count(bits)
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
      weeks: weeksOf(bits),
    };
  });
}

/** Most people come for the questions, so courses with lectures only go last. */
export function sortCourses(courses: Listing[], sort: 'popular' | 'questions') {
  return courses.toSorted(
    (a, b) =>
      Number(!a.questionCount) - Number(!b.questionCount) ||
      (sort === 'popular'
        ? b.popularity - a.popularity || b.questionCount - a.questionCount
        : b.questionCount - a.questionCount || b.popularity - a.popularity) ||
      a.code.localeCompare(b.code)
  );
}

export function clean(text: string) {
  return text
    .replace(/^\s*NOC\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([?,:])/g, '$1')
    .replace(/([,:])(?=[A-Za-z])/g, '$1 ')
    .replace(/,(?=(?:19|20)\d{2}\b)/g, ', ')
    .replace(/([A-Za-z])\(/g, '$1 (')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}
export function teacherCredit(credit: string) {
  return credit
    .trim()
    .replace(/(?:Prof\s*\.\s*)+/g, 'Prof. ')
    .replace(/(?:Dr\s*\.\s*(?!-))+/g, 'Dr. ')
    .replace(/\.(?=[A-Za-z])/g, '. ')
    .replace(/([A-Za-z])\(/g, '$1 (')
    .replace(/\s+/g, ' ')
    .replace(
      /\b[a-z]+(?=(?: [a-z]+)*\s*(?:,|$))/g,
      word => word.charAt(0).toUpperCase() + word.slice(1)
    );
}
const instituteAliases = new Map([
  ['IIITB', 'IIIT Bangalore'],
  ['NLSIU', 'National Law School of India University'],
  ['IIT(BHU) Varanasi', 'IIT (BHU) Varanasi'],
  ['IIT Bhubaneshwar', 'IIT Bhubaneswar'],
  ['IIT-ISM', 'IIT-ISM Dhanbad'],
  ['Homi Bhabha National Institute (HBNI)', 'Homi Bhabha National Institute'],
  ['Visva Bharati University', 'Visva Bharati University, Santiniketan'],
]);
export function instituteName(credit: string | null | undefined) {
  const trimmed = credit?.trim() ?? '';
  return instituteAliases.get(trimmed) ?? trimmed;
}
export function people(c: Pick<Listing, 'professor' | 'institute'>) {
  const professor = teacherCredit(c.professor ?? '');
  return [
    professor.split(',').length > 2 ? professor.split(',')[0] + ' and others' : professor,
    instituteName(c.institute),
  ]
    .filter(Boolean)
    .join(', ');
}
export function many(n: number, word: string) {
  // Loading the browser's number formats takes a slow phone longer than the search that needs them.
  return (n < 1000 ? n : n.toLocaleString('en-IN')) + ' ' + word + (n === 1 ? '' : 's');
}
const ascii = /^[\x00-\x7f]*$/;
const asciiWord = /[a-z0-9]+(?:\+\+|#)?/g;
const unicodeWord = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:\+\+|#)?/gu;
export function words(text: string) {
  const spaced = text.includes('&') ? text.replace(/(^|\s)&(?=\s|$)/g, '$1and') : text;
  const plain = ascii.test(spaced);
  // Hindi writes the same nasal sound two ways, as in हिन्दी and हिंदी.
  const lower = (
    plain
      ? spaced
      : spaced
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .normalize('NFC')
          .replace(/[नम]्(?=[क-भ])/g, 'ं')
  ).toLowerCase();
  const tokens = lower.match(plain ? asciiWord : unicodeWord);
  return tokens?.join(' ') ?? '';
}
let row0 = new Int32Array(64);
let row1 = new Int32Array(64);
let row2 = new Int32Array(64);
export function editDistance(a: string, b: string, limit: number) {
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
function sameLetters(a: string, b: string) {
  return [...a].sort().join('') === [...b].sort().join('');
}
/** How many slips turn p into w or into its start, or undefined when they are different words. */
export function slips(p: string, w: string) {
  if (w.startsWith(p)) return 0;
  if (p.length < 4 || w.length < 4) return undefined;
  const limit = p.length >= 6 && w.length >= 7 ? 2 : 1,
    found = editDistance(p, w, 2);
  // "phyton" has every letter of Python, and "could" those of cloud.
  if (found <= limit || (found === 2 && p.length > 4 && sameLetters(p, w))) return found;
  const start =
    w.length > p.length &&
    (p.charCodeAt(0) === w.charCodeAt(0) ||
      p.charCodeAt(1) === w.charCodeAt(0) ||
      p.charCodeAt(0) === w.charCodeAt(1)) &&
    (editDistance(p, w.slice(0, p.length), 1) <= 1 ||
      editDistance(p, w.slice(0, p.length + 1), 1) <= 1);
  return start ? 1.5 : undefined;
}
/** Short forms students type, which no course name spells out. */
const shortForms = new Map([
  ['ai', 'artificial intelligence'],
  ['ml', 'machine learning'],
  ['dl', 'deep learning'],
  ['iot', 'internet of things'],
  ['iiot', 'industrial internet of things'],
  ['joc', 'joy of computing'],
  ['os', 'operating system'],
  ['cn', 'computer network'],
  ['dsa', 'data structure algorithm'],
  ['ds', 'data structure'],
  ['daa', 'design analysis algorithm'],
  ['dbms', 'database'],
  ['rdbms', 'database'],
  ['oop', 'object oriented'],
  ['oops', 'object oriented'],
  ['toc', 'theory of computation'],
  ['nlp', 'natural language processing'],
  ['se', 'software engineering'],
  ['som', 'strength of material'],
  ['evs', 'environmental science'],
  ['intro', 'introduction'],
  ['cpp', 'c++'],
  ['dld', 'digital circuit'],
  ['dsp', 'digital signal processing'],
  ['emft', 'electromagnetic'],
  ['pde', 'partial differential equation'],
  ['wsn', 'wireless sensor network'],
  ['mpmc', 'microprocessor microcontroller'],
  ['scm', 'supply chain management'],
  ['ipr', 'intellectual property'],
  ['ann', 'neural network'],
  ['genai', 'generative ai'],
  ['hr', 'human resource'],
  ['hrm', 'human resource management'],
  ['ui', 'user interface'],
  ['ux', 'user'],
  ['ar', 'augmented'],
  ['vr', 'virtual'],
  ['maths', 'mathematics'],
  // Hindi names of subjects, typed in Latin or Devanagari letters.
  ['ganit', 'mathematics'],
  ['गणित', 'mathematics'],
  ['bhautiki', 'physics'],
  ['भौतिकी', 'physics'],
  ['rasayan', 'chemistry'],
  ['रसायन', 'chemistry'],
  ['manovigyan', 'psychology'],
  ['मनोविज्ञान', 'psychology'],
  ['itihas', 'history'],
  ['इतिहास', 'history'],
  ['arthashastra', 'economics'],
  ['अर्थशास्त्र', 'economics'],
  ['prabandhan', 'management'],
  ['प्रबंधन', 'management'],
  ['vittiya', 'financial'],
  ['वित्तीय', 'financial'],
  ['हिंदी', 'hindi'],
  ['தமிழ்', 'tamil'],
  ['तमिल', 'tamil'],
  ['বাংলা', 'bengali'],
]);
const honorifics = /^(?:prof|professor|dr|mr|ms|mrs|sir|madam|maam|mam)$/;
const smallWords = /^(?:and|of|to|the|in|for|a|an|on|with|its|their|using|through)$/;
/** True for "fir" and "teh", which are a letter away from a small word. */
function nearSmallWord(p: string) {
  return (
    p.length < 4 && ['of', 'for', 'to', 'the', 'in', 'and'].some(w => editDistance(p, w, 1) < 2)
  );
}
/** Words about studying that students add to a course name. */
const studyWords = (
  'nptel swayam noc courses answers solutions solved keys assignments assessments quiz quizzes ' +
  'best beginners mcqs exams questions papers notes lectures videos weeks pdf download free ' +
  'jan january apr april jul july oct october ' +
  'github telegram previous year years final latest all certificate certification ' +
  'https http www ac in onlinecourses nptelprep mein me ka ki ke ko kya hai kaise sikhe jawab uttar ' +
  'असाइनमेंट सप्ताह उत्तर जवाब प्रश्न हल का की के में'
).split(' ');
function isStudyWord(term: string) {
  return (
    studyWords.includes(term) ||
    studyWords.includes(term + 's') ||
    /^(?:(?:week|wk|w|assignment)\d{1,2}|wk|\d{1,2}(?:st|nd|rd|th)|20[12]\d|noc\d\d)$/.test(term)
  );
}
/** True for a word that means something here as it is, such as उत्तर or गणित. */
export function understood(word: string) {
  return isStudyWord(word) || shortForms.has(word);
}
const counted = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
const ordered =
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');
const weekInWords = new RegExp(
  `\\b(weeks?|wk|assignments?|quiz) (${counted.join('|')})\\b|\\b(${ordered.join('|')}) (?=week|assignment)`,
  'g'
);
/** The words of a search, with "week three" and "third week" as "week 3" and "3th week". */
function searchWords(query: string) {
  return words(query).replace(weekInWords, (_, before: string, count: string, place: string) =>
    place ? ordered.indexOf(place) + 1 + 'th ' : before + ' ' + (counted.indexOf(count) + 1)
  );
}
/** The week in "iot week 3", "assignment three iot", "3rd week" or a pasted address. */
export function askedWeek(query: string) {
  const [, after, before] =
    /(?:^| )(?:(?:weeks?|wk|w|assignments?|quiz) ?(?:no )?0?(\d{1,2})|(\d{1,2})(?:st|nd|rd|th) (?:week|assignment))(?= |$)/.exec(
      searchWords(query)
    ) ?? [];
  const week = after ?? before;
  return week === undefined ? undefined : Number(week);
}
/** True for "iot week 3 answers", which wants the answers and not the quiz. */
export function asksForAnswers(query: string) {
  return /\b(?:answers?|solutions?|solved|keys?|jawab|uttar)\b|(?:उत्तर|जवाब|हल)/i.test(query);
}
/** True for a search such as "week 3 answers", which names no course. */
export function namesNoCourse(query: string) {
  const terms = searchWords(query).split(' ').filter(Boolean);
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
const stems = new Map<string, string>();
/** One spelling for plurals and for British and American forms. */
function stem(word: string) {
  let known = stems.get(word);
  if (known === undefined) {
    known = singular(word)
      .replace(/([a-z]{3})is(e|ed|ing|er|at)/, '$1iz$2')
      .replace(/([a-z]{3})our(al|ed|ing)?$/, '$1or$2')
      .replace(/([a-z]{2,}[bt])re(d)?$/, '$1er$2')
      .replace(/ll(ed|ing|er)$/, 'l$1')
      .replace(/([a-z]{3})ogue$/, '$1og');
    stems.set(word, known);
  }
  return known;
}
function stemText(text: string) {
  return text ? text.split(' ').map(stem).join(' ') : '';
}
const otherNames = [
  ['bombay', 'mumbai'],
  ['madras', 'chennai'],
  ['bangalore', 'bengaluru'],
  ['kolkata', 'calcutta'],
  ['guwahati', 'gauhati'],
  ['varanasi', 'banaras benares'],
  ['bhubaneswar', 'bhubaneshwar'],
  ['bhubaneshwar', 'bhubaneswar'],
] as const;
const shortInstitutes = new Map([
  ['iitm', 'iit madras'],
  ['iitb', 'iit bombay'],
  ['iitd', 'iit delhi'],
  ['iitk', 'iit kanpur'],
  ['iitkgp', 'iit kharagpur'],
  ['iitr', 'iit roorkee'],
  ['iitg', 'iit guwahati'],
  ['iith', 'iit hyderabad'],
  ['iiith', 'iiit hyderabad'],
  ['iiitb', 'iiit bangalore'],
  ['iiitd', 'iiit delhi'],
  ['hbni', 'homi bhabha national institute'],
  ['imsc', 'institute of mathematical sciences'],
  ['nlsiu', 'national law school of india university'],
]);
const reverseAliases = new Map<string, string[]>();
for (const [alias, canonical] of instituteAliases) {
  const list = reverseAliases.get(canonical);
  if (list) list.push(alias);
  else reverseAliases.set(canonical, [alias]);
}
const instituteTexts = new Map<string, string>();
/** Thousands of courses come from about a hundred institutes. */
function instituteText(credit: string) {
  let known = instituteTexts.get(credit);
  if (known === undefined) {
    const raw = credit.trim(),
      canonical = instituteName(raw),
      aliases = reverseAliases.get(canonical) ?? [];
    const forms = [raw, ...(canonical !== raw ? [canonical] : []), ...aliases];
    known = [
      ...new Set(forms.flatMap(form => instituteNames(words(form)).split(' ')).filter(Boolean)),
    ].join(' ');
    instituteTexts.set(credit, known);
  }
  return known;
}
function instituteNames(text: string) {
  if (!text) return '';
  const tags: string[] = [];
  for (const [, kind, place] of text.matchAll(/(?:^| )(i{2,3}t|iiser|nit) ([a-z]+)/g)) {
    if (!kind || !place) continue;
    if (place === 'kharagpur') tags.push(kind + 'kgp', 'kgp');
    else if (place.length <= 3) tags.push(kind + place);
    else tags.push(kind + place[0]);
  }
  const parts = text.split(' ');
  for (const part of parts) {
    const expanded = shortInstitutes.get(part);
    if (expanded) tags.push(expanded);
  }
  if (!tags.length && parts.length > 2) tags.push(parts.map(w => w[0]).join(''));
  const all = new Set([...parts, ...tags.flatMap(tag => tag.split(' '))]);
  for (const [place, others] of otherNames) if (all.has(place)) tags.push(others);
  return tags.length ? text + ' ' + tags.join(' ') : text;
}
function teacherText(credit: string) {
  if (!credit) return '';
  const people = credit.split(',').map(person =>
    words(person)
      .split(' ')
      .filter(w => !honorifics.test(w))
  );
  const plain = people.flat().join(' '),
    collapsed = plain.replace(/\b([a-z]) (?=[a-z]\b)/g, '$1');
  // "PP Das" for Partha Pratim Das.
  const initials = people.flatMap(names =>
    names.length > 2 && names.some((w, i) => i < names.length - 1 && w.length > 1)
      ? names
          .slice(0, -1)
          .map(w => w[0])
          .join('')
      : []
  );
  return [plain, ...(collapsed === plain ? [] : [collapsed]), ...initials].join(' ');
}
function withoutStudyWords(terms: string[]) {
  return terms.filter(
    (term, i) =>
      !isStudyWord(term) &&
      !(/^\d{1,2}$/.test(term) && isStudyWord(terms[i - 1] ?? '')) &&
      // The rest of a SWAYAM code, such as noc25-cs66.
      !(/^[a-z]{2}\d{1,3}$/.test(term) && /^noc\d\d$/.test(terms[i - 1] ?? ''))
  );
}
/** The words that carry meaning, in one order, so "programming in C" equals "c programming". */
function contentKey(terms: string[]) {
  return terms
    .filter(x => !smallWords.test(x))
    .sort()
    .join(' ');
}
const parts = new Map([
  ['i', '1'],
  ['ii', '2'],
  ['iii', '3'],
  ['iv', '4'],
]);
/** One key for the names students read as the same, as in "Solid Mechanics" and "Mechanics of Solids". */
export function nameKey(name: string) {
  return contentKey(
    stemText(words(clean(name)))
      .split(' ')
      .map(word => parts.get(word) ?? word)
  );
}
type SearchText = {
  name: string;
  core: string;
  key?: string;
  joined: string;
  pairs: string;
  initials: string;
  teacher: string;
  institute: string;
  every: string;
  views: number;
  /** Places in `vocabulary` of the words a misspelling is compared with. */
  tokens?: number[];
};
const scriptLanguages = [
  ['हिंदी', 'hindi'],
  ['தமிழ்', 'tamil'],
  ['বাংলা', 'bengali'],
] as const;
const searchTexts = new WeakMap<Listing, SearchText>();
function searchText(c: Listing): SearchText {
  const known = searchTexts.get(c);
  if (known) return known;
  const full = clean(c.name),
    tagged = instituteTag.exec(full)?.[0] ?? '',
    title = tagged ? full.slice(0, full.length - tagged.length) : full,
    named = stemText(words(title)),
    digits = [
      ...new Set(
        [...named.matchAll(/ (i{1,3}|iv)(?= |$)/g)]
          .map(match => parts.get(match[1] ?? '') ?? '')
          .filter(Boolean)
      ),
    ],
    languages = scriptLanguages
      .filter(([native, latin]) => named.includes(native) && !named.includes(latin))
      .map(([, latin]) => latin),
    // "ai in hrm" is spelled out as a whole, where the name has "AI".
    spelled =
      / ai /.test(' ' + named + ' ') && !named.includes('artificial') ? shortForms.get('ai') : '',
    name = [named, ...digits, ...languages, spelled].filter(Boolean).join(' '),
    nameWords = name.split(' '),
    pairs = nameWords
      .slice(1)
      .map((word, i) => (nameWords[i] ?? '') + word)
      .join(' '),
    core =
      (title.includes('(') ? stemText(words(title.replace(/\([^)]*\)/g, ' '))) : named)
        .replace(opening, '')
        .replace(partNumber, '')
        .replace(partNumber, '') || named,
    teacher = teacherText(c.professor ?? ''),
    institute = [instituteText(c.institute ?? ''), tagged && instituteText(tagged)]
      .filter(Boolean)
      .join(' '),
    text: SearchText = {
      name: ' ' + name + ' ',
      core: ' ' + core + ' ',
      joined: name.replaceAll(' ', ''),
      pairs: pairs ? ' ' + pairs + ' ' : '',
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
/** The score of a name that holds these letters from the start of a word, whatever its spaces. */
function holdsJoined(text: SearchText, joined: string) {
  if (joined.length < 4) return 0;
  const at = text.joined.indexOf(joined);
  if (at < 0) return 0;
  // "database" is the first words of "Data Base Management System".
  let first = '';
  for (const word of text.core.trim().split(' ')) if ((first += word) === joined) return 3.1;
  let letters = 0;
  for (const word of text.name.trim().split(' ')) {
    if (letters === at) return 2.85;
    letters += word.length;
  }
  return 0;
}
/** How well a course fits, from 0 for not at all. */
type Score = (c: Listing, text: SearchText) => number;
/** `initials` scores less for a known short form: "Scientific Computing using Matlab" is SCM by chance. */
function scorer(terms: string[], initials = 3.1): Score {
  const stemmed = terms.map(stem),
    phrase = stemmed.join(' '),
    letters = terms.join(' '),
    joined = stemmed.join(''),
    key = contentKey(stemmed),
    // A lone 1 is a part of a course, not the start of its code.
    starts = stemmed.map(p => ' ' + p + (/^\d\d?$/.test(p) ? ' ' : '')),
    whole = stemmed.map(p => ' ' + p + ' '),
    teacherStarts = terms.map(p => ' ' + p),
    teacherWhole = teacherStarts.map(p => p + ' '),
    code = terms.join(''),
    digits = /^\d{3,}$/.test(code),
    long = phrase.length > 2,
    hasAll = (text: string, needles: string[]) => needles.every(n => text.includes(n)),
    inPairs = (text: SearchText, i: number, prefix = false) => {
      const p = stemmed[i] ?? '';
      return (
        (p.length >= 4 && text.pairs.includes(whole[i] ?? '')) ||
        (prefix && p.length >= 5 && text.pairs.includes(starts[i] ?? ''))
      );
    },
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
    if (!stemmed.every((p, i) => text.every.includes(p) || inPairs(text, i, true))) {
      if (letters.length > 1 && text.initials.startsWith(letters))
        return text.initials === letters ? initials : 2.2;
      const held = holdsJoined(text, joined);
      if (held) return held;
      if (letters.length > 2 && text.initials.includes(letters)) return 2;
      return initialsAndRest(text) ? 1.7 : 0;
    }
    if (key && (text.key ??= contentKey(text.core.trim().split(' '))) === key) return 3.3;
    if (text.core.startsWith(' ' + phrase + ' ') || text.name.startsWith(' ' + phrase + ' '))
      return 3.1;
    if (letters.length > 1 && text.initials === letters) return initials;
    const held = holdsJoined(text, joined);
    if (held >= 3.1) return held;
    if (whole.every((w, i) => text.name.includes(w) || inPairs(text, i))) return 2.85;
    if (held) return held;
    if (text.core.startsWith(' ' + phrase) || text.name.startsWith(' ' + phrase)) return 2.6;
    if (hasAll(text.institute, whole)) return 2.3;
    if (long && hasAll(text.teacher, teacherWhole)) return 2.3;
    if (letters.length > 1 && text.initials.startsWith(letters)) return 2.2;
    if (starts.every((s, i) => text.name.includes(s) || inPairs(text, i, true))) return 2.1;
    if (!long) return 0;
    if (hasAll(text.teacher, teacherStarts)) return 1.9;
    if (hasAll(text.institute, starts)) return 1.8;
    if (starts.every((s, i) => text.every.includes(s) || inPairs(text, i, true))) {
      // "deep learning iit ropar" is a name and an institute, so the name still counts.
      const rest = stemmed.filter((_, i) => {
        const start = starts[i] ?? '';
        return !text.institute.includes(start) && !text.teacher.includes(start);
      });
      // A whole-word institute or teacher match (iitk) beats a prefix collision (iitkgp).
      const prefixOnly = stemmed.some((_, i) => {
        const start = starts[i] ?? '',
          w = whole[i] ?? '';
        return (
          (text.institute.includes(start) || text.teacher.includes(start)) &&
          !text.institute.includes(w) &&
          !text.teacher.includes(w) &&
          !text.name.includes(start) &&
          !inPairs(text, i, true)
        );
      });
      const fit = rest.length && rest.length < terms.length ? scorer(rest)(c, text) : 0;
      return Math.max(1.1, Math.max(1.7, fit - 1.2) - (prefixOnly ? 0.8 : 0));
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
  const end = Math.min(from + 200, courses.length);
  const deadline = performance.now() + 12;
  let next = from;
  while (next < end) {
    const c = courses[next++];
    if (!c) break;
    const text = searchText(c);
    text.tokens ??= guessable(text);
    if (next < end && performance.now() >= deadline) break;
  }
  if (next < courses.length) setTimeout(() => prepareSearch(courses, next));
}
function ranker(courses: Listing[], query: string) {
  // A handful of questions is no more use than none, least of all to someone who asks for a week.
  const questions = askedWeek(query) === undefined ? 0.1 : 0.5;
  let most = 1;
  for (const c of courses) most = Math.max(most, searchText(c).views);
  return function rank(score: Score) {
    const hits: { c: Listing; rank: number }[] = [];
    for (const c of courses) {
      const text = searchText(c),
        found = score(c, text);
      if (found)
        hits.push({
          c,
          rank: found + (c.questionCount >= 10 ? questions : 0) + (0.9 * text.views) / most,
        });
    }
    return hits.sort((a, b) => b.rank - a.rank).map(hit => hit.c);
  };
}
function spellOut(terms: string[]) {
  return terms.flatMap(p => shortForms.get(p)?.split(' ') ?? [p]);
}
/** True for a line with a formula, such as P=NP or O(n), whose letters are not words of a name. */
export function hasFormula(query: string) {
  return /[=≠≈≤≥^∈∩∪∑∫√→]|(?:^|[^\p{L}\p{N}])\p{L}\(/u.test(query);
}
function isLetters(term: string) {
  return term.length < 3 && /\p{L}/u.test(term) && !smallWords.test(term);
}
export function searchCatalog(courses: Listing[], asked: string) {
  // A SWAYAM page is called "Real Analysis I - Course", and some names do have "course" in them.
  const query = asked.replace(/ [-–|] course\b.*/i, '');
  const code = /(?:^|\D)(\d{9})(?!\d)/.exec(query)?.[1],
    coded = code && courses.find(c => c.code === code);
  if (coded) return [coded];
  const terms = searchWords(query).split(' ').filter(Boolean);
  // No course name is this long, so it is a pasted question.
  if (!terms.length || terms.length > 30) return [];
  if (hasFormula(query) && terms.some(isLetters)) return [];
  const rank = ranker(courses, query);
  function exact(terms: string[]) {
    const spelledOut = spellOut(terms);
    if (spelledOut.join() === terms.join()) return rank(scorer(terms));
    const typed = scorer(terms, 2.6),
      spelled = scorer(spelledOut);
    return rank((c, text) => Math.max(typed(c, text), spelled(c, text)));
  }
  const named = terms.filter(p => !honorifics.test(p));
  if (!named.length) return exact(terms);
  const tries = [named],
    kept = withoutStudyWords(named),
    last = kept.at(-1) ?? '';
  // "best course for machine learning" needs no course with "for" in its name.
  const meaning = kept.filter(p => !smallWords.test(p));
  if (meaning.length < named.length) tries.push(meaning.length ? meaning : kept);
  // Someone still typing "iot week 3" is at "iot we", which should keep showing the course.
  const typing =
    /^20\d?$/.test(last) ||
    studyWords.some(w => w.startsWith(last)) ||
    (/^(?:week|assignment)$/.test(terms.at(-2) ?? '') && counted.some(w => w.startsWith(last)));
  if (kept.length > 1 && typing) tries.push(kept.slice(0, -1));
  for (const attempt of tries) {
    const hits = attempt.length ? exact(attempt) : [];
    if (hits.length) return hits;
  }
  const base = meaning.length ? meaning : kept,
    expanded = spellOut(base).filter(p => !smallWords.test(p));
  if (expanded.length && expanded.join() !== base.join()) {
    const hits = guess(expanded, rank);
    if (hits.length) return hits;
  }
  const hits = guess(base, rank);
  if (hits.length) return hits;
  // "python fir data science". By now `places` has the words of every course, such as "ai".
  const sure = base.filter(p => places.has(p) || !nearSmallWord(p));
  return sure.length && sure.length < base.length ? exact(sure) : [];
}
const vocabulary: string[] = [];
const places = new Map<string, number>();
function placeOf(word: string) {
  let place = places.get(word);
  if (place === undefined) {
    place = vocabulary.push(word) - 1;
    places.set(word, place);
  }
  return place;
}
/** "database" is two words in some names, so neighbours in the name count as one word too. */
function guessable(text: SearchText) {
  const name = text.name.trim().split(' ');
  return text.every
    .trim()
    .split(' ')
    .concat(name.slice(1).map((word, i) => (name[i] ?? '') + word))
    .map(placeOf);
}
/** Reads each word as the nearest one the course has. Only for when nothing matches as typed. */
function guess(terms: string[], rank: (score: Score) => Listing[]) {
  if (!terms.some(p => p.length >= 4)) return [];
  const stemmed = terms.map(stem),
    seen = terms.map((): (number | undefined)[] => []),
    scorers = new Map<string, Score>();
  function distance(i: number, word: string) {
    const p = terms[i] ?? '',
      s = stemmed[i] ?? p,
      d1 = slips(s, word);
    if (d1 === 0) return 0;
    const d2 = s !== p ? slips(p, word) : undefined;
    const best = d1 !== undefined && d2 !== undefined ? Math.min(d1, d2) : (d1 ?? d2);
    if (best !== undefined) return best;
    return p.length === 3 &&
      word.length === 4 &&
      p.charCodeAt(0) === word.charCodeAt(0) &&
      editDistance(p, word, 1) <= 1
      ? 1
      : undefined;
  }
  return rank((c, text) => {
    const tokens = (text.tokens ??= guessable(text)),
      read: string[] = [];
    let wrong = 0;
    for (let i = 0; i < terms.length; i++) {
      const known = seen[i] ?? [];
      let nearest = '',
        fewest = Infinity;
      for (const place of tokens) {
        const word = vocabulary[place] ?? '',
          found = (known[place] ??= distance(i, word) ?? Infinity);
        if (found < fewest) {
          nearest = word;
          fewest = found;
          if (!found) break;
        }
      }
      if (!nearest) return 0;
      read.push(nearest);
      wrong += fewest;
    }
    const phrase = read.join(' ');
    let score = scorers.get(phrase);
    if (!score) scorers.set(phrase, (score = scorer(read)));
    const found = score(c, text);
    return found && Math.max(0.1, found - 0.15 * wrong);
  });
}
/** The word of a course that a misspelled one comes closest to, or the word itself. */
function nearest(p: string) {
  let word = p,
    fewest = Infinity;
  for (const known of vocabulary) {
    const wrong = slips(p, known) ?? Infinity;
    if (wrong < fewest) {
      word = known;
      fewest = wrong;
    }
  }
  return word;
}
/** Courses that hold some of the words, the rarest counting most. For when none holds them all. */
export function closeCourses(courses: Listing[], query: string, answered = false) {
  const formula = hasFormula(query);
  const terms = [
    ...new Set(
      spellOut(withoutStudyWords(searchWords(query).split(' ')))
        .filter(p => p && !smallWords.test(p) && !honorifics.test(p) && !(formula && p.length < 3))
        .map(stem)
    ),
  ].slice(0, 12);
  // "database" is two words in some names.
  // The N. P. of a teacher is not the NP of a question.
  const holds = ({ name, every, pairs }: SearchText, needle: string) =>
    (needle.length > 4 ? every : name).includes(needle) || pairs.includes(needle);
  const holding = (needle: string) => courses.filter(c => holds(searchText(c), needle)).length;
  const needles = terms.map(p => {
    const whole = ' ' + p + ' ';
    if (p.length < 4 || holding(whole)) return whole;
    return ' ' + (holding(' ' + p) ? p : nearest(p));
  });
  const held = needles.map(holding);
  // NP hard is about its questions, and not about hardware.
  if (answered && held.some((n, i) => !n && (terms[i] ?? '').length < 3)) return [];
  const weights = held.map(n => n && Math.log(1 + courses.length / n));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  if (!total) return [];
  return ranker(
    courses,
    query
  )(
    (_, text) =>
      (6 * weights.reduce((sum, w, i) => sum + (holds(text, needles[i] ?? '') ? w : 0), 0)) / total
  );
}
