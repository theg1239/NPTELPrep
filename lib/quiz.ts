import type { Assignment, CourseDocument, Question, TypedAnswer } from './course-data';

import { gradable, playableWeeks } from './validate';
export { gradable };

export type QuizQuestion = Question & { week: number };
function normalize(text: string) {
  return text.trim().replaceAll('−', '-').replace(/\s+/g, ' ').toLowerCase();
}

/** Lists such as [2, 1, 0] mean the same without the spaces or the outer brackets. */
function unspaced(text: string) {
  return normalize(text)
    .replace(/ ?([,[\]]) ?/g, '$1')
    .replace(/^\[([^[\]]*)\]$/, '$1')
    .replace(/(\w)\.$/, '$1');
}

function decimals(value: string) {
  const [mantissa = '', exponent = '0'] = value.split('e');
  return Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent));
}

const digits =
  '(?:\\d+|\\d{1,3}(?:[, ]\\d{3})+|\\d{1,2}(?:[, ]\\d{2})+[, ]\\d{3})(?:\\.\\d*)?|\\.\\d+';
const quantity = new RegExp(
  `^([+-]?) ?(${digits})(?:e([+-]?\\d+)| ?[x*] ?10 ?\\^? ?([+-]?\\d+)| ?/ ?(${digits}))?` +
    `(?: ?([a-zμω°%][^ ]*(?: [a-zμω°][^ ]*)?))?$`
);

/** Reads 1,200 N, 3/4, 2.5 x 10^-3 and 72° as numbers. A fraction has no last decimal place. */
function readNumber(text: string) {
  const input = normalize(text.normalize('NFKC').replaceAll('×', 'x')).replace(/^[=≈~] ?/, '');
  const match = quantity.exec(input);
  if (!match) return null;
  const [, sign = '', whole = '', e, power, below, unit = ''] = match;
  const raw = sign + whole.replace(/[, ]/g, '') + 'e' + (e ?? power ?? '0');
  const divisor = below === undefined ? 1 : Number(below.replace(/[, ]/g, ''));
  if (!divisor) return null;
  return {
    value: Number(raw) / divisor,
    places: below === undefined ? decimals(raw) : Infinity,
    unit: unitName(unit),
  };
}

function unitName(unit: string) {
  return unit
    .replace(/\.$/, '')
    .replace(/^(?:degrees?|deg)\b/, '°')
    .replace(/^per ?cent$/, '%')
    .replace(/[ ^{}]/g, '');
}

/** True when the question asks for its answer in this unit, as in "(in kN)" or "____ mm". */
function asksFor(question: string, unit: string) {
  const text = question
    .replace(/\\mu\b/g, 'μ')
    .replace(/\\Omega\b/g, 'ω')
    .replace(/\\(?:text|mathrm)\b|[$\\{}^]/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\bdegrees?\b/g, '°');
  if (unit === '%') return /%|\bper ?cent/.test(text);
  const name = unit.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
  return new RegExp(`(?:\\bin(?: the)?|_{2,}|\\.{3,}|…) *\\(? *${name}(?![a-zμω])`).test(text);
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

function accepts(answer: TypedAnswer, input: string, question: string) {
  const known = answer.type === 'text' ? readNumber(answer.value) : null;
  if (answer.type === 'text' && !known) {
    const right = unspaced(answer.value);
    const given = unspaced(input);
    return (
      given === right || (/^(?:true|false|yes|no)$/.test(right) && given === right.slice(0, 1))
    );
  }
  const typed = readNumber(input);
  if (!typed || (typed.unit && typed.unit !== known?.unit && !asksFor(question, typed.unit)))
    return false;
  if (answer.type === 'range') return answer.min <= typed.value && typed.value <= answer.max;
  return matchesNumber(answer.type === 'number' ? answer.value : (known?.value ?? NaN), typed);
}

export function grade(question: Question, answer: { selectedOptions: number[]; text: string }) {
  if (!gradable(question)) return false;
  if (question.kind === 'text') {
    const input = normalize(answer.text);
    return input.length > 0 && question.answers.some(value => accepts(value, input, question.text));
  }
  const selected = new Set(answer.selectedOptions.map(i => question.options[i]?.label));
  return (
    selected.size === question.answers.length &&
    question.answers.every(label => selected.has(label))
  );
}

/** Text for places that cannot draw x<sub>1</sub>, such as a search result or a voice. */
export function untagged(text: string) {
  return text.replace(/<\/?(?:sub|sup|i)>/g, '');
}

export function answerText(question: Question) {
  if (question.kind === 'text')
    return question.answers
      .map(a => (a.type === 'range' ? a.min + ' to ' + a.max + ' (inclusive)' : String(a.value)))
      .join(' or ');
  return question.options
    .filter(option => question.answers.includes(option.label))
    .map(option => option.text || option.figure?.alt || option.label)
    .join(', ');
}

/** A question and its answer as one line to read aloud. */
export function spoken(question: Question) {
  return {
    number: question.number,
    text: untagged(question.text + '. Answer: ' + answerText(question))
      .replace(/\\times/g, ' times ')
      .replace(/[$\\]/g, ''),
  };
}

export function toggleOption(question: Question, selected: number[], index: number) {
  if (question.kind !== 'choice' || !question.multiple) return [index];
  return selected.includes(index) ? selected.filter(i => i !== index) : [...selected, index];
}

export function questionId(question: QuizQuestion) {
  return question.week + '-' + question.number;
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

export function needsContext(text: string) {
  return /\b(?:previous|above|preceding)\s+(?:question|problem)\b|\b(?:in|from|to|for|as|with|of|refer|following|using|consider|revisit)\s+(?:the\s+)?(?:question|problem)\s*(?:(?:no\.?|number|#)\s*)?\d{1,3}\b/i.test(
    text
  );
}

export function attemptSeed(value: unknown) {
  return typeof value === 'string' && /^[a-f0-9]{8}$/.test(value) ? parseInt(value, 16) : undefined;
}

export function selectQuiz(
  assignments: Assignment[],
  params: Record<string, string | string[] | undefined>
) {
  const raw = params['weeks'],
    review = params['review'],
    count = params['count'] ?? '10';
  const weeks = typeof raw === 'string' && raw.length <= 500 ? raw.split(',').map(weekNumber) : [];
  const questions = assignments
    .filter(a => raw === undefined || (!weeks.includes(undefined) && weeks.includes(a.week)))
    .flatMap(a =>
      a.questions
        .filter(q => gradable(q) && (review !== undefined || !needsContext(q.text)))
        .map(q => ({ ...q, week: a.week }))
    );
  if (review !== undefined) {
    const ids = new Set(
      typeof review === 'string' &&
        review.length <= 16000 &&
        /^\d{1,9}-\d{1,9}(,\d{1,9}-\d{1,9})*$/.test(review)
        ? review.split(',')
        : []
    );
    return { mode: 'mistakes' as const, questions: questions.filter(q => ids.has(questionId(q))) };
  }
  const mode = params['style'] === 'exam' ? ('exam' as const) : ('practice' as const);
  if (typeof count !== 'string' || !['10', '20', '50', 'all'].includes(count))
    return { mode, questions: [] };
  const limit = count === 'all' ? questions.length : Number(count);
  const selected: QuizQuestion[] = [];
  let seed = attemptSeed(params['attempt']) ?? Math.floor(Math.random() * 2 ** 32);
  while (questions.length && selected.length < limit) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const index = Math.floor((seed / 2 ** 32) * questions.length),
      picked = questions[index],
      last = questions.pop();
    if (picked) selected.push(picked);
    if (last && index < questions.length) questions[index] = last;
  }
  return { mode, questions: selected };
}
