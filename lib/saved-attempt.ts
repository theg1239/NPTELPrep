import { attemptSeed, questionId, type QuizQuestion } from './quiz';
import {
  answered,
  changed,
  examTime,
  filled,
  keep,
  marked,
  remark,
  slot,
  validResponse,
  type Attempt,
  type Marks,
} from './attempt';
import { sameVersion } from './question-version';
import { count, isCourseCode, record } from './validate';
import { missedIds, readStorage, saveStorage } from './storage';

const storageKey = 'quizAttempts',
  restartsKey = 'quizRestarts';

export function weekKey(code: string, week: number) {
  return code + ':' + String(week).padStart(8, '0');
}

function restarts() {
  const raw = readStorage(restartsKey);
  return record(raw) ? raw : {};
}

/** Pages left before a week was started over still hold its old answers. */
export function recordRestart(key: string) {
  return saveStorage(restartsKey, { ...restarts(), [key]: Date.now() });
}

function snapshots(): Record<string, unknown>[] {
  const raw = readStorage(storageKey);
  return Array.isArray(raw) ? raw.filter(record) : [];
}

/** The version each question of a saved attempt had. */
function versionsOf({ versions }: Record<string, unknown>) {
  const known: unknown[] = Array.isArray(versions) ? versions : [];
  return known.map(version => (typeof version === 'string' ? version : undefined));
}

function snapshotOf(key: string | undefined, state: Attempt<QuizQuestion>, name: string) {
  const { phase, answers, mode, at, questions } = state;
  const open = phase.kind !== 'result' && Object.values(answers).some(filled);
  const ids = questions.map(questionId),
    versions = questions.map(q => q.version);
  return { key, name, open, saved: Date.now(), phase, answers, mode, at, ids, versions };
}

export function closeAttempt(key: string) {
  const current = snapshots();
  if (
    !saveStorage(
      storageKey,
      current.map(s => (s['key'] === key ? { ...s, open: false } : s))
    )
  )
    saveStorage(
      storageKey,
      current.filter(s => s['key'] !== key)
    );
}

/** Closes unfinished mistake retries for a course once their remaining questions are resolved. */
export function closeResolvedMistakes(
  code: string,
  marks: Marks,
  options: {
    currentKey?: string | undefined;
    finished?: readonly QuizQuestion[];
    restartedWeek?: number | undefined;
  } = {}
) {
  const current = snapshots();
  if (!current.length) return;
  const prefix = code + ':';
  const restartedKey =
    options.restartedWeek !== undefined ? weekKey(code, options.restartedWeek) : undefined;
  const { finished = [] } = options;
  let edited = false;
  const next = current.map(s => {
    const key = s['key'];
    if (
      s['open'] !== true ||
      s['mode'] !== 'mistakes' ||
      typeof key !== 'string' ||
      !key.startsWith(prefix) ||
      key === options.currentKey
    )
      return s;
    if (key === restartedKey) {
      edited = true;
      return { ...s, open: false };
    }
    const { ids, answers } = s;
    if (!missedIds(ids) || !record(answers)) return s;
    const known = versionsOf(s);
    const resolved = ids.every((id, i) => {
      const entry = answers[id];
      if (record(entry) && typeof entry['correct'] === 'boolean') return true;
      const [w = '0', n = '0'] = id.split('-');
      const version = known[i];
      if (
        finished.some(
          q => questionId(q) === id || (q.week === Number(w) && sameVersion(version, q.version))
        )
      )
        return true;
      const at = slot(marks, {
        week: Number(w),
        number: Number(n),
        ...(version && { version }),
      });
      return at !== undefined && marks[at]?.correct === true;
    });
    if (!resolved) return s;
    edited = true;
    return { ...s, open: false };
  });
  if (edited && !saveStorage(storageKey, next))
    saveStorage(
      storageKey,
      next.filter(s => s['open'] === true)
    );
}

/** Puts an attempt first in the list every tab shares. Finished ones make way for the others. */
export function listAttempt(key: string, state: Attempt<QuizQuestion>, name = '') {
  let finished = 4;
  const others = snapshots()
    .filter(s => s['key'] !== key && (s['open'] === true || finished-- > 0))
    .slice(0, 19);
  const next = snapshotOf(key, state, name);
  if (saveStorage(storageKey, [next, ...others])) return true;
  // Drop finished snapshots when storage is nearly full so active attempts still fit.
  const open = others.filter(s => s['open'] === true);
  if (open.length < others.length && saveStorage(storageKey, [next, ...open])) return true;
  if (!next.open) closeAttempt(key);
  return false;
}

/** Reads a saved quiz or exam, with the address that brings its own questions up again. */
function listing(snapshot: Record<string, unknown>) {
  const { key, name, open, saved, phase, mode, at, ids } = snapshot;
  if (typeof key !== 'string' || typeof name !== 'string') return [];
  const [course, attempt] = key.split(':');
  if (!isCourseCode(course) || attemptSeed(attempt) === undefined) return [];
  if (!count(saved) || !count(at) || !missedIds(ids) || at >= ids.length || !record(phase))
    return [];
  const exam = mode === 'exam';
  const versions = versionsOf(snapshot);
  // The version finds a question again after the course has been given other numbers.
  const list = ids.map((id, i) => (versions[i] === undefined ? id : id + '.' + versions[i]));
  const picked =
    mode === 'mistakes' ? 'review=' : (exam ? 'style=exam' : 'style=practice') + '&ids=';
  return [
    {
      key,
      course,
      name,
      saved,
      open: open === true,
      title: exam ? 'Exam' : mode === 'mistakes' ? 'Mistakes' : 'Quiz',
      at,
      total: ids.length,
      versions: versions.filter(version => version !== undefined),
      expired: exam && count(phase['ends']) && Date.now() >= phase['ends'],
      href: '/courses/' + course + '/quiz?' + picked + list.join() + '&attempt=' + attempt,
    },
  ];
}

/** The quizzes and exams with answers that were not finished, latest first. */
export function unfinished(code?: string) {
  return snapshots()
    .flatMap(listing)
    .filter(({ open, course }) => open && (!code || code === course));
}

/** A quiz or exam by its key, also once it is finished. */
export function savedQuiz(key: string) {
  return snapshots()
    .filter(s => s['key'] === key)
    .flatMap(listing)[0];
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

type Draft = { selectedOptions: number[]; text: string; correct?: boolean; version?: string };
function response(value: unknown): value is Draft {
  if (!record(value)) return false;
  const { selectedOptions, text, correct, version } = value;
  return (
    typeof text === 'string' &&
    Array.isArray(selectedOptions) &&
    selectedOptions.every(count) &&
    (correct === undefined || typeof correct === 'boolean') &&
    (version === undefined || typeof version === 'string')
  );
}

function loadDrafts(code: string) {
  const raw = readStorage('drafts_' + code),
    drafts: Record<string, Draft> = {};
  for (const [id, draft] of Object.entries(record(raw) ? raw : {}))
    if (response(draft)) drafts[id] = draft;
  return drafts;
}

/** An answer picked in a week's quiz but not checked yet. Only checked ones are kept as marks. */
export function saveDrafts(
  code: string,
  next: Attempt<QuizQuestion>,
  previous: Attempt<QuizQuestion>
) {
  const drafts = loadDrafts(code);
  let edited = false;
  for (const q of next.questions) {
    const id = questionId(q),
      entry = next.answers[id];
    if (entry === previous.answers[id]) continue;
    const old = slot(drafts, q);
    if (entry && filled(entry) && !marked(entry)) keep(drafts, q, entry);
    else if (old !== undefined) delete drafts[old];
    else continue;
    edited = true;
  }
  return !edited || saveStorage('drafts_' + code, drafts);
}

export function withDrafts<Q extends QuizQuestion>(code: string, week: Attempt<Q>): Attempt<Q> {
  const drafts = loadDrafts(code);
  const answers = { ...week.answers };
  for (const q of week.questions) {
    const id = questionId(q),
      draft = drafts[slot(drafts, q) ?? ''];
    if (answers[id] || !draft || !validResponse(q, draft)) continue;
    const { selectedOptions, text } = draft;
    answers[id] = answered(q, { selectedOptions, text });
  }
  return { ...week, answers };
}

export function restoreAttempt<Q extends QuizQuestion>(
  key: string | undefined,
  initial: Attempt<Q>,
  sharedKey?: string
): Attempt<Q> | undefined {
  const current: unknown = globalThis.history?.state?.quizAttempt;
  const page =
    typeof current === 'string' ? readStorage('quiz_' + current, 'sessionStorage') : current;
  const restarted = !key && sharedKey ? restarts()[sharedKey] : undefined;
  const outdated = (saved: unknown) => count(restarted) && count(saved) && saved < restarted;
  const local = record(page) && page['key'] === key && !outdated(page['saved']) ? page : undefined;
  const shared = key ? snapshots().find(s => s['key'] === key) : undefined;
  let saved =
    local &&
    (!shared ||
      (count(local['saved']) && (!count(shared['saved']) || local['saved'] > shared['saved'])))
      ? local
      : shared;
  if (saved && !key && sharedKey && saved['mode'] === 'mistakes') {
    const shared = snapshots().find(s => s['key'] === sharedKey);
    if (
      shared &&
      shared['mode'] === 'mistakes' &&
      count(shared['saved']) &&
      (!count(saved['saved']) || shared['saved'] >= saved['saved'])
    )
      saved = shared;
  }
  if (!saved) return;
  const { ids, phase, at, answers, mode } = saved;
  if (!missedIds(ids) || !count(at) || at >= ids.length || !record(phase) || !record(answers))
    return;
  if (mode !== initial.mode && mode !== 'mistakes') return;
  const known = versionsOf(saved);
  const placeOf = (q: Q) => {
    const own = ids.indexOf(questionId(q));
    if (q.version === undefined || (own >= 0 && sameVersion(known[own], q.version))) return own;
    const moved = ids.findIndex(
      (id, i) => sameVersion(known[i], q.version) && id.startsWith(q.week + '-')
    );
    return moved < 0 ? own : moved;
  };
  let questions =
    mode === 'mistakes' ? initial.questions.filter(q => placeOf(q) >= 0) : initial.questions;
  // A question may have been taken out of the course since. The others must be in the same order.
  const places = questions.map(placeOf);
  if (!places.length || places.some((place, i) => place <= (places[i - 1] ?? -1))) return;
  const next = places.findIndex(place => place >= at);
  const ended = phase['kind'] === 'result';
  if (ended) {
    // A result says nothing about an answer to a question that has changed since.
    questions = questions.filter((q, i) => {
      const entry = answers[ids[places[i] ?? -1] ?? ''];
      return !response(entry) || !filled(entry) || remark(q, entry);
    });
    // A week asks it again instead.
    if (!questions.length || (mode === 'week' && questions.length < places.length)) return;
  }

  const result: Attempt<Q> = {
    ...initial,
    questions,
    mode: mode === 'mistakes' ? mode : initial.mode,
    at: next < 0 || next >= questions.length ? questions.length - 1 : next,
    answers: mode === 'week' ? { ...initial.answers } : {},
  };
  if (phase['kind'] === 'result' && typeof phase['expired'] === 'boolean') {
    result.phase = { kind: 'result', expired: phase['expired'] };
  } else if (mode === 'exam' && phase['kind'] === 'exam' && count(phase['ends'])) {
    // With the clock set back since, it would show more time than the exam has.
    const { phase: fresh } = initial;
    const most =
      fresh.kind === 'exam'
        ? fresh.ends + (ids.length - initial.questions.length) * 60000
        : Infinity;
    result.phase = { kind: 'exam', ends: Math.min(phase['ends'], most) };
  } else if (mode !== 'exam' && phase['kind'] === 'practice') {
    result.phase = { kind: 'practice' };
  } else return;

  for (const q of questions) {
    const id = questionId(q),
      entry = answers[ids[placeOf(q)] ?? ''];
    if (result.answers[id] || !response(entry)) continue;
    if (changed(q, entry) || !validResponse(q, entry)) continue;
    const { selectedOptions, text, correct } = entry;
    const checked = ended || (result.phase.kind === 'practice' && correct !== undefined);
    const answer =
      checked && filled(entry) ? remark(q, entry) : answered(q, { selectedOptions, text });
    if (answer) result.answers[id] = answer;
  }
  if (mode === 'week' && initial.phase.kind === 'result') return initial;
  return result;
}

export function watchAttempt<Q extends QuizQuestion>(
  key: string,
  initial: Attempt<Q>,
  update: (state: Attempt<Q>) => void
) {
  const entryOf = () => {
    const entry = snapshots().find(s => s['key'] === key);
    return entry ? JSON.stringify(entry) : undefined;
  };
  let last = entryOf();
  function refresh() {
    last = entryOf();
    const fresh =
      initial.phase.kind === 'exam'
        ? {
            ...initial,
            phase: { kind: 'exam' as const, ends: Date.now() + examTime(initial.questions) },
          }
        : initial;
    const saved = restoreAttempt(key, fresh);
    if (saved) update(saved);
  }
  function changed(event: StorageEvent) {
    if (event.key !== storageKey) return;
    const next = entryOf();
    if (next !== undefined && next !== last) refresh();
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
