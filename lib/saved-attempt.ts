import { attemptSeed, grade, questionId, type QuizQuestion } from './quiz';
import { answered, changed, filled, validResponse, type Attempt } from './attempt';
import { count, isCourseCode, record } from './validate';
import { missedIds, readStorage, saveStorage } from './storage';

const storageKey = 'quizAttempts';

function snapshots(): Record<string, unknown>[] {
  const raw = readStorage(storageKey);
  return Array.isArray(raw) ? raw.filter(record) : [];
}

function snapshotOf(key: string | undefined, state: Attempt<QuizQuestion>, name: string) {
  const { phase, answers, mode, at, questions } = state;
  const open = phase.kind !== 'result' && Object.values(answers).some(filled);
  const ids = questions.map(questionId);
  return { key, name, open, saved: Date.now(), phase, answers, mode, at, ids };
}

/** Puts an attempt first in the list every tab shares. Finished ones make way for the others. */
export function listAttempt(key: string, state: Attempt<QuizQuestion>, name = '') {
  let finished = 4;
  const others = snapshots()
    .filter(s => s['key'] !== key && (s['open'] === true || finished-- > 0))
    .slice(0, 19);
  return saveStorage(storageKey, [snapshotOf(key, state, name), ...others]);
}

/** The quizzes and exams with answers that were not finished, latest first. */
export function unfinished(code?: string) {
  return snapshots().flatMap(({ key, name, open, saved, phase, mode, at, ids }) => {
    if (open !== true || typeof key !== 'string' || typeof name !== 'string') return [];
    const [course, attempt] = key.split(':');
    if (!isCourseCode(course) || attemptSeed(attempt) === undefined) return [];
    if (code && code !== course) return [];
    if (!count(saved) || !count(at) || !missedIds(ids) || at >= ids.length || !record(phase))
      return [];
    const exam = mode === 'exam';
    const picked =
      mode === 'mistakes' ? 'review=' : (exam ? 'style=exam' : 'style=practice') + '&ids=';
    return {
      key,
      course,
      name,
      saved,
      title: exam ? 'Exam' : mode === 'mistakes' ? 'Your mistakes' : 'Quiz',
      at,
      total: ids.length,
      expired: exam && count(phase['ends']) && Date.now() >= phase['ends'],
      href: '/courses/' + course + '/quiz?' + picked + ids.join() + '&attempt=' + attempt,
    };
  });
}

export function saveAttempt(key: string | undefined, state: Attempt<QuizQuestion>, name = '') {
  const snapshot = snapshotOf(key, state, name);
  const current: unknown = globalThis.history?.state?.quizAttempt;
  let page: string | typeof snapshot | undefined = snapshot;
  let persisted = !key;
  if (key) {
    if (listAttempt(key, state, name)) {
      persisted = true;
      if (!current) return true;
      page = undefined;
    }
  }
  if (page) {
    // WebKit limits replaceState calls. Only write the tab storage key to history once.
    const id = typeof current === 'string' ? current : crypto.randomUUID();
    if (saveStorage('quiz_' + id, snapshot, 'sessionStorage')) {
      if (current === id) return persisted;
      page = id;
    }
  }
  try {
    history.replaceState({ ...history.state, quizAttempt: page }, '');
    return persisted;
  } catch {
    try {
      const state: unknown = globalThis.navigation?.currentEntry?.getState();
      globalThis.navigation?.updateCurrentEntry({
        state: { ...(record(state) ? state : {}), quizAttempt: snapshot },
      });
      return persisted;
    } catch {
      // Keep the open quiz usable even if the browser refuses all writes.
      return false;
    }
  }
}

export function restoreAttempt<Q extends QuizQuestion>(
  key: string | undefined,
  initial: Attempt<Q>
): Attempt<Q> | undefined {
  const current: unknown = globalThis.history?.state?.quizAttempt;
  const page =
    typeof current === 'string' ? readStorage('quiz_' + current, 'sessionStorage') : current;
  const saved =
    record(page) && page['key'] === key ? page : key && snapshots().find(s => s['key'] === key);
  if (!saved) return;
  const { ids, phase, at, answers, mode } = saved;
  if (!missedIds(ids) || !count(at) || at >= ids.length || !record(phase) || !record(answers))
    return;
  if (mode !== initial.mode && mode !== 'mistakes') return;
  const subset = new Set(ids);
  const questions =
    mode === 'mistakes'
      ? initial.questions.filter(q => subset.has(questionId(q)))
      : initial.questions;
  // A question may have been taken out of the course since. The others must be in the same order.
  const places = questions.map(q => ids.indexOf(questionId(q)));
  if (!places.length || places.some((place, i) => place <= (places[i - 1] ?? -1))) return;
  const next = places.findIndex(place => place >= at);

  const result: Attempt<Q> = {
    ...initial,
    questions,
    mode: mode === 'mistakes' ? mode : initial.mode,
    at: next < 0 ? questions.length - 1 : next,
    answers: mode === 'week' ? { ...initial.answers } : {},
  };
  if (phase['kind'] === 'result' && typeof phase['expired'] === 'boolean') {
    result.phase = { kind: 'result', expired: phase['expired'] };
  } else if (mode === 'exam' && phase['kind'] === 'exam' && count(phase['ends'])) {
    result.phase = { kind: 'exam', ends: phase['ends'] };
  } else if (mode !== 'exam' && phase['kind'] === 'practice') {
    result.phase = { kind: 'practice' };
  } else return;

  for (const q of questions) {
    const id = questionId(q),
      entry = answers[id];
    if (!record(entry) || result.answers[id]) continue;
    const { selectedOptions, text, correct, version } = entry;
    if (
      typeof text !== 'string' ||
      !Array.isArray(selectedOptions) ||
      !selectedOptions.every(count)
    )
      continue;
    const answer = { selectedOptions, text };
    if (typeof version === 'string' && changed(q, { version })) continue;
    if (!validResponse(q, answer)) continue;
    const checked =
      result.phase.kind === 'result' ||
      (result.phase.kind === 'practice' && typeof correct === 'boolean');
    result.answers[id] = answered(
      q,
      checked && filled(answer) ? { ...answer, correct: grade(q, answer) } : answer
    );
  }
  if (mode === 'week' && initial.phase.kind === 'result') return initial;
  return result;
}

export function watchAttempt<Q extends QuizQuestion>(
  key: string,
  initial: Attempt<Q>,
  update: (state: Attempt<Q>) => void
) {
  function refresh() {
    const saved = restoreAttempt(key, initial);
    if (saved) update(saved);
  }
  function changed(event: StorageEvent) {
    if (event.key === storageKey && snapshots()[0]?.['key'] === key) refresh();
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
