import { count, isCourseCode, record } from './validate';
import { readStorage, saveStorage, recordMissed, recordStudy, missedIds } from './storage';
import { changed, filled, marked, start, type Attempt, type Marks } from './attempt';
import { questionId, type QuizQuestion } from './quiz';

export type Week = { week: number; ids: string[] };
export type IndexedWeek = Week & { versions: string[] };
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
/** The saved answers, apart from those to questions that have changed since. */
export function currentMarks(code: string, weeks: IndexedWeek[]) {
  const marks = loadMarks(code),
    stale = new Set<string>();
  for (const { ids, versions } of weeks)
    for (const [i, id] of ids.entries()) {
      const version = marks[id]?.version;
      if (version === undefined || version === versions[i]) continue;
      delete marks[id];
      stale.add(id);
    }
  return { marks, stale };
}
export function resumeWeek<Q extends QuizQuestion>(code: string, questions: Q[]) {
  const marks = loadMarks(code);
  const week = start(questions, 'week', Date.now(), marks);
  let edited = false;
  for (const q of questions) {
    const id = questionId(q);
    const answer = week.answers[id];
    const saved = marks[id];
    // A page from the cache can be older than the answer, so the answer stays until it is replaced.
    if (saved && changed(q, saved)) continue;
    if (saved?.correct === answer?.correct && saved?.version === answer?.version) continue;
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
  const freshIds = Object.keys(fresh.answers);
  const hadMarks = Object.values(state.answers).some(marked);
  if (
    fresh.phase.kind === 'result' ||
    (freshIds.length === 0 && (hadMarks || state.phase.kind === 'result'))
  )
    return fresh;
  const answers: Attempt<Q>['answers'] = { ...fresh.answers };
  for (const [id, entry] of Object.entries(state.answers)) {
    if (!answers[id] && !marked(entry) && filled(entry)) answers[id] = entry;
  }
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
  const { course, name, week, ids, opened } = item;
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
      opened: count(opened) ? opened : 0,
    };
}
export function rememberWeek(course: string, name: string, week: Week) {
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
export function persist(
  code: string,
  totalWeeks: number,
  state: Attempt<QuizQuestion>,
  previous: Attempt<QuizQuestion>
) {
  const marks = loadMarks(code);
  const left = () => {
    const saved = readStorage('quizProgress'),
      entry = record(saved) ? saved[code] : null;
    const prior = record(entry) ? entry['missed'] : null;
    return misses(marks, missedIds(prior) ? prior : []);
  };
  // Starting a week over clears its answers, but not what is still to retry.
  const over = previous.phase.kind === 'result' && state.mode === 'week';
  let saved = true;
  if (over) saved = recordMissed(code, left()) && saved;
  let score = 0;
  for (const q of state.questions) {
    const id = questionId(q),
      entry = state.answers[id];
    if (over) delete marks[id];
    if (marked(entry)) {
      if (!marked(previous.answers[id])) marks[id] = entry;
      if (entry.correct) score++;
    }
  }
  saved = saveStorage('answers_' + code, marks) && saved;
  if (state.phase.kind === 'result')
    saved =
      recordStudy(code, totalWeeks, {
        score,
        total: state.questions.length,
        missed: left(),
      }) && saved;
  return saved;
}
