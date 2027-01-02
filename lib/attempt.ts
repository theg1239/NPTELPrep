import { formerly, placesNow, sameQuestion, type Current } from './question-version';
import { grade, questionId, toggleOption, type QuizQuestion } from './quiz';

export type ResponseValue = { selectedOptions: number[]; text: string };
export type Mark = ResponseValue & { correct: boolean; version?: string };
export type Marks = Record<string, Mark>;
type Entry = ResponseValue & { correct?: boolean; version?: string };
type Mode = 'week' | 'practice' | 'exam' | 'mistakes';
type Phase =
  { kind: 'practice' } | { kind: 'exam'; ends: number } | { kind: 'result'; expired: boolean };
export type Attempt<Q extends QuizQuestion> = {
  questions: Q[];
  mode: Mode;
  at: number;
  answers: Record<string, Entry>;
  phase: Phase;
};
export type Event =
  | { type: 'pick'; index: number }
  | { type: 'type'; value: string }
  | { type: 'check' }
  | { type: 'go'; at: number }
  | { type: 'finish' }
  | { type: 'tick' }
  | { type: 'restart' }
  | { type: 'retry' };
export function examTime(questions: unknown[]) {
  return questions.length * 60000;
}
export function start<Q extends QuizQuestion>(
  questions: Q[],
  mode: Mode,
  now: number,
  marks: Marks = {}
): Attempt<Q> {
  const answers: Record<string, Entry> = {};
  if (mode === 'week')
    for (const q of questions) {
      const mark = savedMark(q, marks);
      if (mark) answers[questionId(q)] = mark;
    }
  const at = questions.findIndex(q => !answers[questionId(q)]);
  return {
    questions,
    at: Math.max(0, at),
    answers,
    mode,
    phase:
      mode === 'week' && at === -1
        ? { kind: 'result', expired: false }
        : mode === 'exam'
          ? { kind: 'exam', ends: now + examTime(questions) }
          : { kind: 'practice' },
  };
}
type Press = { action: string; time: number };
/** The second half of a double tap, on a button that the first half has turned into another one. */
export function stray(before: Press, press: Press) {
  return before.action !== press.action && press.time - before.time < 400;
}
/** What to say aloud as an exam clock passes 5 minutes, 1 minute, 30 seconds and 10 seconds. */
export function timeNotice(before: number, left: number) {
  if (left <= 0 || ![300, 60, 30, 10].some(mark => left <= mark && mark < before)) return;
  const minutes = Math.round(left / 60);
  if (left < 60) return left + (left === 1 ? ' second left' : ' seconds left');
  return minutes + (minutes === 1 ? ' minute left' : ' minutes left');
}
export function filled(answer?: ResponseValue) {
  return Boolean(answer?.text.trim() || answer?.selectedOptions.length);
}
export function changed(q: QuizQuestion, saved: { version?: string }) {
  return saved.version !== undefined && !sameQuestion(saved.version, q);
}
export function answered<E extends Entry>(q: QuizQuestion, entry: E): E {
  return q.version === undefined ? entry : { ...entry, version: q.version };
}
/** A saved answer to the question as it is now. Nothing when it no longer fits. */
export function answerNow<E extends Entry>(q: QuizQuestion, saved: E): E | undefined {
  const places = saved.version === undefined ? '' : placesNow(saved.version, q);
  if (places === undefined) return;
  const moved = saved.selectedOptions.map(i => parseInt(places.charAt(i), 36));
  const entry = places ? { ...saved, selectedOptions: moved } : saved;
  return validResponse(q, entry) ? answered(q, entry) : undefined;
}
type Saved = Record<string, { version?: string }>;
/**
 * The number an answer is saved under. A corrected set can number its questions again, so that may
 * be another number of the same week.
 */
export function slot(saved: Saved, q: Current & { week: number; number: number }) {
  const id = q.week + '-' + q.number,
    own = saved[id],
    { version } = q;
  if (version === undefined) return own && id;
  if (own && (own.version === undefined || sameQuestion(own.version, q))) return id;
  return Object.keys(saved).find(
    key => key.startsWith(q.week + '-') && sameQuestion(saved[key]?.version, q)
  );
}
/** The number itself, or one no question has when another question's entry is there. */
export function free(id: string, taken: object) {
  let next = id;
  for (let n = 1000; next in taken; n++) next = id.replace(/\d+$/, String(n));
  return next;
}
/** Saves an answer under its question, and keeps that of another one that had this number. */
export function keep<E extends Entry>(saved: Record<string, E>, q: QuizQuestion, entry: E) {
  const id = slot(saved, q) ?? questionId(q),
    other = saved[id];
  if (other && changed(q, other)) saved[free(id, saved)] = other;
  saved[id] = entry;
}
/** Marks a saved answer again, or gives nothing when it no longer fits the question. */
export function remark(q: QuizQuestion, saved: Entry): Mark | undefined {
  const entry = answerNow(q, saved);
  if (!entry || !filled(entry)) return;
  const correct = grade(q, entry);
  // It may belong to an earlier question under this number, or only one option could be picked then.
  const outdated =
    saved.version === undefined ||
    (q.kind === 'choice' && q.multiple && saved.selectedOptions.length === 1);
  if (saved.correct && !correct && outdated) return;
  return { ...entry, correct };
}
/**
 * Saves answers again under the numbers and versions their questions have now, each written by `now`.
 * True when that changed any.
 */
export function renewAnswers<E extends Entry>(
  saved: Record<string, E>,
  questions: QuizQuestion[],
  now: (q: QuizQuestion, entry: E) => E | undefined
) {
  let edited = false;
  for (const [id, entry] of Object.entries(saved)) {
    const matches = questions.filter(q => sameQuestion(entry.version, q));
    if (matches.some(q => id.startsWith(q.week + '-'))) continue;
    const q = matches.find(q => !slot(saved, q)),
      moved = q && now(q, entry);
    if (!moved) continue;
    delete saved[id];
    keep(saved, q, moved);
    edited = true;
  }
  for (const q of questions) {
    const id = slot(saved, q),
      entry = id === undefined ? undefined : saved[id];
    if (!id || !entry || entry.version === q.version || formerly(entry.version, q)) continue;
    const same = now(q, entry);
    if (!same) continue;
    saved[id] = same;
    edited = true;
  }
  return edited;
}
export function savedMark(q: QuizQuestion, marks: Marks) {
  const at = slot(marks, q),
    saved = at === undefined ? undefined : marks[at];
  return saved && remark(q, saved);
}
export function validResponse(q: QuizQuestion, { text, selectedOptions }: ResponseValue) {
  if (q.kind === 'text') return selectedOptions.length === 0;
  return (
    text === '' &&
    (q.multiple || selectedOptions.length <= 1) &&
    new Set(selectedOptions).size === selectedOptions.length &&
    selectedOptions.every(i => q.options[i])
  );
}
export function marked(entry?: Entry): entry is Mark {
  return typeof entry?.correct === 'boolean';
}
export function advance<Q extends QuizQuestion>(
  state: Attempt<Q>,
  event: Event,
  now: number
): Attempt<Q> {
  const { questions, at, phase, answers } = state;
  // The device's clock was put back. No exam has more time left than it started with.
  if (phase.kind === 'exam' && phase.ends - now > examTime(questions))
    return advance({ ...state, phase: { ...phase, ends: now + examTime(questions) } }, event, now);
  if (phase.kind === 'result') {
    if (event.type === 'restart') return start(questions, state.mode, now);
    if (event.type === 'retry')
      return start(
        questions.filter(q => answers[questionId(q)]?.correct === false),
        'mistakes',
        now
      );
    return state;
  }
  const expired = phase.kind === 'exam' && now >= phase.ends;
  if (expired || event.type === 'finish') {
    const final = { ...answers };
    for (const q of questions) {
      const id = questionId(q),
        answer = answers[id];
      if (filled(answer) && answer && !marked(answer))
        final[id] = { ...answer, correct: grade(q, answer) };
    }
    return { ...state, phase: { kind: 'result', expired }, answers: final };
  }
  if (event.type === 'go') return questions[event.at] ? { ...state, at: event.at } : state;
  const q = questions[at];
  if (!q || event.type === 'tick') return state;
  const id = questionId(q),
    current = answers[id] ?? { selectedOptions: [], text: '' };
  if (marked(current)) return state;
  let answer: Entry = current;
  if (event.type === 'pick' && q.kind === 'choice' && q.options[event.index])
    answer = { text: '', selectedOptions: toggleOption(q, current.selectedOptions, event.index) };
  else if (event.type === 'type' && q.kind === 'text')
    answer = { selectedOptions: [], text: event.value };
  else if (event.type !== 'check' || !filled(current)) return state;
  if (phase.kind === 'practice' && (event.type === 'check' || (q.kind === 'choice' && !q.multiple)))
    answer = { ...answer, correct: grade(q, answer) };
  return { ...state, answers: { ...answers, [id]: answered(q, answer) } };
}
