import type { Assignment, CourseDocument, Question, TypedAnswer } from './course-data';

import { findAgain, plain, versioned } from './question-version';
import { inOrder } from './tidy-question';
import { gradable, playableWeeks } from './validate';
export { gradable };

export type QuizQuestion = Question & {
  week: number;
  version?: string;
  /** Its earlier versions, as `Former` has them. */
  was?: readonly string[];
};
function normalize(text: string) {
  return (
    text
      .trim()
      // The digits of nine Indian scripts sit at the same places, 128 apart.
      .replace(/[०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯]/g, d => String((d.charCodeAt(0) & 127) - 102))
      .replace(/[‐‑‒–—−﹣－]/g, '-')
      // An iPhone types these in place of the straight ones, also in a line of code.
      .replace(/[‘’‛′]/g, "'")
      .replace(/[“”„″]/g, '"')
      .replace(/\s+/g, ' ')
      .toLowerCase()
  );
}

/** Lists such as [2, 1, 0] and formulas such as (Q + R)' mean the same without the spaces, and a list without its outer brackets. */
function unspaced(text: string) {
  return normalize(text)
    .replace(/([\p{L}\p{N})\]}])\.(?= |$)/gu, '$1')
    .replace(/ ?([,;=+*/'()[\]<>-]) ?/g, '$1')
    .replace(/^\[([^[\]]*)\]$/, '$1');
}

const greek = Object.fromEntries(
  'α alpha β beta γ gamma δ delta ε epsilon η eta θ theta λ lambda μ mu ν nu π pi ρ rho σ sigma τ tau φ phi χ chi ψ psi ω omega'
    .split(' ')
    .map((letter, i, all) => [letter, all[i + 1] ?? ''])
);

/** Writes α, ≤, x² and H₂ with the keys every keyboard has. */
function keyed(text: string) {
  return text
    .replace(/\^?([⁺⁻]?[⁰¹²³⁴-⁹]+)/g, '^$1')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[α-ω]/g, letter => greek[letter] ?? letter)
    .replace(/≤|=</g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/→/g, '->')
    .replace(/[×·⋅∙]/g, '*')
    .replace(/_(?=\d)/g, '')
    .replace(/_/g, ' ');
}

/**
 * An answer in words, without its article, plural ending, accents, spaces or hyphens. Vapour and
 * digitisation are spelled the American way, as in vapor and digitization.
 */
function word(text: string) {
  return unspaced(keyed(text))
    .normalize('NFD')
    .replace(/([a-z])\p{M}+/gu, '$1')
    .replace(/^(?:an?|the) (?=.)/, '')
    .replace(/([a-z]{2})our/g, '$1or')
    .replace(/([iy])s(?=e|ing|ation)/g, '$1z')
    .replace(/([bt])re\b/g, '$1er')
    .replace(/([a-z])[ -](?=[a-z])/g, '$1')
    .replace(/(\d) (?=[a-z])/g, '$1')
    .replace(/(ss|x|sh|[nrt]ch)es$/, '$1')
    .replace(/([a-z]{3})s$/, '$1')
    .replace(/([a-z]{2})ie$/, '$1y');
}

const germanWords = new Set(
  'und ist nicht kein der das dem den ein eine einen ich Sie wir ihr mit von im auf zu wie wo'.split(
    ' '
  )
);

/** True for an exercise in German, where a lost ending or umlaut is the mistake being tested. */
function inGerman(question: string) {
  if (/\bin German\b|\bBeispiel:|\bheiß(?:en|t)\b/.test(question)) return true;
  const words = question.match(/[\p{L}-]+/gu) ?? [];
  return new Set(words.filter(each => germanWords.has(each))).size > 1;
}

/** A German answer, with ä or ae and ß or ss. Capitals, spaces and hyphens do not count. */
function germanWord(text: string) {
  return unspaced(text)
    .normalize('NFC')
    .replace(/[äöüßé]/g, letter => ({ ä: 'ae', ö: 'oe', ü: 'ue', é: 'e' })[letter] ?? 'ss')
    .replace(/[ -]/g, '');
}

/** How a book prints a German answer: Küche rather than Kueche, der Arm rather than der-Arm. */
function likeBook(text: string) {
  return (/[äöüßé]/i.test(text) ? 2 : 0) + (text.includes(' ') ? 1 : 0);
}

/** Writes b), "option B", "B. 10 N" and T, F, T or 1 2 3 the way the answer does: B, TFT and 1,2,3. */
function likeAnswer(typed: string, answer: string) {
  let input = typed;
  if (!/^(["']).*\1$/.test(normalize(answer))) input = input.replace(/^(["'])(.+)\1[.,;]?$/, '$2');
  if (!/;\s*$/.test(answer)) input = input.replace(/\s*;+$/, '');
  if (/^[TF]{2,}$/.test(answer))
    input = input.replace(/\btrue\b/gi, 't').replace(/\bfalse\b/gi, 'f');
  if (/^[A-L]$/i.test(answer.trim()))
    return input.trim().replace(/^(?:option )?\(?([a-l])(?:\)|[).:] .*)?$/i, '$1');
  if (/^(?:[A-L]{2,}|[TF]{2,})$/.test(answer) && /^[a-z](?:[\s,;]+[a-z])+$/i.test(input.trim()))
    return input.replace(/[\s,;]+/g, '');
  if (/^[^\s,]+(?:, ?[^\s,]+)+$/.test(answer) && !/[,;&→]|->| and /.test(input))
    return input.trim().replace(/\s+/g, ',');
  return input;
}

/** The values of a, b and c, or of (a; b; c) and a -> b -> c. One value alone is no list. */
function listItems(text: string) {
  const items = normalize(keyed(text))
    .replace(/\.$/, '')
    .replace(/^(?:\(([^()]*)\)|\[([^[\]]*)\]|\{([^{}]*)\})$/, '$1$2$3')
    .split(/ ?(?:->|[,;&]) ?(?:and )?| and /);
  return items.length > 1 && items.every(Boolean) ? items : [];
}

/** True when both are the same values in the same order, however the values are set apart. */
function sameList(input: string, answer: string, plain = word) {
  const right = listItems(answer);
  if (!right.length) return false;
  let given = listItems(input);
  // S,A,C is also written SAC and S-A-C. In digits, 123 may be a number.
  if (
    !given.length &&
    right.every(item => /^[a-z]$/.test(item)) &&
    /^[a-z](?:-?[a-z])+$/.test(input)
  )
    given = Array.from(input.replaceAll('-', ''));
  if (given.length !== right.length) return false;
  const same = (order: string[]) =>
    order.every((item, i) => {
      const other = given[i] ?? '';
      if (plain(item) === plain(other)) return true;
      const key = readNumber(item),
        typed = readNumber(other);
      return !!key && !!typed && key.unit === typed.unit && matchesNumber(key.value, typed);
    });
  // "Emojis and emoticons" has no order.
  const pair = right.length === 2 && / and /i.test(answer) && !/[\d,;]/.test(answer);
  return same(right) || (pair && same([...right].reverse()));
}

function decimals(value: string) {
  const [mantissa = '', exponent = '0'] = value.split('e');
  return Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent));
}

const digits =
  '(?:\\d+|\\d{1,3}(?:[, ]\\d{3})+|\\d{1,2}(?:[, ]\\d{2})+[, ]\\d{3})(?:\\.\\d*)?|\\.\\d+';
const quantity = new RegExp(
  `^([+-]?) ?(${digits})(?: ?e([+-]?\\d+)| ?[x*·] ?10 ?\\^? ?([+-]?\\d+)| ?\\^ ?([+-]?\\d+)| ?/ ?(${digits}))?` +
    `(?: ?([a-zåμωε°%₹$][^ ]*(?: [a-zμωε°₹$][^ ]*){0,3}))?$`
);
const counted =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(
    ' '
  );

/** Leaves the number of "Ans: 5", "(-5)", "minus 5" and "5 only". */
function bare(text: string) {
  return normalize(text)
    .replace(/^(?:the )?(?:ans(?:wer)?|approx(?:imately)?|about)\b[ .]*(?:is )?/, '')
    .replace(/ (?:only|approx(?:imately)?)\.?$/, '')
    .replace(/^\(([^()]*)\)$/, '$1')
    .replace(/^(?:minus|negative) ?(?=[\d.])/, '-')
    .replace(/^plus ?(?=[\d.])/, '');
}

/** Writes 0,5 as 0.5. In 1,234 the comma sets thousands apart, but no number starts with 0,. */
function pointed(text: string) {
  return text.replace(
    /^([+-]?(?:0(?=,\d)|\d+(?=,(?:\d{1,2}|\d{4,})(?![\d,])))),(\d+)(?![\d,])/,
    '$1.$2'
  );
}

/**
 * Reads 1,200 N, 3/4, 1½, 2.5 x 10^-3, 10³, 72°, Rs 500 and four as numbers. 3/4 and 10³ have no
 * last decimal place.
 */
function readNumber(entry: string) {
  const [, currency = '', text = ''] =
    /^(₹|(?:rs\b\.?|inr\b|\$|usd\b)(?= ?[-\d.]))? ?(.*?)(?: ?\/-)?$/.exec(bare(entry)) ?? [];
  const spelled = unspaced(text);
  if (/^(?:∞|inf|infinity|infinite)$/.test(spelled))
    return { value: Infinity, places: 0, unit: '' };
  if (counted.includes(spelled)) return { value: counted.indexOf(spelled), places: 0, unit: '' };
  const input = normalize(
    text
      .replace(/(\d) ?(?=[¼-¾⅐-⅞])/g, '$1 ')
      .replace(/\^?\s*([⁺⁻]?[⁰¹²³⁴-⁹]+)/g, '^$1')
      .replace(/[º˚]/g, '°')
      .normalize('NFKC')
      .replaceAll('×', 'x')
      .replaceAll('⁄', '/')
      .replaceAll('**', '^')
  )
    .replace(/^(?:[a-zμω]\w{0,3} ?)?[=≈~:] ?/, '')
    .replace(
      /^([+-]?)(\d+) (\d{1,2}) ?\/ ?(\d+)$/,
      (_, sign: string, whole: string, above: string, below: string) =>
        sign + (Number(whole) * Number(below) + Number(above)) + '/' + below
    )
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
    unit: units([currency, unit].filter(Boolean).join(' '))
      .replace(/\.$/, '')
      .replace(/[ ^{}()]|[-.·*](?=[a-zμωε])/g, ''),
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

const otherNames: Record<string, string> = {
  gm: 'g',
  gms: 'g',
  kgs: 'kg',
  cms: 'cm',
  kms: 'km',
  mtr: 'm',
  mtrs: 'm',
  lit: 'l',
  ltr: 'l',
  ltrs: 'l',
  lts: 'l',
  cc: 'cm3',
  cumec: 'm3/s',
  cumecs: 'm3/s',
  mps: 'm/s',
  kmph: 'km/h',
  kmh: 'km/h',
  kph: 'km/h',
  mph: 'mi/h',
  mile: 'mi',
  miles: 'mi',
  mole: 'mol',
  moles: 'mol',
  yr: 'year',
  yrs: 'year',
  years: 'year',
  lac: 'lakh',
  lacs: 'lakh',
  lakhs: 'lakh',
  cr: 'crore',
  crores: 'crore',
};

/** Writes the names of units as their symbols: kilo newton as kn, degrees as °. */
function units(text: string) {
  return (
    text
      .replace(/\b(?:deg(?:ree)?s? ?)?celsius\b/g, '°c')
      .replace(/\bdeg(?:ree)?s?(?=c?\b)/g, '°')
      // The ° of $60^oC$ is a letter.
      .replace(/(^|[^a-z])o ?c(?![a-z])/g, '$1°c')
      .replace(/\b(?:per ?cent(?:age)?|pct)\b/g, '%')
      .replace(/ ?\bper\b(?! ?unit) ?/g, '/')
      .replace(/\bmicrons?\b/g, 'μm')
      .replace(/å(?:ngstr[oö]ms?)?|\bangstroms?\b|\baa\b|\ba°/g, 'å')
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
      .replace(/\b(?:cubic |cu\.? ?(?=[ckm]?m\b))([a-zμ]+)\b/g, '$13')
      .replace(/\b(?:square |sq\.? ?(?=[ckm]?m\b))([a-zμ]+)\b/g, '$12')
      .replace(/(^|[^a-z])([a-z]+)(?![a-z])/g, (whole, before: string, name: string) =>
        Object.hasOwn(otherNames, name) ? before + otherNames[name] : whole
      )
      .replace(/\brev(?:olution)?s?\/min\b/g, 'rpm')
      .replace(/(^|[^a-z])n\/mm\^?2(?!\w)/g, '$1mpa')
      .replace(/(^|[^a-z])(k?)n\/m\^?2(?!\w)/g, '$1$2pa')
      .replace(/₹|\b(?:rs|inr|rupees?)\b\.?/g, 'rs')
      .replace(/\\?\$|\b(?:usd|dollars?)\b/g, '$$')
  );
}

const blank = '_{2,}|\\.{3,}|-{3,}|…';
const anyUnit =
  '(?:[kmgμnp]?(?:n[ .·*-]?m|pa|n|v|a|w|hz|m|s|g|j|f|h|ω|ev|var?)|rad|db[vwm]?|pu|°)(?:/[a-z]+)?';

/** Finds what comes right after "in", after a blank or alone in brackets, as in "(in kN)", "R (Ω)" or "____ mm". */
function asked(name: string) {
  return new RegExp(
    `(?:(?:\\bin(?: the| terms of)?|${blank}) *\\(? *${name}|\\( *${name} *\\))(?![a-zμωε]| ?/ ?[a-z])`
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
  // In ms^-1, typed for m/s, the power belongs to the s alone.
  const power = /^([a-zμω]+)-([1-4])$/.exec(unit);
  if (power?.[1] && power[2])
    for (let at = 1; at < power[1].length; at++)
      forms.push(power[1].slice(0, at) + '/' + power[1].slice(at) + power[2].replace('1', ''));
  if (unit === 'c' || unit === '°') forms.push('°c');
  if (/^[a-z]{4,}s$/.test(unit)) forms.push(unit.slice(0, -1));
  else if (/^[a-z]{3,}$/.test(unit)) forms.push(unit + 's');
  return forms;
}

const natural: Record<string, string> = {
  '°': 'angle',
  v: 'voltage',
  a: 'current',
  ω: 'resistance',
  w: 'power',
  n: 'force',
  hz: 'frequency',
};

/** Asks by how much something warms or cools, which is as many °C as K. */
const warming =
  /\b(?:find|calculate|determine|compute|estimate|what (?:is|will be))\b[ :]*(?:[\w-]+ ){0,3}(?:temperature (?:rise|increase|change|drop|difference)|(?:rise|increase|change|drop|difference) in (?:[\w-]+ ){0,2}temperatures?)\b/;

/** True when the last sentence asks for this quantity and nothing names a unit for the answer. */
function finds(quantity: string, question: string) {
  // One expression for the last sentence takes a quarter of a second on a long question.
  const last = question.split(/\?|\.(?!\d)/).findLast(part => /[a-z]/i.test(part)) ?? '';
  const next =
    'in|of|on|at|to|for|by|as|if|when|with|across|through|between|that|which|drawn|acting|value';
  return (
    new RegExp(
      `\\b(?:find|calculate|determine|compute|estimate|what (?:is|will be))\\b[ :]*(?:[\\w'’-]+ ){0,4}?` +
        `${quantity}(?= (?:${next}|required)\\b|[ ]*(?:[^-\\w ]|$))`,
      'i'
    ).test(last) &&
    !/\bhorse|\bin\s+\S+\s*\)/i.test(last) &&
    !asked(anyUnit).test(question)
  );
}

/** True when the answer may carry this unit: the question asks for it, or only gives quantities in it. */
function allows(question: string, unit: string) {
  // In Rs = 5 Ω the Rs is a resistance.
  if (unit === 'rs')
    return /₹|\b(?:inr|rupees?|lakhs?|crores?)\b|\bin rs\b|\brs\b\.? *(?:[\d_).]|$)/i.test(
      question
    );
  if (unit === '$') return /\\\$|\b(?:usd|dollars?)\b/i.test(question);
  const text = units(
    question
      .replace(/\bin an? /g, ' ')
      .replace(/\b(?:electrical|mechanical) (?=deg)/gi, '')
      .replace(/[º˚]/g, '°')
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
  const quantity = natural[unit];
  // Beside loads in kN, a force in N is a slip.
  if (quantity && finds(quantity, text) && !new RegExp(`[kmgμnp]${unit}(?![a-zμω])`).test(text))
    return true;
  if (/^(?:°c?|c|k)$/.test(unit) && warming.test(text)) return true;
  return unitForms(unit).some(form => {
    const name = Array.from(form, c => c.replace(/[\\^$.*+?()[\]{}|/]/, '\\$&')).join('[ .·*-]?');
    return (
      asked(name).test(text) ||
      (!asked(anyUnit).test(text) && new RegExp(`\\d *${name}(?![a-zμωε]| ?/ ?[a-z])`).test(text))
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

/** Compares an answer in words, letters or symbols, a list or a formula. */
function sameWords(input: string, answer: string, question = '') {
  const entry = likeAnswer(input, answer);
  if (inGerman(question))
    return germanWord(entry) === germanWord(answer) || sameList(entry, answer, germanWord);
  const right = word(answer);
  const given = word(entry);
  if (given === right) return true;
  if (/^(?:true|false|yes|no)$/.test(right)) return given === right.slice(0, 1);
  if (/[=^*/()]/.test(right) && given.replaceAll(' ', '') === right.replaceAll(' ', ''))
    return true;
  return sameList(entry, answer);
}

const amounts: Record<string, number> = {
  thousand: 1e3,
  lakh: 1e5,
  million: 1e6,
  crore: 1e7,
  billion: 1e9,
};

function accepts(answer: TypedAnswer, input: string, question: string) {
  // 001 is a direction in a crystal or a row of bits, and 1 is neither.
  const known =
    answer.type === 'text' && !/^\W*0\d/.test(answer.value) ? readNumber(answer.value) : null;
  // 201,202,203 can be three numbers or one.
  if (answer.type === 'text' && (!known || answer.value.includes(',')))
    if (sameWords(input, answer.value, question)) return true;
  if (answer.type === 'text' && !known) return false;
  const typed = readNumber(pointed(bare(input)));
  if (!typed) return false;
  const { value, places } = typed;
  const [, amount = '', unit = ''] =
    /^(?:rs|\$)?(thousand|lakh|million|crore|billion)(?:rs|\$)?$/.exec(typed.unit) ?? [
      '',
      '',
      typed.unit,
    ];
  const matches = (value: number, places: number) =>
    answer.type === 'range'
      ? answer.min <= value && value <= answer.max
      : matchesNumber(answer.type === 'number' ? answer.value : (known?.value ?? NaN), {
          value,
          places,
        });
  const times = amounts[amount];
  if (times && matches(Number((value * times).toPrecision(12)), Infinity)) return true;
  if (amount && !allows(question, amount)) return false;
  if (unit && unit !== known?.unit && !allows(question, unit))
    return (
      unit === '%' &&
      (matches(value / 100, places + 2) ||
        (value > 1 && finds('efficiency', question) && matches(value, places)))
    );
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
    const forms: string[] = [];
    const german = inGerman(question.text);
    const place = (text: string) =>
      forms.findIndex(form => form === text || sameWords(text, form, question.text));
    const known = (text: string) => place(text) >= 0;
    for (const a of question.answers) {
      if (a.type === 'range')
        forms.push('any number from ' + written(a.min) + ' to ' + written(a.max));
      else {
        const shown = a.type === 'number' ? written(a.value) : a.value;
        // 0,4,5 and 0, 4, 5 are marked alike, so one of them is enough. "A or B" adds nothing to A, B.
        if (!known(shown) && !shown.split(' or ').every(known)) forms.push(shown);
        const at = place(shown);
        if (german && likeBook(shown) > likeBook(forms[at] ?? shown)) forms[at] = shown;
      }
    }
    return [...new Set(forms)].join(' or ');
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

/** The blank a question asks for when its last line only names it, as in "2-A ____" under a long text. */
export function blankName(text: string) {
  return /\n *([^\n$\\|_<>*]{1,16}?)(?: is)?[ :=.–-]*(?:_{2,}|\.{4,})[ .?]*$/.exec(text)?.[1];
}

/**
 * What it takes to mark an answer. Only a typed number needs the wording, for the unit it asks for.
 * Of an exercise in German it is enough to know that it is one.
 */
export function markable(
  input: Question & Pick<QuizQuestion, 'was'> & { version: string },
  week: number
): QuizQuestion {
  // Saved answers are positions in the order shown.
  const question = inOrder(input);
  const { version, was } = input;
  if (question.kind === 'text') {
    const numeric = question.answers.some(a => a.type !== 'text' || readNumber(a.value) !== null);
    const { kind, number, answers } = question;
    return {
      kind,
      number,
      text: numeric ? question.text : inGerman(question.text) ? 'in German' : '?',
      answers,
      week,
      version,
      ...(was && { was }),
    };
  }
  const { kind, number, multiple, options, answers } = question;
  const labels = options.map(({ label }) => ({ label, text: '' }));
  return {
    kind,
    number,
    text: '?',
    multiple,
    options: labels,
    answers,
    week,
    version,
    ...(was && { was }),
  };
}

export function weekNumber(value: unknown) {
  return typeof value === 'string' && /^(0|[1-9]\d{0,8})$/.test(value) ? Number(value) : undefined;
}

/** The questions of a week that can be marked. */
export function weekQuestions(assignments: Assignment[], week: number) {
  const found = assignments.filter(a => a.week === week),
    former = found[0]?.former;
  return versioned(found.flatMap(a => a.questions.filter(gradable))).map(q => {
    const was = former?.[q.version];
    return was ? { ...q, was } : q;
  });
}

export function practiceWeek(course: CourseDocument, requested: unknown) {
  const week = requested === undefined ? playableWeeks(course)[0] : weekNumber(requested);
  if (week === undefined || !course.weeks.includes(week)) return null;
  const questions = weekQuestions(course.assignments, week);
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
function listed<Q extends QuizQuestion & { version: string }>(
  value: string | string[],
  questions: Q[]
) {
  const id = '\\d{1,9}-\\d{1,9}(?:\\.[a-z0-9]{1,9})?';
  if (typeof value !== 'string' || value.length > 16000) return [];
  if (!new RegExp(`^${id}(?:,${id})*$`).test(value)) return [];
  const items = value.split(',').map(item => {
    const [id = '', version] = item.split('.');
    return { id, version };
  });
  return [...new Set(findAgain(items, questions).flatMap(({ question }) => question ?? []))];
}

/** The same for two copies of a question, which some courses set again in a later week. */
function copyKey(question: Question) {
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
  const questions = [...new Set(assignments.map(a => a.week))]
    .filter(week => raw === undefined || (!weeks.includes(undefined) && weeks.includes(week)))
    .flatMap(week => weekQuestions(assignments, week).map(q => ({ ...q, week })));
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
  const selected: typeof pool = [],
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
