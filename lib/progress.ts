import { count, isCourseCode, record } from './validate';
import {
  readStorage,
  saveStorage,
  recordMissed,
  recordStudy,
  missedIds,
  missedVersions,
} from './storage';
import {
  changed,
  filled,
  free,
  keep,
  marked,
  remark,
  renewAnswers,
  savedMark,
  slot,
  start,
  type Attempt,
  type Marks,
} from './attempt';
import { findAgain, formerly, sameQuestion, sameVersion } from './question-version';
import type { TypedAnswer } from './course-data';
import { questionId, type QuizQuestion } from './quiz';
import { closeResolvedMistakes, recordRestart, renewDrafts, weekKey } from './saved-attempt';

export type Week = { week: number; ids: string[] };
type Opened = Week & { versions?: (string | undefined)[] };
export type IndexedWeek = Week & { questions: QuizQuestion[] };
type PackedChoice = readonly [
  number: number,
  version: string,
  optionCount: number,
  multiple: 0 | 1,
  right: readonly number[],
  was?: readonly string[],
];
type PackedText = readonly [
  number: number,
  version: string,
  answers: readonly TypedAnswer[],
  text?: string,
  was?: readonly string[],
];
export type PackedWeek = readonly [week: number, questions: readonly (PackedChoice | PackedText)[]];

/** Compact wire form of `IndexedWeek` for course pages, avoiding repeated keys and option shells. */
export function packWeeks(weeks: readonly IndexedWeek[]): PackedWeek[] {
  return weeks.map(({ week, questions }) => [
    week,
    questions.map((q): PackedChoice | PackedText => {
      const { number, version = '', was } = q;
      if (q.kind === 'text') {
        if (was) return [number, version, q.answers, q.text, was];
        return q.text === '?' ? [number, version, q.answers] : [number, version, q.answers, q.text];
      }
      const right = q.options.flatMap((o, i) => (q.answers.includes(o.label) ? [i] : []));
      const multiple = q.multiple ? 1 : 0;
      return was
        ? [number, version, q.options.length, multiple, right, was]
        : [number, version, q.options.length, multiple, right];
    }),
  ]);
}

function isPackedChoice(item: PackedChoice | PackedText): item is PackedChoice {
  return typeof item[2] === 'number';
}

export function unpackWeeks(weeks: readonly PackedWeek[]): IndexedWeek[] {
  return weeks.map(([week, packed]) => {
    const questions: QuizQuestion[] = packed.map(item => {
      if (isPackedChoice(item)) {
        const [number, version, optionCount, multiple, right, was] = item;
        return {
          kind: 'choice' as const,
          number,
          text: '?',
          multiple: multiple === 1,
          options: Array.from({ length: optionCount }, (_, i) => ({ label: String(i), text: '' })),
          answers: right.map(String),
          week,
          ...(version && { version }),
          ...(was && { was }),
        };
      }
      const [number, version, answers, text, was] = item;
      return {
        kind: 'text' as const,
        number,
        text: text ?? '?',
        answers: [...answers],
        week,
        ...(version && { version }),
        ...(was && { was }),
      };
    });
    return { week, ids: questions.map(questionId), questions };
  });
}
export function continuation(weeks: Week[], current: number, marks: Marks) {
  const start = Math.max(
    0,
    weeks.findIndex(w => w.week === current)
  );
  for (const { week, ids } of [...weeks.slice(start), ...weeks.slice(0, start)]) {
    const at = ids.findIndex(id => !marks[id]);
    if (at !== -1) return { week, at, total: ids.length };
  }
}

export function loadMarks(code: string) {
  const input = readStorage('answers_' + code),
    marks: Marks = {};
  if (record(input))
    for (const [id, entry] of Object.entries(input)) {
      if (!/^\d+-\d+$/.test(id) || !record(entry)) continue;
      const { selectedOptions, text, correct, version } = entry;
      if (
        Array.isArray(selectedOptions) &&
        selectedOptions.every(count) &&
        typeof text === 'string' &&
        typeof correct === 'boolean'
      )
        marks[id] = {
          selectedOptions,
          text,
          correct,
          ...(typeof version === 'string' && { version }),
        };
    }
  return marks;
}
/**
 * Brings what is saved for a course up to its questions as they are now: their numbers, the weeks
 * they are in, their versions and the places of their options. What fits no question stays as it is.
 */
export function renewSaved(code: string, weeks: IndexedWeek[]) {
  const marks = loadMarks(code),
    questions = weeks.flatMap(w => w.questions);
  if (renewAnswers(marks, questions, remark)) saveStorage('answers_' + code, marks);
  renewDrafts(code, questions);
  const missed = savedMissed(code),
    found = findAgain(missed, questions),
    left = new Map<string, string | undefined>();
  const kept = found.flatMap(({ question, exact }, i) => {
    const old = missed[i];
    if (!old) return [];
    if (!question || !exact || replaced(old, question, marks)) return [old];
    if (old.id.startsWith(question.week + '-') && formerly(old.version, question)) return [old];
    left.set(questionId(question), question.version);
    return [];
  });
  for (const { id, version } of kept) left.set(free(id, Object.fromEntries(left)), version);
  if (missed.some(({ id, version }) => !left.has(id) || left.get(id) !== version))
    recordMissed(code, listMissed(left));
}
/** The saved answers by the numbers and answer keys the questions have now. */
export function currentMarks(code: string, weeks: IndexedWeek[]) {
  const saved = loadMarks(code),
    marks: Marks = {};
  for (const { questions } of weeks)
    for (const q of questions) {
      const mark = savedMark(q, saved);
      if (mark) marks[questionId(q)] = mark;
    }
  return marks;
}
/** Saved before versions, when another question had this number. */
function replaced({ id, version }: Missed, q: QuizQuestion, marks: Marks) {
  return version === undefined && !!marks[id] && !savedMark(q, marks);
}
/** The mistakes kept apart from the answers, by the numbers the questions have now. */
export function currentMissed(code: string, weeks: IndexedWeek[], ids: string[]) {
  const marks = loadMarks(code),
    versions = missedVersions(code),
    missed = ids.map(id => ({ id, version: versions[id] }));
  return findAgain(
    missed,
    weeks.flatMap(w => w.questions)
  ).flatMap(({ question, exact }, i) => {
    const old = missed[i];
    return old && question && exact && !replaced(old, question, marks)
      ? [questionId(question)]
      : [];
  });
}
export function resumeWeek<Q extends QuizQuestion>(code: string, questions: Q[]) {
  const marks = loadMarks(code);
  const week = start(questions, 'week', Date.now(), marks);
  let edited = false;
  for (const q of questions) {
    // A page from the cache can be older than the answer, so one to another version stays.
    const id = slot(marks, q);
    if (id === undefined) continue;
    const answer = week.answers[questionId(q)];
    const saved = marks[id];
    if (saved?.correct === answer?.correct && saved?.version === answer?.version) continue;
    if (formerly(saved?.version, q)) continue;
    if (marked(answer)) marks[id] = answer;
    else delete marks[id];
    edited = true;
  }
  if (edited) saveStorage('answers_' + code, marks);
  return week;
}
export function syncWeek<Q extends QuizQuestion>(
  state: Attempt<Q>,
  marks: Marks,
  now: number
): Attempt<Q> {
  if (state.mode !== 'week') return state;
  const fresh = start(state.questions, 'week', now, marks);
  if (fresh.phase.kind === 'result') return fresh;
  const answers: Attempt<Q>['answers'] = { ...fresh.answers };
  for (const q of state.questions) {
    const id = questionId(q),
      entry = state.answers[id],
      saved = marks[id];
    // A tab with a later release has saved this answer in a way that an older page cannot read.
    const later = !!saved && changed(q, saved);
    if (entry && !answers[id] && filled(entry) && (later || !marked(entry))) answers[id] = entry;
  }
  const given = Object.values(answers).filter(marked).length;
  const hadMarks = Object.values(state.answers).some(marked);
  if (!given && (hadMarks || state.phase.kind === 'result')) return fresh;
  if (state.phase.kind === 'result' && given === state.questions.length) return state;
  const same =
    state.phase.kind === 'practice' &&
    Object.keys(answers).length === Object.keys(state.answers).length &&
    Object.entries(answers).every(([id, entry]) => {
      const prev = state.answers[id];
      return (
        prev?.correct === entry.correct &&
        prev?.text === entry.text &&
        prev?.selectedOptions.length === entry.selectedOptions.length &&
        prev.selectedOptions.every((v, i) => v === entry.selectedOptions[i])
      );
    });
  if (same) return state;
  return {
    ...state,
    phase: { kind: 'practice' },
    at: state.phase.kind === 'result' ? fresh.at : state.at,
    answers,
  };
}
export function watchWeek(code: string, update: (marks: Marks) => void) {
  const key = 'answers_' + code;
  function refresh() {
    update(loadMarks(code));
  }
  function changed(event: StorageEvent) {
    if (event.key === null || event.key === key) refresh();
  }
  function shown(event: PageTransitionEvent) {
    if (event.persisted) refresh();
  }
  window.addEventListener('storage', changed);
  window.addEventListener('pageshow', shown);
  return () => {
    window.removeEventListener('storage', changed);
    window.removeEventListener('pageshow', shown);
  };
}
export function recent(code?: string) {
  const input = readStorage('recentWeek');
  if (!record(input)) return;
  const item = code ? input[code] : input['last'];
  if (!record(item)) return;
  const { course, name, week, ids, versions, opened } = item;
  if (
    isCourseCode(course) &&
    (!code || code === course) &&
    typeof name === 'string' &&
    count(week) &&
    missedIds(ids) &&
    ids.length &&
    ids.every(id => id.startsWith(week + '-'))
  )
    return {
      course,
      name,
      week,
      ids,
      versions: Array.isArray(versions)
        ? versions.map((v: unknown) => (typeof v === 'string' ? v : undefined))
        : [],
      opened: count(opened) ? opened : 0,
    };
}
/** Where to go on in the week opened last, going by its questions at that time. */
export function resumeAt(item: NonNullable<ReturnType<typeof recent>>) {
  const saved = loadMarks(item.course),
    { week, ids, versions } = item;
  const at = ids.findIndex((id, i) => {
    const version = versions[i];
    const number = Number(id.split('-')[1]);
    return slot(saved, { week, number, ...(version && { version }) }) === undefined;
  });
  return at < 0 ? undefined : { week, at, total: ids.length };
}
/** What home needs to know about a week, or nothing when it has no questions. */
export function opened(questions: QuizQuestion[]): Opened | undefined {
  const week = questions[0]?.week;
  if (week === undefined) return;
  return { week, ids: questions.map(questionId), versions: questions.map(q => q.version) };
}
export function rememberWeek(course: string, name: string, week: Opened) {
  const input = readStorage('recentWeek'),
    next = { course, name, ...week, opened: Date.now() };
  return saveStorage('recentWeek', { ...(record(input) ? input : {}), last: next, [course]: next });
}
export function misses(marks: Marks, legacy: string[]) {
  const ids = new Set(legacy);
  for (const [id, m] of Object.entries(marks))
    if (m.correct) ids.delete(id);
    else ids.add(id);
  return [...ids];
}
type Missed = { id: string; version: string | undefined };
function savedMissed(code: string): Missed[] {
  const saved = readStorage('quizProgress'),
    entry = record(saved) ? saved[code] : null,
    ids = record(entry) ? entry['missed'] : null,
    versions = missedVersions(code);
  return missedIds(ids) ? ids.map(id => ({ id, version: versions[id] })) : [];
}
/** With the version of each question, so that it can be found again. */
function listMissed(left: Map<string, string | undefined>) {
  return {
    missed: [...left.keys()],
    versions: Object.fromEntries([...left].filter(([, version]) => version !== undefined)),
  };
}
/** What is still to retry. */
function missedNow(code: string, marks: Marks, questions: QuizQuestion[]) {
  const same = (a: string, b: string) =>
    sameVersion(a, b) || questions.some(q => sameQuestion(a, q) && sameQuestion(b, q));
  const left = new Map(savedMissed(code).map(({ id, version }) => [id, version]));
  for (const [id, { correct, version }] of Object.entries(marks)) {
    const [week] = id.split('-');
    for (const [other, old] of left)
      if (
        old === undefined || version === undefined
          ? other === id
          : other.startsWith(week + '-') && same(old, version)
      )
        left.delete(other);
    if (!correct) left.set(free(id, Object.fromEntries(left)), version);
  }
  return listMissed(left);
}
export function persist(
  code: string,
  totalWeeks: number,
  state: Attempt<QuizQuestion>,
  previous: Attempt<QuizQuestion>,
  attemptKey?: string
) {
  const marks = loadMarks(code);
  // Starting a week over clears its answers, but not what is still to retry.
  const over = previous.phase.kind === 'result' && state.mode === 'week';
  let saved = true;
  if (over) {
    saved = recordMissed(code, missedNow(code, marks, state.questions)) && saved;
    const week = state.questions[0]?.week;
    if (week !== undefined) saved = recordRestart(weekKey(code, week)) && saved;
  }
  let score = 0;
  for (const q of state.questions) {
    const id = questionId(q),
      entry = state.answers[id];
    const old = over ? slot(marks, q) : undefined;
    if (old !== undefined) delete marks[old];
    if (marked(entry)) {
      if (!marked(previous.answers[id])) keep(marks, q, entry);
      if (entry.correct) score++;
    }
  }
  saved = saveStorage('answers_' + code, marks) && saved;
  if (state.phase.kind === 'result')
    saved =
      recordStudy(code, totalWeeks, {
        score,
        total: state.questions.length,
        ...missedNow(code, marks, state.questions),
      }) && saved;
  closeResolvedMistakes(code, marks, {
    currentKey: attemptKey,
    ...(state.mode === 'mistakes' &&
      state.phase.kind === 'result' && { finished: state.questions }),
    ...(over && { restartedWeek: state.questions[0]?.week }),
  });
  return saved;
}
