import type { Assignment, CourseDocument, Question, TypedAnswer } from './course-data';

export const quizTypes = ['practice', 'timed', 'quick', 'progress', 'weekly'] as const;
export type QuizType = (typeof quizTypes)[number];
export type QuizQuestion = Question & { week: number };
export type Answer = { selectedOptions: number[]; text: string; correct: boolean; locked: boolean };

function normalize(text: string) {
  return text.trim().replaceAll('−', '-').replace(/\s+/g, ' ').toLowerCase();
}

function decimals(value: string) {
  const [mantissa = '', exponent = '0'] = value.split('e');
  return Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent));
}

function accepts(answer: TypedAnswer, input: string) {
  if (answer.type === 'text') return normalize(answer.value) === input;
  const numeric = input.replace(/^([+-]) /, '$1').replaceAll(' ', ',');
  if (
    !/^[+-]?(?:(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/.test(
      numeric
    )
  )
    return false;
  const raw = numeric.replaceAll(',', '');
  const number = Number(raw);
  if (answer.type === 'range') return answer.min <= number && number <= answer.max;
  if (Number.isInteger(answer.value)) return number === answer.value;
  const precision = decimals(String(answer.value));
  if (decimals(raw) < precision) return false;
  if (number === answer.value) return true;
  if (precision > 100) return false;
  const rounded = new Intl.NumberFormat('en-IN', {
    useGrouping: false,
    maximumFractionDigits: precision,
  }).format(number);
  return Number(rounded) === answer.value;
}

export function grade(question: Question, answer: Pick<Answer, 'selectedOptions' | 'text'>) {
  if (!gradable(question)) return false;
  if (question.kind === 'text') {
    const input = normalize(answer.text);
    return input.length > 0 && question.answers.some(value => accepts(value, input));
  }
  const selected = new Set(answer.selectedOptions.map(i => question.options[i]?.label));
  return (
    selected.size === question.answers.length &&
    question.answers.every(label => selected.has(label))
  );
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

export function gradable(question: Question) {
  return (
    Boolean(question.text.trim() || question.figures?.length) &&
    question.answers.length > 0 &&
    (question.kind === 'text' || question.options.length >= 2)
  );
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
  const week = requested === undefined ? course.weeks[0] : weekNumber(requested);
  if (week === undefined || !course.weeks.includes(week)) return null;
  const questions = course.assignments
    .filter(a => a.week === week)
    .flatMap(a => a.questions.filter(gradable));
  return questions.length ? { week, questions } : null;
}

function positive(value: unknown, fallback: number) {
  return weekNumber(value) || fallback;
}

export function selectQuiz(
  assignments: Assignment[],
  type: QuizType,
  params: Record<string, string | string[] | undefined>
) {
  const rawWeeks = params['weeks'];
  const weeks =
    typeof rawWeeks === 'string' && rawWeeks.length <= 500
      ? rawWeeks.split(',').map(weekNumber)
      : [];
  const questions = assignments
    .filter(
      a =>
        type !== 'weekly' ||
        rawWeeks === undefined ||
        (!weeks.includes(undefined) && weeks.includes(a.week))
    )
    .flatMap(a => a.questions.filter(gradable).map(q => ({ ...q, week: a.week })));
  if (type === 'progress') {
    const review = params['review'];
    const ids = new Set(
      typeof review === 'string' && /^\d{1,9}-\d{1,9}(,\d{1,9}-\d{1,9}){0,19}$/.test(review)
        ? review.split(',')
        : []
    );
    const missed = questions.filter(q => ids.has(questionId(q)));
    return { questions: (missed.length ? missed : questions).slice(0, 20), minutes: 0 };
  }
  if (type === 'quick' || type === 'timed') {
    const count = type === 'quick' ? 10 : positive(params['count'], 50);
    const selected: QuizQuestion[] = [];
    while (questions.length && selected.length < count) {
      const [question] = questions.splice(Math.floor(Math.random() * questions.length), 1);
      if (question) selected.push(question);
    }
    return {
      questions: selected,
      minutes: type === 'quick' ? 5 : Math.min(180, positive(params['minutes'], 30)),
    };
  }
  return { questions, minutes: type === 'weekly' ? questions.length : 0 };
}
