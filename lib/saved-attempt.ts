import { grade, questionId, type QuizQuestion } from './quiz';
import { filled, validResponse, type Attempt } from './attempt';
import { count, record } from './validate';
import { missedIds, readStorage, saveStorage } from './storage';

const storageKey = 'quizAttempts';

function snapshots(): Record<string, unknown>[] {
  const raw = readStorage(storageKey);
  return Array.isArray(raw) ? raw.filter(record) : [];
}

export function saveAttempt(key: string, state: Attempt<QuizQuestion>) {
  const { phase, answers, mode, at, questions } = state;
  const snapshot = { key, phase, answers, mode, at, ids: questions.map(questionId) };
  saveStorage(storageKey, [
    snapshot,
    ...snapshots()
      .filter(s => s['key'] !== key)
      .slice(0, 4),
  ]);
}

export function restoreAttempt<Q extends QuizQuestion>(
  key: string,
  initial: Attempt<Q>
): Attempt<Q> | undefined {
  const saved = snapshots().find(s => s['key'] === key);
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
  if (questions.length !== ids.length || questions.some((q, i) => ids[i] !== questionId(q))) return;

  const result: Attempt<Q> = {
    ...initial,
    questions,
    mode: mode === 'mistakes' ? mode : initial.mode,
    at,
    answers: {},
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
    if (!record(entry)) continue;
    const { selectedOptions, text, correct } = entry;
    if (
      typeof text !== 'string' ||
      !Array.isArray(selectedOptions) ||
      !selectedOptions.every(count)
    )
      continue;
    const answer = { selectedOptions, text };
    if (!validResponse(q, answer)) continue;
    const checked =
      result.phase.kind === 'result' ||
      (result.phase.kind === 'practice' && typeof correct === 'boolean');
    result.answers[id] =
      checked && filled(answer) ? { ...answer, correct: grade(q, answer) } : answer;
  }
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
