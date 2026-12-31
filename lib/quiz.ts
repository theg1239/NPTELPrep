import type { Assignment, CourseDocument, Question, TypedAnswer } from './course-data';

import { inOrder } from './tidy-question';
import { gradable, playableWeeks } from './validate';
export { gradable };

export type QuizQuestion = Question & { week: number; version?: string };
function normalize(text: string) {
  return text
    .trim()
    .replace(/[‐‑‒–—−﹣－]/g, '-')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** Lists such as [2, 1, 0] and formulas such as (Q + R)' mean the same without the spaces, and a list without its outer brackets. */
function unspaced(text: string) {
  return normalize(text)
    .replace(/([\p{L}\p{N})\]}])\.(?= |$)/gu, '$1')
    .replace(/ ?([,=+*/'()[\]-]) ?/g, '$1')
    .replace(/^\[([^[\]]*)\]$/, '$1');
}

/**
 * An answer in words, without its article, plural ending, accents, spaces or hyphens. Vapour and
 * digitisation are spelled the American way, as in vapor and digitization.
 */
function word(text: string) {
  return unspaced(text)
    .normalize('NFD')
    .replace(/([a-z])\p{M}+/gu, '$1')
    .replace(/^(?:an?|the) (?=.)/, '')
    .replace(/([a-z]{2})our/g, '$1or')
    .replace(/([iy])s(?=e|ing|ation)/g, '$1z')
    .replace(/([bt])re\b/g, '$1er')
    .replace(/([a-z])[ -](?=[a-z])/g, '$1')
    .replace(/([a-z]{3})s$/, '$1');
}

/** Writes b), "option B", "B. 10 N" and T, F, T or 1 2 3 the way the answer does: B, TFT and 1,2,3. */
function likeAnswer(input: string, answer: string) {
  if (/^[A-L]$/i.test(answer.trim()))
    return input.trim().replace(/^(?:option )?\(?([a-l])(?:\)|[).:] .*)?$/i, '$1');
  if (/^(?:[A-L]{2,}|[TF]{2,})$/.test(answer) && /^[a-z](?:[\s,;]+[a-z])+$/i.test(input.trim()))
    return input.replace(/[\s,;]+/g, '');
  if (/^[^\s,]+(?:, ?[^\s,]+)+$/.test(answer) && !input.includes(','))
    return input.trim().replace(/\s+/g, ',');
  return input;
}

function decimals(value: string) {
  const [mantissa = '', exponent = '0'] = value.split('e');
  return Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent));
}

const digits =
  '(?:\\d+|\\d{1,3}(?:[, ]\\d{3})+|\\d{1,2}(?:[, ]\\d{2})+[, ]\\d{3})(?:\\.\\d*)?|\\.\\d+';
const quantity = new RegExp(
  `^([+-]?) ?(${digits})(?: ?e([+-]?\\d+)| ?[x*·] ?10 ?\\^? ?([+-]?\\d+)| ?\\^ ?([+-]?\\d+)| ?/ ?(${digits}))?` +
    `(?: ?([a-zμωε°%][^ ]*(?: [a-zμωε°][^ ]*){0,3}))?$`
);
const counted =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' '
  );

/** Reads 1,200 N, 3/4, 2.5 x 10^-3, 10³, 72° and four as numbers. 3/4 and 10³ have no last decimal place. */
function readNumber(text: string) {
  const spelled = unspaced(text);
  if (/^(?:∞|inf|infinity|infinite)$/.test(spelled))
    return { value: Infinity, places: 0, unit: '' };
  if (counted.includes(spelled)) return { value: counted.indexOf(spelled), places: 0, unit: '' };
  const input = normalize(
    text
      .replace(/\^?\s*([⁺⁻]?[⁰¹²³⁴-⁹]+)/g, '^$1')
      .normalize('NFKC')
      .replaceAll('×', 'x')
  )
    .replace(/^(?:[a-zμω]\w{0,3} ?)?[=≈~] ?/, '')
    .replace(/(\d)\.$/, '$1')
    .replace(/(\^ ?)\(([+-]? ?\d+)\)/g, '$1$2')
    .replace(/([e^]) ?([+-]) ?(?=\d)/g, '$1$2');
  const match = quantity.exec(input);
  if (!match) return null;
  const [, sign = '', whole = '', e, scale, power, below, unit = ''] = match;
  const raw = sign + whole.replace(/[, ]/g, '') + 'e' + (e ?? scale ?? '0');
  const divisor = below === undefined ? 1 : Number(below.replace(/[, ]/g, ''));
  if (!divisor) return null;
  const size = Number(raw.replace(/^[+-]/, '')) ** Number(power ?? 1);
  return {
    value: ((sign === '-' ? -1 : 1) * size) / divisor,
    places: below === undefined && power === undefined ? decimals(raw) : Infinity,
    unit: units(unit)
      .replace(/\.$/, '')
      .replace(/[ ^{}]|[-.·*](?=[a-zμωε])/g, ''),
  };
}

const symbols: Record<string, string> = {
  tera: 't',
  giga: 'g',
  kilo: 'k',
  mega: 'm',
  deci: 'd',
  centi: 'c',
  milli: 'm',
  micro: 'μ',
  nano: 'n',
  pico: 'p',
  volt: 'v',
  ampere: 'a',
  amp: 'a',
  watt: 'w',
  ohm: 'ω',
  newton: 'n',
  hertz: 'hz',
  joule: 'j',
  pascal: 'pa',
  gram: 'g',
  meter: 'm',
  metre: 'm',
  liter: 'l',
  litre: 'l',
  second: 's',
  sec: 's',
  radian: 'rad',
  decibel: 'db',
  farad: 'f',
  henry: 'h',
  tesla: 't',
};

/** Writes the names of units as their symbols: kilo newton as kn, degrees as °. */
function units(text: string) {
  return text
    .replace(/\b(?:deg(?:ree)?s? ?)?celsius\b/g, '°c')
    .replace(/\bdeg(?:ree)?s?\b/g, '°')
    .replace(/\bper ?cent(?:age)?\b/g, '%')
    .replace(/ ?\bper\b(?! ?unit) ?/g, '/')
    .replace(/\bmicrons?\b/g, 'μm')
    .replace(/\bkelvins?\b/g, 'k')
    .replace(/\b(?:hours?|hrs?)\b/g, 'h')
    .replace(/\b(?:minutes?|mins?)\b/g, 'min')
    .replace(/\brads?\b/g, 'rad')
    .replace(/\bu(?=(?:[mhfasvwε]|sec)\b)/g, 'μ')
    .replace(
      /(^|[^a-z])(tera|giga|kilo|mega|deci|centi|milli|micro|nano|pico)?([kmnpμ]?)[ -]?(volt|ampere|amp|watt|ohm|newton|hertz|joule|pascal|gram|meter|metre|liter|litre|second|sec|radian|decibel|farad|henry|tesla)s?(?![a-z])/g,
      (_, before: string, prefix: string | undefined, letter: string, name: string) =>
        before + (prefix ? symbols[prefix] : letter) + (symbols[name] ?? name)
    )
    .replace(/\b(?:cubic|cu\.?) ([a-zμ]+)\b/g, '$13')
    .replace(/\b(?:square|sq\.?) ([a-zμ]+)\b/g, '$12');
}

const blank = '_{2,}|\\.{3,}|-{3,}|…';
const anyUnit = '(?:[kmgμnp]?(?:n[ .·*-]?m|pa|n|v|a|w|hz|m|s|g|j|f|h|ω|ev|var?)|rad|db[vwm]?|pu|°)';

/** Finds what comes right after "in", after a blank or alone in brackets, as in "(in kN)", "R (Ω)" or "____ mm". */
function asked(name: string) {
  return new RegExp(
    `(?:(?:\\bin(?: the| terms of)?|${blank}) *\\(? *${name}|\\( *${name} *\\))(?![a-zμωε])`
  );
}

function unitForms(unit: string) {
  const forms = [unit];
  const reciprocal = unit.includes('/')
    ? unit.replace(/\/([a-zμωε]+)(\d+)?$/, (_, u: string, n?: string) => u + '-' + (n ?? '1'))
    : unit.replace(
        /([a-zμωε]+)-(\d+)$/,
        (_, u: string, n: string) => '/' + u + (n === '1' ? '' : n)
      );
  if (reciprocal !== unit) forms.push(reciprocal);
  if (unit === 'c') forms.push('°c');
  return forms;
}

/** True when the answer may carry this unit: the question asks for it, or only gives quantities in it. */
function allows(question: string, unit: string) {
  const text = units(
    question
      .replace(/\bin an? /g, ' ')
      .replace(/__(?=[a-z])/gi, '__ ')
      .replace(/\\mu\b/g, 'μ')
      .replace(/\\Omega\b/g, 'ω')
      .replace(/\\(?:var)?epsilon\b/g, 'ε')
      .replace(/\\(?:circ|degree)\b/g, '°')
      .replace(/\\cdot\b/g, '·')
      .replace(/\\times\b/g, '×')
      .replace(/\\[,;! ]/g, ' ')
      .replace(/\\(?:text|mathrm|mathbf)\b *(?:\{([^{}]*)\})?/g, '$1')
      .replace(/\^\{([^{}]*)\}/g, '^$1')
      .replace(/\\[dt]?frac *\{([^{}]*)\} *\{([^{}]*)\}/g, '$1/$2')
      .replace(/[$\\{}^]/g, '')
      .normalize('NFKC')
      .toLowerCase()
  ).replace(
    new RegExp(`(\\bin|${blank}) *\\(? *(?:(?:the )?order of )?(?:[x×] *)?10[+-]?\\d+ *`, 'g'),
    '$1 '
  );
  if (unit === '%') return /(?:^|[^\d\s])\s*%/.test(text);
  return unitForms(unit).some(form => {
    const name = Array.from(form, c => c.replace(/[\\^$.*+?()[\]{}|/]/, '\\$&')).join('[ .·*-]?');
    return (
      asked(name).test(text) ||
      (!asked(anyUnit).test(text) && new RegExp(`\\d *${name}(?![a-zμωε])`).test(text))
    );
  });
}

function matchesNumber(answer: number, typed: { value: number; places: number }) {
  if (Number.isInteger(answer)) return typed.value === answer;
  const precision = decimals(String(answer));
  if (typed.places < precision) return false;
  if (typed.value === answer) return true;
  if (precision > 100) return false;
  const rounded = new Intl.NumberFormat('en-IN', {
    useGrouping: false,
    maximumFractionDigits: precision,
  }).format(typed.value);
  return Number(rounded) === answer;
}

/** The power of ten the question prints after its blank or "in", as in "____ × 10^12" or "(in × 10^-3 mm)". */
function printedPower(question: string) {
  const scope = question.split(/\bThis question:/i).at(-1) ?? question;
  const match =
    /(?:_{2,}[\s$]*(?:\\times|\\mathrm\{x\}|[x×])|\bin\s*(?:(?:the\s+)?order\s+of\s*)?\$?\s*(?:\\times|\\mathrm\{x\}|[x×])?)[\s$]*10\s*(?:\^\s*\{?([+-]?\d+)\}?|<sup>([+-]?\d+)<\/sup>|([⁻⁺]?[⁰¹²³⁴-⁹]+))/i.exec(
      scope
    );
  const raw = match?.[1] ?? match?.[2] ?? match?.[3];
  return raw ? Number(raw.normalize('NFKC').replaceAll('−', '-')) : 0;
}

function accepts(answer: TypedAnswer, input: string, question: string) {
  const known = answer.type === 'text' ? readNumber(answer.value) : null;
  if (answer.type === 'text' && !known) {
    const right = word(answer.value);
    const given = word(likeAnswer(input, answer.value));
    return (
      given === right || (/^(?:true|false|yes|no)$/.test(right) && given === right.slice(0, 1))
    );
  }
  const typed = readNumber(input);
  if (!typed) return false;
  const { value, places, unit } = typed;
  const matches = (value: number, places: number) =>
    answer.type === 'range'
      ? answer.min <= value && value <= answer.max
      : matchesNumber(answer.type === 'number' ? answer.value : (known?.value ?? NaN), {
          value,
          places,
        });
  if (unit && unit !== known?.unit && !allows(question, unit))
    return unit === '%' && matches(value / 100, places + 2);
  const power = printedPower(question);
  return (
    matches(value, places) ||
    (power !== 0 && matches(Number((value / 10 ** power).toPrecision(12)), Infinity))
  );
}

export function grade(question: Question, answer: { selectedOptions: number[]; text: string }) {
  if (!gradable(question)) return false;
  if (question.kind === 'text') {
    const input = normalize(answer.text);
    return input.length > 0 && question.answers.some(value => accepts(value, input, question.text));
  }
  const selected = new Set(answer.selectedOptions.map(i => question.options[i]?.label));
  const right = question.answers.filter(label => selected.has(label)).length;
  // A question with round buttons can accept any one of several options.
  return selected.size === right && right === (question.multiple ? question.answers.length : 1);
}

/** Text for places that cannot draw x<sub>1</sub>, such as a search result or a voice. */
export function untagged(text: string) {
  return text.replace(/<br\s*\/?>/gi, ' ').replace(/<\/?(?:sub|sup|i|u)>/g, '');
}

/** 1e-8 as 1 × 10⁻⁸. Numbers that are not too small or too large to write out stay as they are. */
function written(value: number) {
  const [mantissa, exponent] = String(value).split('e');
  if (!exponent) return String(value);
  const raised = exponent
    .replace('+', '')
    .replace('-', '⁻')
    .replace(/\d/g, digit => '⁰¹²³⁴⁵⁶⁷⁸⁹'.charAt(Number(digit)));
  return mantissa + '\u00a0×\u00a010' + raised;
}

export function answerText(question: Question) {
  if (question.kind === 'text') {
    // 0,4,5 and 0, 4, 5 are marked alike, so one of them is enough.
    const forms = new Map<string, string>();
    for (const a of question.answers) {
      const shown =
        a.type === 'range'
          ? 'any number from ' + written(a.min) + ' to ' + written(a.max)
          : a.type === 'number'
            ? written(a.value)
            : a.value;
      const form = a.type === 'text' ? word(shown) : shown;
      if (!forms.has(form)) forms.set(form, shown);
    }
    return [...forms.values()].join(' or ');
  }
  return question.options
    .filter(option => question.answers.includes(option.label))
    .map(option => option.text || option.figure?.alt || option.label)
    .join(question.multiple ? ', ' : ' or ');
}

export function toggleOption(question: Question, selected: number[], index: number) {
  if (question.kind !== 'choice' || !question.multiple) return [index];
  return selected.includes(index) ? selected.filter(i => i !== index) : [...selected, index];
}

export function questionId(question: QuizQuestion) {
  return question.week + '-' + question.number;
}

/**
 * Tells two questions with the same number apart. A corrected set can put another question, or the
 * same options in another order, under a number a student has already answered.
 */
export function questionVersion(question: Question) {
  const parts = [question.kind, question.text || question.figures?.[0]?.key];
  if (question.kind === 'choice')
    parts.push(...question.options.map(option => option.text || option.figure?.key));
  let hash = 0;
  for (const letter of parts
    .join('\n')
    .replace(/[\s$\\{}]+/g, '')
    .toLowerCase())
    hash = Math.imul(hash ^ (letter.codePointAt(0) ?? 0), 0x01000193) + 1;
  return (hash >>> 0).toString(36);
}

/** What it takes to mark an answer. Only a typed number needs the wording, for the unit it asks for. */
export function markable(input: Question, week: number): QuizQuestion {
  // Saved answers are positions in the order shown.
  const question = inOrder(input);
  const version = questionVersion(question);
  if (question.kind === 'text') {
    const numeric = question.answers.some(a => a.type !== 'text' || readNumber(a.value) !== null);
    const { kind, number, answers } = question;
    return {
      kind,
      number,
      text: numeric ? question.text : '?',
      answers,
      week,
      version,
    };
  }
  const { kind, number, multiple, options, answers } = question;
  const labels = options.map(({ label }) => ({ label, text: '' }));
  return { kind, number, text: '?', multiple, options: labels, answers, week, version };
}

export function weekNumber(value: unknown) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,8})$/.test(value) ? Number(value) : undefined;
}

export function practiceWeek(course: CourseDocument, requested: unknown) {
  const week = requested === undefined ? playableWeeks(course)[0] : weekNumber(requested);
  if (week === undefined || !course.weeks.includes(week)) return null;
  const questions = course.assignments
    .filter(a => a.week === week)
    .flatMap(a => a.questions.filter(gradable));
  return questions.length ? { week, questions } : null;
}

/** A week can lose its questions until they are read again, so its address leads to its course for now. */
export function lostWeek(requested: unknown, maxWeek = 16) {
  const week = weekNumber(requested);
  return week !== undefined && week <= Math.max(16, maxWeek);
}

// "as in Q. 12", "for the case described in Question-5", "answer from Q2 to Q4".
const byNumber = [
  /\b(?:in|from|to|for|as|with|of|on|per|by|and|given|refer|following|using|consider|considering|continuing|revisit|solve)\s+(?:the\s+)?(?:data\s+)?(?:questions?|problems?)\s*(?:no\.?|numbers?|#)?[\s.(-]*\d{1,3}\b/i,
  /\b(?:[Ii]n|[Ff]rom|[Tt]o|[Ff]or|[Aa]s|[Ww]ith|[Oo]f|[Oo]n|[Pp]er|[Bb]y|[Aa]nd|[Gg]iven|[Rr]efer|[Uu]sing|[Cc]onsider|[Ss]olve)\s+(?:the\s+)?Q(?:ue|ues)?\.?\s*(?:[Nn]os?\.?)?[\s.(-]*\d{1,2}\b/,
];
// "the above circuit" in the opening words has nothing above it. Later on it is part of the question.
const above =
  /^[^.?!:;\n]{0,70}\b(?:(?:above|previous|earlier|preceding)(?:[- ](?:mentioned|given|stated|described|defined|shown))?(?: (?!the |and )[\w-]+){0,2} (?:examples?|exercise|case|system|data|tables?|figures?|diagram|circuit|statements?|code|program|scenario|passage|charts?|graph|equations?|configuration|information|network|model|matrix|function|plot|map|situation|signal|reaction|schedule|truss|beam|frame|tree|assumptions?|conditions?|results?|answer|list|flow)\b|(?:as|in the) above\b)/i;

/** True when a question cannot be answered without another one, which a mixed quiz does not show. */
export function needsContext({ text, figures }: Pick<Question, 'text' | 'figures'>) {
  return (
    /\b(?:previous|above|preceding|earlier|last)\s+(?:\w+\s+)?(?:questions?|problems?)\b/i.test(
      text
    ) ||
    byNumber.some(reference => reference.test(text)) ||
    (!figures?.length && above.test(text))
  );
}

export function attemptSeed(value: unknown) {
  return typeof value === 'string' && /^[a-f0-9]{8}$/.test(value) ? parseInt(value, 16) : undefined;
}

/** Reads "1-4,1-7". With a version, as in "1-4.8ko2ab", a question is found under its new number. */
function listed(value: string | string[], questions: QuizQuestion[]) {
  const id = '\\d{1,9}-\\d{1,9}(?:\\.[a-z0-9]{1,9})?';
  if (typeof value !== 'string' || value.length > 16000) return [];
  if (!new RegExp(`^${id}(?:,${id})*$`).test(value)) return [];
  const byId = new Map(questions.map(q => [questionId(q), q]));
  const byVersion = value.includes('.')
    ? new Map(questions.map(q => [q.week + '.' + questionVersion(q), q]))
    : byId;
  const items = value.split(',').map(item => {
    const [number = '', version] = item.split('.');
    const own = byId.get(number);
    const exact =
      own && (version === undefined || questionVersion(own) === version)
        ? own
        : byVersion.get(number.split('-')[0] + '.' + version);
    return { own, exact };
  });
  const claimed = new Set(items.flatMap(({ exact }) => exact ?? []));
  const found = items.flatMap(({ own, exact }) => exact ?? (own && !claimed.has(own) ? own : []));
  return [...new Set(found)];
}

/** The same for two copies of a question, which some courses set again in a later week. */
function copyKey(question: Question) {
  const plain = (text: string) => text.replace(/[\s$\\{}]+|[.:;,?]+\s*$/g, '').toLowerCase();
  const parts = [plain(question.text), ...(question.figures ?? []).map(figure => figure.key)];
  // Two questions can look alike when a scan lost what sets them apart. Their answers still differ.
  if (question.kind === 'text') parts.push(plain(answerText(question)));
  else
    parts.push(
      ...question.options
        .map(
          o =>
            plain(o.text) + (o.figure?.key ?? '') + (question.answers.includes(o.label) ? '\t' : '')
        )
        .sort()
    );
  return parts.join('\n');
}

export function selectQuiz(
  assignments: Assignment[],
  params: Record<string, string | string[] | undefined>
) {
  const raw = params['weeks'],
    review = params['review'],
    resumed = params['ids'],
    count = params['count'] ?? '10';
  const weeks = typeof raw === 'string' && raw.length <= 500 ? raw.split(',').map(weekNumber) : [];
  const questions = assignments
    .filter(a => raw === undefined || (!weeks.includes(undefined) && weeks.includes(a.week)))
    .flatMap(a => a.questions.filter(gradable).map(q => ({ ...q, week: a.week })));
  if (review !== undefined)
    return { mode: 'mistakes' as const, questions: listed(review, questions) };
  const mode = params['style'] === 'exam' ? ('exam' as const) : ('practice' as const);
  if (resumed !== undefined) return { mode, questions: listed(resumed, questions) };
  if (typeof count !== 'string' || !['10', '20', '50', 'all'].includes(count))
    return { mode, questions: [] };
  const pool = questions.filter(q => !needsContext(q));
  const limit = count === 'all' ? questions.length : Number(count);
  // In a few weeks every question builds on the one before, so they only work together and in order.
  if (!pool.length) return { mode, questions: questions.slice(0, limit) };
  const selected: QuizQuestion[] = [],
    copies = new Set<string>();
  let seed = attemptSeed(params['attempt']) ?? Math.floor(Math.random() * 2 ** 32);
  while (pool.length && selected.length < limit) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const index = Math.floor((seed / 2 ** 32) * pool.length),
      picked = pool[index],
      last = pool.pop();
    const key = picked && copyKey(picked);
    if (key && !copies.has(key)) {
      copies.add(key);
      selected.push(picked);
    }
    if (last && index < pool.length) pool[index] = last;
  }
  return { mode, questions: selected };
}
