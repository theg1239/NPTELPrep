import { expect, it, vi, afterEach } from 'vitest';
import { courses } from './fixtures';
import {
  listAttempt,
  restoreAttempt,
  saveAttempt,
  saveDrafts,
  unfinished,
  watchAttempt,
  withDrafts,
} from '@/lib/saved-attempt';
import { advance, start, stray, timeNotice, type Event } from '@/lib/attempt';
import { versioned } from '@/lib/question-version';
import { gradable, markable, questionId, selectQuiz } from '@/lib/quiz';
import {
  continuation,
  currentMarks,
  currentMissed,
  loadMarks,
  misses,
  persist,
  recent,
  rememberWeek,
  resumeWeek,
  syncWeek,
  watchWeek,
} from '@/lib/progress';
import { courseProgress, readStorage, reviewIds, saveStorage } from '@/lib/storage';
const questions = courses[0].assignments.flatMap(a =>
  versioned(a.questions).map(q => ({ ...q, week: a.week }))
);
const code = courses[0].code;
afterEach(() => vi.unstubAllGlobals());
it('says how long is left once as an exam clock passes each mark', () => {
  const notices = Array.from({ length: 600 }, (_, i) => timeNotice(600 - i, 599 - i)).filter(
    Boolean
  );
  expect(notices).toEqual([
    '5 minutes left',
    '1 minute left',
    '30 seconds left',
    '10 seconds left',
  ]);
  // A tab that slept through a mark says what is left now.
  expect(timeNotice(200, 41)).toBe('41 seconds left');
  expect(timeNotice(60, 60)).toBeUndefined();
});
it('locks practice answers, waits for multi-select and retries only wrong answers', () => {
  let state = advance(start(questions, 'practice', 0), { type: 'pick', index: 0 }, 1);
  expect(state.answers['1-1']?.correct).toBe(false);
  expect(advance(state, { type: 'pick', index: 1 }, 2)).toBe(state);
  state = advance(state, { type: 'go', at: 1 }, 3);
  state = advance(state, { type: 'pick', index: 0 }, 4);
  expect(state.answers['1-2']?.correct).toBeUndefined();
  state = advance(state, { type: 'pick', index: 2 }, 5);
  state = advance(state, { type: 'check' }, 6);
  expect(state.answers['1-2']?.correct).toBe(true);
  state = advance(state, { type: 'finish' }, 7);
  expect(advance(state, { type: 'retry' }, 8).questions).toEqual(questions.slice(0, 1));
});
it('continues at the next unanswered question, wrapping once then hiding completed courses', () => {
  const weeks = [
    { week: 0, ids: ['0-1'] },
    { week: 2, ids: ['2-1'] },
    { week: 4, ids: ['4-1', '4-3'] },
  ];
  const answer = { selectedOptions: [0], text: '', correct: false };
  const marks = { '2-1': answer, '4-1': answer };
  expect(continuation(weeks, 2, marks)).toEqual({ week: 4, at: 1, total: 2 });
  const more = { ...marks, '4-3': answer };
  expect(continuation(weeks, 2, more)?.week).toBe(0);
  expect(continuation(weeks, 0, { ...more, '0-1': answer })).toBeUndefined();
  expect(start(questions.slice(0, 1), 'week', 1, { '1-1': answer }).phase.kind).toBe('result');
});

it('grades at the absolute exam deadline even when the next event is an edit', () => {
  const exam = start(questions.slice(0, 3), 'exam', 100);
  let state = advance(exam, { type: 'pick', index: 1 }, 101);
  expect(state.answers['1-1']?.correct).toBeUndefined();
  state = advance(state, { type: 'go', at: 2 }, 111);
  state = advance(state, { type: 'type', value: 'eight' }, 180099);
  state = advance(state, { type: 'type', value: '7' }, 180100);
  expect(state.phase).toEqual({ kind: 'result', expired: true });
  expect(state.answers['2-1']?.correct).toBe(true);
  expect(state.answers['1-1']?.correct).toBe(true);
  expect(state.answers['1-2']).toBeUndefined();
});
it('never gives an exam more than its full time when the clock is put back', () => {
  const hour = 3_600_000;
  const exam = start(questions.slice(0, 3), 'exam', hour);
  const state = advance(exam, { type: 'pick', index: 1 }, hour + 1000);
  expect(advance(state, { type: 'tick' }, hour + 1000)).toBe(state);
  const back = advance(state, { type: 'tick' }, 5000);
  expect(back.phase).toEqual({ kind: 'exam', ends: 185_000 });
  expect(back.answers).toEqual(state.answers);
  expect(advance(back, { type: 'tick' }, 185_000).phase).toEqual({ kind: 'result', expired: true });
});
it('ignores the second half of a double tap once the button does something else', () => {
  expect(stray({ action: 'Skip', time: 1000 }, { action: 'Finish', time: 1150 })).toBe(true);
  expect(stray({ action: 'Check', time: 1000 }, { action: 'Next', time: 1150 })).toBe(true);
  expect(stray({ action: 'Skip', time: 1000 }, { action: 'Skip', time: 1150 })).toBe(false);
  expect(stray({ action: 'Next', time: 1000 }, { action: 'Finish', time: 1500 })).toBe(false);
});
it('resumes a week with checked answers and keeps unrelated migrated misses and old progress', async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  saveStorage('courseProgress', { [code]: 84 });
  saveStorage('quizProgress', { [code]: { score: 2, total: 3, missed: ['1-1', '2-1'] } });
  expect(loadMarks(code)).toEqual({});
  const qs = questions.slice(0, 2);
  rememberWeek(code, 'Course', { week: 1, ids: ['1-1', '1-2'] });
  expect(recent()?.course).toBe(code);
  const initial = start(qs, 'week', 0);
  const state = advance(initial, { type: 'pick', index: 1 }, 1);
  persist(code, 2, state, initial);
  expect(start(qs, 'week', 10, loadMarks(code)).at).toBe(1);
  expect(misses(loadMarks(code), await reviewIds(code, async () => []))).toEqual(['2-1']);
  persist(code, 2, advance(state, { type: 'finish' }, 3), state);
  expect(courseProgress()[code]).toBe(84);
  expect(await reviewIds(code, async () => [])).toEqual(['2-1']);
});

it('resumes answers and marks at the same position and expires an exam only once', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const exam = start(questions.slice(0, 3), 'exam', 100);
  let state = advance(exam, { type: 'pick', index: 1 }, 101);
  state = advance(state, { type: 'go', at: 2 }, 102);
  state = advance(state, { type: 'type', value: 'eight' }, 103);
  saveAttempt('a', state);
  expect(restoreAttempt('b', exam)).toBeUndefined();
  expect(restoreAttempt('a', start(exam.questions, 'exam', 5000))).toEqual(state);
  const reloaded = restoreAttempt('a', exam);
  if (!reloaded) throw Error('Missing saved attempt');
  const result = advance(reloaded, { type: 'tick' }, 180100);
  expect(result.phase).toEqual({ kind: 'result', expired: true });
  expect(result.answers['2-1']?.correct).toBe(true);
  saveAttempt('a', result);
  expect(restoreAttempt('a', exam)).toEqual(result);
  const practice = start(questions, 'practice', 100);
  const answer = advance(practice, { type: 'pick', index: 0 }, 101);
  saveAttempt('p', answer);
  expect(restoreAttempt('p', practice)).toEqual(answer);
  expect(restoreAttempt('p', start(questions.toReversed(), 'practice', 1))).toBeUndefined();
  for (let i = 0; i < 20; i++) saveAttempt('new' + i, exam);
  expect(restoreAttempt('a', exam)).toBeUndefined();
  expect(restoreAttempt('new19', exam)).toEqual(exam);
  expect(saved.size).toBe(1);
});

it('keeps a correction from another tab when checking or finishing an older week', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const week = start(questions.slice(0, 2), 'week', 0);
  const older = advance(week, { type: 'pick', index: 0 }, 1);
  persist(code, 2, older, week);
  const retry = start(questions.slice(0, 1), 'mistakes', 2);
  persist(code, 2, advance(retry, { type: 'pick', index: 1 }, 3), retry);
  let state = advance(older, { type: 'go', at: 1 }, 4);
  state = advance(state, { type: 'pick', index: 0 }, 5);
  const checked = advance(state, { type: 'check' }, 6);
  persist(code, 2, checked, state);
  expect(loadMarks(code)['1-1']?.correct).toBe(true);
  expect(loadMarks(code)['1-2']?.correct).toBe(false);
  const result = advance(checked, { type: 'finish' }, 7);
  persist(code, 2, result, checked);
  expect(loadMarks(code)['1-1']?.correct).toBe(true);
  persist(code, 2, advance(result, { type: 'restart' }, 8), result);
  expect(loadMarks(code)).toEqual({});
});

it('does not bring back corrected mistakes when a week is started over', async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const toRetry = async () => misses(loadMarks(code), await reviewIds(code, async () => []));
  const week = start(questions.slice(0, 2), 'week', 0);
  let state = advance(week, { type: 'pick', index: 0 }, 1);
  state = advance(advance(state, { type: 'go', at: 1 }, 2), { type: 'pick', index: 1 }, 3);
  const result = advance(state, { type: 'finish' }, 4);
  persist(code, 2, result, week);
  expect(await toRetry()).toEqual(['1-1', '1-2']);
  const retry = start(questions.slice(0, 2), 'mistakes', 5);
  persist(code, 2, advance(retry, { type: 'pick', index: 1 }, 6), retry);
  persist(code, 2, advance(result, { type: 'restart' }, 7), result);
  expect(loadMarks(code)).toEqual({});
  expect(await toRetry()).toEqual(['1-2']);
});

it('updates an open exam when another tab answers or submits the same attempt', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const tab = new EventTarget();
  vi.stubGlobal('window', tab);
  function notify() {
    tab.dispatchEvent(Object.assign(new Event('storage'), { key: 'quizAttempts' }));
  }
  const exam = start(questions, 'exam', 100);
  const update = vi.fn();
  saveAttempt('a', exam);
  const stop = watchAttempt('a', exam, update);
  const answer = advance(exam, { type: 'pick', index: 1 }, 101);
  saveAttempt('b', answer);
  notify();
  expect(update).not.toHaveBeenCalled();
  saveAttempt('a', answer);
  notify();
  expect(update).toHaveBeenCalledWith(answer);
  const result = advance(answer, { type: 'finish' }, 102);
  saveAttempt('a', result);
  notify();
  expect(update).toHaveBeenLastCalledWith(result);
  stop();
  saveAttempt('a', exam);
  notify();
  expect(update).toHaveBeenCalledTimes(2);
});

it('catches cross-tab attempt updates even after another quiz is saved on top and prefers newer shared snapshots', () => {
  const saved = new Map<string, string>();
  const tabSaved = new Map<string, string>();
  let full = true;
  vi.stubGlobal('localStorage', {
    getItem: saved.get.bind(saved),
    setItem(k: string, v: string) {
      if (full) throw new DOMException('Full', 'QuotaExceededError');
      saved.set(k, v);
    },
  });
  vi.stubGlobal('sessionStorage', {
    getItem: tabSaved.get.bind(tabSaved),
    setItem: tabSaved.set.bind(tabSaved),
  });
  tabHistory();
  const tab = new EventTarget();
  vi.stubGlobal('window', tab);

  const exam = start(questions, 'exam', 100);
  const first = advance(exam, { type: 'pick', index: 0 }, 101);
  vi.spyOn(Date, 'now').mockReturnValue(1000);
  // Storage is full: falls back to sessionStorage + history.state.
  expect(saveAttempt('a', first)).toBe(false);
  const update = vi.fn();
  const stop = watchAttempt('a', exam, update);

  // Storage frees up; another tab finishes attempt 'a' and then starts attempt 'b'.
  full = false;
  const finished = advance(first, { type: 'finish' }, 102);
  vi.spyOn(Date, 'now').mockReturnValue(2000);
  saveAttempt('a', finished);
  saveAttempt('b', exam);
  tab.dispatchEvent(Object.assign(new Event('storage'), { key: 'quizAttempts' }));
  expect(update).toHaveBeenCalledWith(finished);
  expect(restoreAttempt('a', exam)).toEqual(finished);
  stop();
  vi.restoreAllMocks();
});

it('keeps the fresh deadline when another tab restarts an exam later', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const tab = new EventTarget();
  vi.stubGlobal('window', tab);
  const startAt = Date.now() - 600_000;
  const exam = start(questions.slice(0, 3), 'exam', startAt);
  const update = vi.fn();
  const stop = watchAttempt('a', exam, update);

  const now = Date.now();
  const restarted = start(questions.slice(0, 3), 'exam', now);
  saveAttempt('a', restarted);
  tab.dispatchEvent(Object.assign(new Event('storage'), { key: 'quizAttempts' }));
  expect(update).toHaveBeenCalledWith(restarted);
  stop();
});

it('reopens a damaged week answer without losing other checked answers', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const marks = {
    '1-1': { selectedOptions: [999], text: '', correct: true },
    '1-2': { selectedOptions: [0, 2], text: '', correct: false },
    '2-1': { selectedOptions: [], text: ' ', correct: false },
  };
  saveStorage('answers_' + code, marks);
  const week = resumeWeek(code, questions.slice(0, 3));
  expect(week.phase.kind).toBe('practice');
  expect(week.at).toBe(0);
  expect(week.answers).toEqual({
    '1-2': { ...marks['1-2'], correct: true, version: questions[1]?.version },
  });
  expect(loadMarks(code)).toEqual(week.answers);
});

it('regrades filled answers in a saved result even if a mark is missing', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const exam = start(questions.slice(0, 3), 'exam', 100);
  const result = advance(exam, { type: 'finish' }, 101);
  saveAttempt('a', {
    ...result,
    answers: {
      '1-1': { text: '', selectedOptions: [999], correct: true },
      '1-2': { text: '', selectedOptions: [] },
      '2-1': { text: '8', selectedOptions: [] },
    },
  });
  const restored = restoreAttempt('a', exam);
  expect(restored?.phase.kind).toBe('result');
  expect(restored?.answers['1-1']).toBeUndefined();
  expect(restored?.answers['1-2']?.correct).toBeUndefined();
  expect(restored?.answers['2-1']?.correct).toBe(true);
});

function tabHistory() {
  const history = {
    state: { existing: true },
    replaceState(state: { existing: boolean }) {
      this.state = state;
    },
  };
  vi.stubGlobal('history', history);
  return history;
}

it('restores an unchecked answer and position only on the same history entry', () => {
  const history = tabHistory();
  const week = start(questions, 'week', 0);
  let state = advance(week, { type: 'go', at: 1 }, 1);
  state = advance(state, { type: 'pick', index: 0 }, 2);
  state = advance(state, { type: 'go', at: 2 }, 3);
  state = advance(state, { type: 'type', value: 'eig' }, 4);
  saveAttempt(undefined, state);
  expect(restoreAttempt(undefined, week)).toEqual(state);
  expect(history.state.existing).toBe(true);
  expect(restoreAttempt(undefined, start(questions.toReversed(), 'week', 0))).toBeUndefined();
  const updated = start(questions, 'week', 0, {
    '1-2': { selectedOptions: [0, 2], text: '', correct: true },
  });
  expect(restoreAttempt(undefined, updated)?.answers['1-2']).toEqual(updated.answers['1-2']);
  history.state = { existing: false };
  expect(restoreAttempt(undefined, week)).toBeUndefined();
});

it('keeps checked answers and a running exam in the current tab when storage is blocked', () => {
  vi.stubGlobal('localStorage', undefined);
  tabHistory();
  const week = start(questions, 'week', 0);
  const checked = advance(week, { type: 'pick', index: 1 }, 1);
  expect(rememberWeek(code, 'Course', { week: 1, ids: ['1-1', '1-2'] })).toBe(false);
  expect(persist(code, 2, checked, week)).toBe(false);
  expect(saveAttempt(undefined, checked)).toBe(true);
  expect(restoreAttempt(undefined, week)).toEqual(checked);
  const exam = start(questions, 'exam', 10);
  const answered = advance(exam, { type: 'pick', index: 0 }, 11);
  expect(saveAttempt('one', answered)).toBe(false);
  expect(restoreAttempt('one', start(questions, 'exam', 20))).toEqual(answered);
  expect(restoreAttempt('two', exam)).toBeUndefined();
});

it('keeps the last edit when WebKit limits repeated history writes', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: saved.get.bind(saved),
    setItem: saved.set.bind(saved),
  });
  const history = tabHistory();
  const week = start(questions.slice(2, 3), 'week', 0);
  saveAttempt(undefined, advance(week, { type: 'type', value: 'e' }, 1));
  history.replaceState = () => {
    throw new DOMException('Too many calls', 'SecurityError');
  };
  const latest = advance(week, { type: 'type', value: 'eight' }, 2);
  saveAttempt(undefined, latest);
  expect(restoreAttempt(undefined, week)).toEqual(latest);
});

function planet(options: string[], answers: string[]) {
  const question = {
    kind: 'choice' as const,
    number: 1,
    text: 'Largest planet?',
    multiple: false,
    options: options.map((text, i) => ({ label: 'AB'.charAt(i), text })),
    answers,
  };
  const [q] = versioned([{ ...question, week: 1 }]);
  if (!q) throw Error('Missing question');
  return q;
}
function index(questions: ReturnType<typeof planet>[]) {
  const marked = questions.map(q => markable(q, 1));
  return [{ week: 1, ids: marked.map(questionId), questions: marked }];
}
const before = planet(['Jupiter', 'Mars'], ['A']);
const reordered = planet(['Mars', 'Jupiter'], ['B']);

it('asks again when a corrected question replaces one that was answered', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const week = start([before], 'week', 0);
  persist(code, 1, advance(week, { type: 'pick', index: 0 }, 1), week);
  expect(resumeWeek(code, [before]).answers['1-1']?.correct).toBe(true);
  expect(currentMarks(code, index([before]))['1-1']?.correct).toBe(true);
  expect(currentMarks(code, index([reordered]))).toEqual({});
  expect(currentMissed(code, index([reordered]), ['1-1'])).toEqual([]);
  const again = resumeWeek(code, [reordered]);
  expect(again.phase.kind).toBe('practice');
  expect(again.answers).toEqual({});
  // An older page from the cache still has the answer that belongs to it.
  expect(resumeWeek(code, [before]).answers['1-1']?.correct).toBe(true);
  persist(code, 1, advance(again, { type: 'pick', index: 1 }, 2), again);
  expect(resumeWeek(code, [reordered]).answers['1-1']?.correct).toBe(true);
});

it('marks a saved answer again when only the answer key was corrected', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const week = start([before], 'week', 0);
  persist(code, 1, advance(week, { type: 'pick', index: 0 }, 1), week);
  const corrected = planet(['Jupiter', 'Mars'], ['B']);
  expect(resumeWeek(code, [corrected]).answers['1-1']?.correct).toBe(false);
  expect(loadMarks(code)['1-1']?.correct).toBe(false);
});

it('gives answers saved without a version one, unless a right answer would turn wrong', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const old = { '1-1': { selectedOptions: [0], text: '', correct: true } };
  saveStorage('answers_' + code, old);
  resumeWeek(code, [before]);
  expect(loadMarks(code)['1-1']?.version).toBe(before.version);
  saveStorage('answers_' + code, old);
  expect(resumeWeek(code, [reordered]).answers).toEqual({});
});

it('drops an exam answer when its question changes before the page is refreshed', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const exam = start([before], 'exam', 0);
  saveAttempt('a', advance(exam, { type: 'pick', index: 0 }, 1));
  expect(restoreAttempt('a', exam)?.answers['1-1']?.selectedOptions).toEqual([0]);
  const restored = restoreAttempt('a', start([reordered], 'exam', 5));
  expect(restored?.answers).toEqual({});
  expect(restored?.phase).toEqual({ kind: 'exam', ends: 60000 });
});

function browserStorage() {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
}
/** What the quiz page picks for a link. */
function follow(href: string) {
  const query = Object.fromEntries(new URL(href, 'https://x.test').searchParams);
  return selectQuiz(courses[0].assignments, query);
}

it('leads back to an exam with answers until it is finished', () => {
  browserStorage();
  const now = Date.now();
  const exam = start(questions.filter(gradable).toReversed(), 'exam', now);
  saveAttempt(code + ':0000abcd', exam, 'Course');
  expect(unfinished()).toEqual([]);
  let state = advance(exam, { type: 'go', at: 1 }, now);
  state = advance(state, { type: 'pick', index: 0 }, now);
  saveAttempt(code + ':0000abcd', state, 'Course');
  expect(unfinished('106106127')).toEqual([]);
  const [left] = unfinished(code);
  if (!left) throw Error('Missing exam');
  expect(left).toMatchObject({ name: 'Course', title: 'Exam', at: 1, total: 3, expired: false });
  const { mode, questions: again } = follow(left.href);
  expect(again.map(q => q.text)).toEqual(state.questions.map(q => q.text));
  expect(restoreAttempt(left.key, start(again, mode, now + 5000))).toMatchObject({
    at: 1,
    answers: state.answers,
    phase: state.phase,
  });
  saveAttempt(code + ':0000abcd', advance(state, { type: 'finish' }, now), 'Course');
  expect(unfinished()).toEqual([]);
});

it('says when the time of an unfinished exam ran out', () => {
  browserStorage();
  const exam = start(questions, 'exam', Date.now() - 3_600_000);
  const state = advance(exam, { type: 'pick', index: 1 }, Date.now() - 3_599_000);
  saveAttempt(code + ':0000abcd', state, 'Course');
  expect(unfinished(code)[0]?.expired).toBe(true);
});

it('leads back to mistakes that were being retried', () => {
  browserStorage();
  const retry = start(questions.slice(0, 2), 'mistakes', 0);
  const state = advance(retry, { type: 'pick', index: 1 }, 1);
  listAttempt(code + ':00000001', state, 'Course');
  const [left] = unfinished(code);
  if (!left) throw Error('Missing quiz');
  const { mode, questions: again } = follow(left.href);
  expect(mode).toBe('mistakes');
  expect(restoreAttempt(left.key, start(again, mode, 2))?.answers).toEqual(state.answers);
});

it('resumes shuffled mistakes retried from a custom quiz or exam', () => {
  browserStorage();
  const shuffled = questions.filter(gradable).toReversed();
  const retry = start(shuffled, 'mistakes', 0);
  let state = advance(retry, { type: 'type', value: '8' }, 1);
  state = advance(advance(state, { type: 'check' }, 2), { type: 'go', at: 1 }, 3);
  saveAttempt(code + ':0000cafe', state, 'Course');
  const [left] = unfinished(code);
  if (!left) throw Error('Missing shuffled retry');
  const { mode, questions: again } = follow(left.href);
  expect(mode).toBe('mistakes');
  expect(again.map(q => q.text)).toEqual(shuffled.map(q => q.text));
  expect(restoreAttempt(left.key, start(again, mode, 4))).toMatchObject({
    at: 1,
    answers: state.answers,
  });
});

it('uses the finished shared retry when going back to a week mistakes page', () => {
  browserStorage();
  const history = tabHistory();
  const qs = questions.slice(0, 2);
  const key = code + ':00000001';
  const retry = start(qs, 'mistakes', 0);
  const partial = advance(retry, { type: 'pick', index: 1 }, 1);
  // Saved on the week page in history state and listed under the shared week retry key.
  saveAttempt(undefined, partial, 'Course');
  listAttempt(key, partial, 'Course');
  const weekEntry = history.state;
  // Finished later on another history entry via Continue quiz under the shared key.
  history.state = { existing: true };
  let done = advance(partial, { type: 'go', at: 1 }, 2);
  done = advance(advance(done, { type: 'pick', index: 0 }, 3), { type: 'pick', index: 2 }, 4);
  done = advance(advance(done, { type: 'check' }, 5), { type: 'finish' }, 6);
  saveAttempt(key, done, 'Course');
  // Returning via Back restores the week history entry.
  history.state = weekEntry;
  const restored = restoreAttempt(undefined, start(qs, 'week', 7), key);
  expect(restored?.phase).toEqual({ kind: 'result', expired: false });
  expect(restored?.answers['1-1']?.correct).toBe(true);
  expect(restored?.answers['1-2']?.correct).toBe(true);
});

it('closes stale unfinished mistake retries once resolved or superseded', () => {
  browserStorage();
  const qs = questions.slice(0, 2);
  // Start a week mistake retry and answer only Q1, leaving Q2 unanswered.
  const retry = start(qs, 'mistakes', 0);
  const partial = advance(retry, { type: 'pick', index: 1 }, 1);
  listAttempt(code + ':00000001', partial, 'Course');
  persist(code, 2, partial, retry, code + ':00000001');
  expect(unfinished(code).map(u => u.key)).toEqual([code + ':00000001']);

  // Answering an unrelated question leaves the mistake retry open.
  const week2 = start(questions.slice(2, 3), 'week', 2);
  const week2Ans = advance(advance(week2, { type: 'type', value: '8' }, 3), { type: 'check' }, 4);
  persist(code, 2, week2Ans, week2);
  expect(unfinished(code).map(u => u.key)).toEqual([code + ':00000001']);

  // Finishing another "Your mistakes" attempt covering Q2 closes the stale retry even if Q2 was missed again.
  const another = start(qs.slice(1), 'mistakes', 5);
  const anotherWrong = advance(
    advance(another, { type: 'pick', index: 0 }, 6),
    { type: 'check' },
    7
  );
  const anotherDone = advance(anotherWrong, { type: 'finish' }, 8);
  saveAttempt(code + ':aaaa1111', anotherDone, 'Course');
  persist(code, 2, anotherDone, anotherWrong, code + ':aaaa1111');
  expect(unfinished(code)).toEqual([]);

  // Fixing the remaining mistake in a practice quiz also closes an open mistake retry.
  listAttempt(code + ':bbbb2222', partial, 'Course');
  const practice = start(qs.slice(1), 'practice', 9);
  const fixed = advance(
    advance(advance(practice, { type: 'pick', index: 0 }, 10), { type: 'pick', index: 2 }, 11),
    { type: 'check' },
    12
  );
  persist(code, 2, fixed, practice, code + ':cccc3333');
  expect(unfinished(code)).toEqual([]);

  // Starting a week over closes that week's partial mistake retry.
  listAttempt(code + ':00000001', partial, 'Course');
  const weekResult = advance(start(qs, 'week', 13), { type: 'finish' }, 14);
  persist(code, 2, advance(weekResult, { type: 'restart' }, 15), weekResult);
  expect(unfinished(code)).toEqual([]);
});

it('does not bring back the old answers when going back after a week is started over', () => {
  browserStorage();
  const history = tabHistory();
  vi.useFakeTimers({ now: 100 });
  const week = start(questions.slice(0, 2), 'week', 0);
  const half = advance(week, { type: 'pick', index: 1 }, 1);
  saveAttempt(undefined, half, 'Course');
  const left = history.state;
  const fresh = start(questions.slice(0, 2), 'week', 9);
  expect(restoreAttempt(undefined, fresh, code + ':00000001')?.answers).toEqual(half.answers);
  const result = advance(half, { type: 'finish' }, 2);
  vi.setSystemTime(200);
  persist(code, 2, advance(result, { type: 'restart' }, 3), result);
  vi.useRealTimers();
  history.state = left;
  expect(restoreAttempt(undefined, fresh, code + ':00000001')).toBeUndefined();
});

it('keeps an unfinished quiz however many others are finished after it', () => {
  browserStorage();
  const state = advance(start(questions, 'practice', 0), { type: 'pick', index: 0 }, 1);
  saveAttempt(code + ':0000abcd', state, 'Course');
  const done = advance(state, { type: 'finish' }, 2);
  for (let i = 10; i < 40; i++) saveAttempt(code + ':000000' + i, done, 'Course');
  expect(unfinished().map(u => u.key)).toEqual([code + ':0000abcd']);
  expect(restoreAttempt(code + ':00000039', state)).toEqual(done);
});

it('drops finished snapshots when storage is nearly full and closes ended exams at zero free bytes', () => {
  const saved = new Map<string, string>();
  let limit = Infinity;
  vi.stubGlobal('localStorage', {
    getItem: saved.get.bind(saved),
    setItem(key: string, value: string) {
      let size = value.length;
      for (const [k, v] of saved) if (k !== key) size += v.length;
      if (size > limit) throw new DOMException('Full', 'QuotaExceededError');
      saved.set(key, value);
    },
  });
  const exam = start(questions, 'exam', 100);
  const answered = advance(exam, { type: 'pick', index: 0 }, 101);
  const done = advance(answered, { type: 'finish' }, 102);
  // Fill with 4 finished snapshots and 1 open exam.
  for (let i = 0; i < 4; i++) listAttempt(code + ':0000000' + i, done, 'Course');
  listAttempt(code + ':11111111', answered, 'Course');
  const currentBytes = saved.get('quizAttempts')?.length ?? 0;
  // Cap storage just above the current size so adding another exam only fits after evicting finished ones.
  limit = currentBytes;
  expect(listAttempt(code + ':22222222', answered, 'Course')).toBe(true);
  expect(unfinished(code).map(u => u.key)).toEqual([code + ':22222222', code + ':11111111']);
  // Now cap at exact current size (0 free bytes) and end the active exam: it must not stay stuck open.
  limit = saved.get('quizAttempts')?.length ?? 0;
  expect(listAttempt(code + ':22222222', done, 'Course')).toBe(false);
  expect(unfinished(code).map(u => u.key)).toEqual([code + ':11111111']);
});

it('keeps the other answers when a question is taken out of an unfinished quiz', () => {
  browserStorage();
  const quiz = start(questions, 'practice', 0);
  let state = advance(quiz, { type: 'pick', index: 0 }, 1);
  state = advance(state, { type: 'go', at: 2 }, 2);
  saveAttempt('a', state);
  const restored = restoreAttempt('a', start(questions.slice(0, 2), 'practice', 3));
  expect(restored?.at).toBe(1);
  expect(restored?.answers).toEqual(state.answers);
  expect(
    restoreAttempt('a', start(questions.slice(1).toReversed(), 'practice', 3))
  ).toBeUndefined();
});

it('keeps an answer that was picked but not checked when the tab is closed', () => {
  browserStorage();
  const week = () => withDrafts(code, resumeWeek(code, questions));
  let state = week();
  const send = (event: Event) => {
    const next = advance(state, event, 1);
    saveDrafts(code, next, state);
    persist(code, 1, next, state);
    state = next;
  };
  send({ type: 'go', at: 1 });
  send({ type: 'pick', index: 0 });
  const [id = ''] = Object.keys(state.answers);
  expect(week().answers[id]).toEqual(state.answers[id]);
  expect(week().at).toBe(0);
  expect(loadMarks(code)).toEqual({});
  send({ type: 'pick', index: 0 });
  expect(week().answers).toEqual({});
  send({ type: 'pick', index: 0 });
  send({ type: 'check' });
  expect(readStorage('drafts_' + code)).toEqual({});
  expect(week().answers[id]?.correct).toBeTypeOf('boolean');
});

it('syncs weekly quiz answers, completion and restart across tabs while keeping local drafts', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const tab = new EventTarget();
  vi.stubGlobal('window', tab);

  const qs = questions.slice(0, 2);
  let state = start(qs, 'week', 0);
  // Tab 2 starts picking on Q2 (multi-select, unchecked draft) while Tab 1 checks Q1.
  state = advance(advance(state, { type: 'go', at: 1 }, 1), { type: 'pick', index: 0 }, 2);
  const tab1Q1 = advance(start(qs, 'week', 0), { type: 'pick', index: 1 }, 3);
  persist(code, 2, tab1Q1, start(qs, 'week', 0));

  const received: ReturnType<typeof loadMarks>[] = [];
  const stop = watchWeek(code, marks => received.push(marks));
  tab.dispatchEvent(Object.assign(new Event('storage'), { key: 'answers_other' }));
  expect(received).toHaveLength(0);
  tab.dispatchEvent(Object.assign(new Event('storage'), { key: 'answers_' + code }));
  expect(received).toHaveLength(1);

  const merged = syncWeek(state, received[0] ?? {}, 4);
  expect(merged.at).toBe(1);
  expect(merged.answers['1-1']?.correct).toBe(true);
  expect(merged.answers['1-2']?.selectedOptions).toEqual([0]);
  expect(merged.answers['1-2']?.correct).toBeUndefined();
  expect(syncWeek(merged, received[0] ?? {}, 5)).toBe(merged);

  // Tab 1 finishes the week.
  let tab1Done = advance(tab1Q1, { type: 'go', at: 1 }, 6);
  tab1Done = advance(tab1Done, { type: 'pick', index: 0 }, 7);
  tab1Done = advance(tab1Done, { type: 'pick', index: 2 }, 8);
  tab1Done = advance(tab1Done, { type: 'check' }, 9);
  tab1Done = advance(tab1Done, { type: 'finish' }, 10);
  persist(code, 2, tab1Done, tab1Q1);
  const finished = syncWeek(merged, loadMarks(code), 11);
  expect(finished.phase).toEqual({ kind: 'result', expired: false });

  // Tab 1 starts over -> Tab 2 resets to Q1.
  persist(code, 2, advance(tab1Done, { type: 'restart' }, 12), tab1Done);
  const reset = syncWeek(finished, loadMarks(code), 13);
  expect(reset.phase).toEqual({ kind: 'practice' });
  expect(reset.at).toBe(0);
  expect(reset.answers).toEqual({});

  stop();
  tab.dispatchEvent(Object.assign(new Event('storage'), { key: 'answers_' + code }));
  expect(received).toHaveLength(1);
});
