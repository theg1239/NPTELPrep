import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  closeAttempt,
  restoreAttempt,
  saveAttempt,
  saveDrafts,
  savedQuiz,
  unfinished,
  withDrafts,
} from '@/lib/saved-attempt';
import { advance, start, type Attempt } from '@/lib/attempt';
import { markable, questionId, selectQuiz, weekQuestions, type QuizQuestion } from '@/lib/quiz';
import { versioned, wording } from '@/lib/question-version';
import { presentQuestion } from '@/lib/question-view';
import {
  currentMarks,
  currentMissed,
  loadMarks,
  misses,
  opened,
  persist,
  recent,
  rememberWeek,
  renewSaved,
  resumeAt,
  resumeWeek,
} from '@/lib/progress';
import {
  loadBookmarks,
  quizProgress,
  readStorage,
  reviewIds,
  saveBookmarks,
  saveStorage,
} from '@/lib/storage';
import type { Material } from '@/lib/course-data';

const code = '106106126';
beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
});
afterEach(() => vi.unstubAllGlobals());

/** A question whose right option is A, unless said otherwise. */
function ask(text: string, answers = ['A'], multiple = answers.length > 1) {
  const options = ['A', 'B', 'C'].map(label => ({ label, text: label + ' of ' + text }));
  return { kind: 'choice' as const, number: 0, text, multiple, options, answers };
}
/** A week as the file has it, numbered from 1. */
function week(...questions: ReturnType<typeof ask>[]) {
  return versioned(questions.map((q, i) => ({ ...q, number: i + 1, week: 1 })));
}
const index = (questions: ReturnType<typeof week>) => [
  { week: 1, ids: questions.map(questionId), questions: questions.map(q => markable(q, 1)) },
];
/** Picks an option for each question in turn, saving as the quiz page does. */
function play<Q extends QuizQuestion>(state: Attempt<Q>, picks: number[], end = false) {
  for (const index of picks) {
    const next = advance(state, { type: 'pick', index }, 1);
    persist(code, 1, next, state);
    state = advance(next, { type: 'go', at: next.at + 1 }, 1);
  }
  if (!end) return state;
  const result = advance(state, { type: 'finish' }, 1);
  persist(code, 1, result, state);
  return result;
}
const right = (marks: Record<string, { correct?: boolean }>) =>
  Object.entries(marks).map(([id, m]) => id + (m.correct ? ' right' : ' wrong'));
const retry = (now: ReturnType<typeof week>) =>
  misses(
    currentMarks(code, index(now)),
    currentMissed(code, index(now), quizProgress()[code]?.missed ?? [])
  );

const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(text => ask(text));
if (!a || !b || !c || !d) throw Error('Missing questions');
const old = week(a, b, c, d);

it('keeps every answer with its question when the week is numbered again', () => {
  play(resumeWeek(code, old), [0, 0, 1, 0], true);
  const fewer = week(a, c, d);
  expect(right(currentMarks(code, index(fewer)))).toEqual(['1-1 right', '1-2 wrong', '1-3 right']);
  expect(retry(fewer)).toEqual(['1-2']);
  expect(resumeWeek(code, fewer).phase.kind).toBe('result');
  const more = week(ask('new'), a, b, c, d);
  expect(right(currentMarks(code, index(more)))).toEqual([
    '1-2 right',
    '1-3 right',
    '1-4 wrong',
    '1-5 right',
  ]);
  const again = resumeWeek(code, more);
  expect(again.at).toBe(0);
  // The new question takes the number of an answered one, and neither answer is lost.
  play(again, [0]);
  expect(right(currentMarks(code, index(more)))).toHaveLength(5);
  expect(resumeWeek(code, more).phase.kind).toBe('result');
  expect(right(currentMarks(code, index(old)))).toHaveLength(4);
});

it('clears a renumbered week that is started over and still knows its mistakes', () => {
  play(resumeWeek(code, old), [0, 0, 1, 0], true);
  const fewer = week(a, c, d);
  const result = resumeWeek(code, fewer);
  persist(code, 1, advance(result, { type: 'restart' }, 2), result);
  expect(currentMarks(code, index(fewer))).toEqual({});
  expect(retry(fewer)).toEqual(['1-2']);
  expect(retry(week(ask('new'), a, b, c))).toEqual(['1-4']);
  expect(retry(week(a, b, d))).toEqual([]);
  play(start(fewer.slice(1, 2), 'mistakes', 3), [0], true);
  expect(retry(fewer)).toEqual([]);
});

it('asks again when a right answer was the only one that could be picked', () => {
  play(resumeWeek(code, old), [0, 0, 0, 0], true);
  const several = week(ask('a', ['A', 'B']), b, c, d);
  expect(right(currentMarks(code, index(several)))).toEqual([
    '1-2 right',
    '1-3 right',
    '1-4 right',
  ]);
  const again = resumeWeek(code, several);
  expect(again.at).toBe(0);
  expect(again.phase.kind).toBe('practice');
});

it('marks answers by the corrected key before the week is opened', () => {
  play(resumeWeek(code, old), [0, 1, 0, 0], true);
  const corrected = week(ask('a', ['B']), ask('b', ['B']), c, d);
  expect(right(currentMarks(code, index(corrected)))).toEqual([
    '1-1 wrong',
    '1-2 right',
    '1-3 right',
    '1-4 right',
  ]);
  expect(retry(corrected)).toEqual(['1-1']);
});

it('keeps a finished week when its questions are reworded, and marks it by the new key', () => {
  play(resumeWeek(code, old), [0, 0, 1, 0], true);
  const context = 'From question 1: a.\n\nThis question: ';
  const reworded = week(
    { ...a, text: 'a?' },
    { ...b, text: context + 'b', answers: ['B'] },
    { ...c, text: 'C.' },
    d
  );
  expect(right(currentMarks(code, index(reworded)))).toEqual([
    '1-1 right',
    '1-2 wrong',
    '1-3 wrong',
    '1-4 right',
  ]);
  expect(retry(reworded).sort()).toEqual(['1-2', '1-3']);
  expect(resumeWeek(code, reworded).phase.kind).toBe('result');
  // From now on the answers are known by the corrected wording too.
  expect(loadMarks(code)['1-1']?.version).toBe(reworded[0]?.version);
});

it('counts the answers of the last week by its questions', () => {
  play(resumeWeek(code, old), [0, 0, 0]);
  const fewer = week(a, c, d);
  const now = opened(fewer);
  if (now) rememberWeek(code, 'Course', now);
  const item = recent();
  expect(item && resumeAt(item)).toEqual({ week: 1, at: 2, total: 3 });
});

function follow(questions: QuizQuestion[], left = unfinished(code)[0]) {
  if (!left) throw Error('Missing quiz');
  const query = Object.fromEntries(new URL(left.href, 'https://x.test').searchParams);
  const picked = selectQuiz([{ week: 1, title: '', questions }], query);
  return { key: left.key, page: start(picked.questions, picked.mode, Date.now()) };
}

it('finds the questions of an unfinished quiz under their new numbers', () => {
  const quiz = start(
    [old[3], old[1], old[2]].flatMap(q => q ?? []),
    'practice',
    0
  );
  const state = advance(advance(quiz, { type: 'pick', index: 0 }, 1), { type: 'go', at: 1 }, 1);
  const answered = advance(state, { type: 'pick', index: 1 }, 1);
  saveAttempt(code + ':0000abcd', answered, 'Course');
  const { key, page } = follow(week(b, c, d));
  expect(page.questions.map(q => q.text)).toEqual(['d', 'b', 'c']);
  const restored = restoreAttempt(key, page);
  expect(restored?.at).toBe(1);
  expect(right(restored?.answers ?? {})).toEqual(['1-3 right', '1-1 wrong']);
});

it('keeps an unfinished shuffled quiz when a removed question shifts a later one into its number', () => {
  const quiz = start(
    [old[1], old[0], old[2]].flatMap(q => q ?? []),
    'practice',
    0
  );
  const state = advance(advance(quiz, { type: 'pick', index: 0 }, 1), { type: 'go', at: 1 }, 1);
  const answered = advance(state, { type: 'pick', index: 1 }, 1);
  saveAttempt(code + ':0000abcd', answered, 'Course');
  // Removing b shifts c from 1-3 into 1-2, which was b's old number earlier in the shuffled quiz.
  const { key, page } = follow(week(a, c, d));
  expect(page.questions.map(q => q.text)).toEqual(['a', 'c']);
  const restored = restoreAttempt(key, page);
  expect(restored?.at).toBe(0);
  expect(right(restored?.answers ?? {})).toEqual(['1-1 wrong']);
});

it('resumes an unfinished mistakes retry after its questions are reordered', () => {
  const retry = start(old.slice(0, 2), 'mistakes', 0);
  const answered = advance(advance(retry, { type: 'pick', index: 0 }, 1), { type: 'go', at: 1 }, 2);
  saveAttempt(code + ':0000beef', answered, 'Course');
  const { key, page } = follow(week(b, a, c, d));
  expect(page.questions.map(q => q.text)).toEqual(['a', 'b']);
  const restored = restoreAttempt(key, page);
  expect(restored?.at).toBe(1);
  expect(right(restored?.answers ?? {})).toEqual(['1-2 right']);
});

it('leaves a changed question out of a finished result', () => {
  const quiz = start(old, 'practice', 0);
  saveAttempt('x', play(quiz, [0, 0, 0, 0], true));
  const restored = restoreAttempt('x', start(week(ask('a', ['A', 'B']), b, c, d), 'practice', 5));
  expect(restored?.phase.kind).toBe('result');
  expect(restored?.questions.map(q => q.text)).toEqual(['b', 'c', 'd']);
  expect(right(restored?.answers ?? {})).toEqual(['1-2 right', '1-3 right', '1-4 right']);
});

it('shows a finished exam again after the course has got more questions', () => {
  const key = code + ':0000abcd',
    exam = start(old.slice(0, 3), 'exam', Date.now()),
    more = week(ask('new'), a, b, c, d);
  saveAttempt(key, play(exam, [0, 1, 0], true), 'Course');
  expect(unfinished(code)).toEqual([]);
  // Its first address now picks other questions.
  expect(restoreAttempt(key, start(more, 'exam', Date.now()))).toBeUndefined();
  expect(savedQuiz(key)?.versions).toEqual(old.slice(0, 3).map(q => q.version));
  const { page } = follow(more, savedQuiz(key));
  expect(page.questions.map(q => q.text)).toEqual(['a', 'b', 'c']);
  const restored = restoreAttempt(key, page);
  expect(restored?.phase.kind).toBe('result');
  expect(right(restored?.answers ?? {})).toEqual(['1-2 right', '1-3 wrong', '1-4 right']);
});

it('goes back to a finished week when one of its questions has changed', () => {
  const history = {
    state: {},
    replaceState(state: object) {
      this.state = state;
    },
  };
  vi.stubGlobal('history', history);
  saveAttempt(undefined, play(resumeWeek(code, old), [0, 0, 0, 0], true));
  const changed = week(ask('a, reworded'), b, c, d);
  expect(restoreAttempt(undefined, resumeWeek(code, old))?.phase.kind).toBe('result');
  expect(restoreAttempt(undefined, resumeWeek(code, changed))).toBeUndefined();
});

it('keeps an answer that was picked but not checked when its question gets another number', () => {
  const several = week(a, ask('b', ['A', 'B']), c, d);
  const picked = advance(start(several, 'week', 1), { type: 'go', at: 1 }, 1);
  saveDrafts(code, advance(picked, { type: 'pick', index: 2 }, 1), picked);
  const draft = (questions: ReturnType<typeof week>) =>
    withDrafts(code, resumeWeek(code, questions)).answers;
  expect(draft(several)['1-2']?.selectedOptions).toEqual([2]);
  const [, moved] = several;
  if (!moved) throw Error('Missing question');
  const fewer = week({ ...moved, text: 'b?' }, c, d);
  expect(draft(fewer)).toMatchObject({ '1-1': { selectedOptions: [2] } });
  // Another question has its old number now, and must not take the answer.
  expect(draft(fewer)['1-2']).toBeUndefined();
  const open = withDrafts(code, resumeWeek(code, fewer));
  saveDrafts(code, advance(open, { type: 'check' }, 2), open);
  expect(draft(fewer)).toEqual({});
});

it('counts the answers to a question whose options are stored in another order', () => {
  const mixed = week({
    ...a,
    options: ['C', 'A', 'B'].map(label => ({ label, text: label + ' of a' })),
  });
  const shown = mixed.map(q => ({ ...presentQuestion(q), week: 1 }));
  play(resumeWeek(code, shown), [0], true);
  expect(right(currentMarks(code, index(mixed)))).toEqual(['1-1 right']);
});

it('restores a quiz with the same question twice', () => {
  const quiz = start(week(a, b, a), 'practice', 0);
  const state = advance(quiz, { type: 'pick', index: 1 }, 1);
  saveAttempt('x', state);
  expect(restoreAttempt('x', quiz)).toEqual(state);
});

it('stops leading back to a quiz whose questions are gone', () => {
  const quiz = start(old, 'practice', 0);
  saveAttempt(code + ':0000abcd', advance(quiz, { type: 'pick', index: 0 }, 1), 'Course');
  expect(follow([]).page.questions).toEqual([]);
  closeAttempt(code + ':0000abcd');
  expect(unfinished()).toEqual([]);
});

it('never shows more time than an exam has after the clock is set back', () => {
  const exam = start(old, 'exam', 86_400_000);
  saveAttempt('x', advance(exam, { type: 'pick', index: 0 }, 86_400_001));
  const phase = (now: number) => restoreAttempt('x', start(old, 'exam', now))?.phase;
  expect(phase(5000)).toEqual({ kind: 'exam', ends: 245_000 });
  expect(phase(86_460_000)).toEqual(exam.phase);
});

it('teaches answers saved before 2027 the whole version when the course page opens', () => {
  play(resumeWeek(code, old), [0, 1]);
  const early = Object.fromEntries(
    Object.entries(loadMarks(code)).map(([id, mark], i) => [
      id,
      { ...mark, version: wording(old[i] ?? a) },
    ])
  );
  localStorage.setItem('answers_' + code, JSON.stringify(early));
  const reworded = week({ ...a, text: 'a?' }, { ...b, text: 'b?' }, c, d);
  expect(currentMarks(code, index(reworded))).toEqual({});
  renewSaved(code, index(old));
  expect(right(currentMarks(code, index(reworded)))).toEqual(['1-1 right', '1-2 wrong']);
  // One that fits no question stays as it is.
  localStorage.setItem('answers_' + code, JSON.stringify(early));
  renewSaved(code, index(reworded));
  expect(loadMarks(code)).toEqual(early);
});

it('takes answers along when a week gets another number', () => {
  const at = (number: number, questions: ReturnType<typeof week>) =>
    index(questions).map(({ questions }) => {
      const moved = questions.map(q => ({ ...q, week: number }));
      return { week: number, ids: moved.map(questionId), questions: moved };
    });
  const first = week(a, b),
    second = week(c, d);
  play(start(first, 'week', 0), [0, 1]);
  const saved = loadMarks(code);
  // Week 1 is week 2 now, and other questions were found for week 1.
  const course = [...at(1, second), ...at(2, first)];
  expect(currentMarks(code, course)).toEqual({});
  renewSaved(code, course);
  expect(right(currentMarks(code, course))).toEqual(['2-1 right', '2-2 wrong']);
  // A week that repeats a question does not take the answer from the week it was given in.
  localStorage.setItem('answers_' + code, JSON.stringify(saved));
  renewSaved(code, [...at(1, first), ...at(2, first)]);
  expect(loadMarks(code)).toEqual(saved);
  // An answer that is already in the new week stays.
  const own = { selectedOptions: [2], text: '', correct: false, version: first[0]?.version };
  localStorage.setItem('answers_' + code, JSON.stringify({ ...saved, '2-1': own }));
  renewSaved(code, course);
  expect(loadMarks(code)['2-1']).toEqual(own);
});

/** The assignments of a course by week, each numbered from 1. */
const course = (weeks: Record<number, ReturnType<typeof ask>[]>) =>
  Object.entries(weeks).map(([week, questions]) => ({
    week: Number(week),
    title: '',
    questions: questions.map((q, i) => ({ ...q, number: i + 1 })),
  }));
const indexed = (assignments: ReturnType<typeof course>) =>
  assignments.map(({ week }) => {
    const questions = weekQuestions(assignments, week).map(q => markable(q, week));
    return { week, ids: questions.map(questionId), questions };
  });
const asked = (assignments: ReturnType<typeof course>, week: number) =>
  weekQuestions(assignments, week).map(q => ({ ...q, week }));

it('goes on with a half-done exam, its answers and its clock when its weeks are renumbered', () => {
  const key = code + ':0000abcd',
    earlier = course({ 2: [a, b], 3: [c, d] }),
    later = course({ 1: [a, b], 2: [c, d] }),
    exam = start([...asked(earlier, 3), ...asked(earlier, 2)], 'exam', Date.now() - 9000);
  const picked = advance(exam, { type: 'pick', index: 1 }, Date.now());
  const half = advance(picked, { type: 'go', at: 1 }, Date.now());
  saveAttempt(key, half, 'Course');
  const query = new URL(savedQuiz(key)?.href ?? '', 'https://x').searchParams;
  const { mode, questions } = selectQuiz(later, Object.fromEntries(query));
  expect(questions.map(questionId)).toEqual(['2-1', '2-2', '1-1', '1-2']);
  const back = restoreAttempt(key, start(questions, mode, Date.now()));
  expect(back?.at).toBe(1);
  expect(back?.phase).toEqual(half.phase);
  expect(back?.answers['2-1']?.selectedOptions).toEqual([1]);
});

it('goes on with a retry of mistakes when its week has got a question in the middle', () => {
  vi.stubGlobal('history', {
    state: {},
    replaceState(this: { state: object }, state: object) {
      this.state = state;
    },
  });
  const retried = advance(start(old.slice(1, 3), 'mistakes', 0), { type: 'pick', index: 1 }, 1);
  saveAttempt(undefined, advance(retried, { type: 'go', at: 1 }, 2));
  const back = restoreAttempt(undefined, resumeWeek(code, week(a, ask('new'), b, c, d)));
  expect(back?.mode).toBe('mistakes');
  expect(back?.questions.map(questionId)).toEqual(['1-3', '1-4']);
  expect(back?.at).toBe(1);
  expect(right(back?.answers ?? {})).toEqual(['1-3 wrong']);
});

it('takes mistakes along when a week gets another number, also those of the old site', async () => {
  const earlier = course({ 1: [a, b], 2: [c, d] }),
    later = course({ 1: [c, d], 2: [ask('new'), a, b] }),
    left = (now: ReturnType<typeof course>, ids: string[]) =>
      currentMissed(code, indexed(now), ids);
  saveStorage('quizProgress', { [code]: { incorrectQuestions: ['b'] } });
  const load = async () =>
    [1, 2].flatMap(n =>
      asked(earlier, n).map(q => ({ id: questionId(q), text: q.text, version: q.version }))
    );
  expect(await reviewIds(code, load)).toEqual(['1-2']);
  expect(left(later, ['1-2'])).toEqual(['2-3']);
  renewSaved(code, indexed(later));
  expect(await reviewIds(code, load)).toEqual(['2-3']);
  expect(left(later, ['2-3'])).toEqual(['2-3']);
});

it('gives a mistake saved before versions one before its question can move', async () => {
  saveStorage('quizProgress', { [code]: { missed: ['1-2'] } });
  renewSaved(code, index(old));
  expect(currentMissed(code, index(week(ask('new'), a, b)), ['1-2'])).toEqual(['1-3']);
});

it('keeps answers saved before versions with their number', () => {
  const answer = { selectedOptions: [0], text: '', correct: true };
  localStorage.setItem('answers_' + code, JSON.stringify({ '1-1': answer }));
  expect(right(currentMarks(code, index(old)))).toEqual(['1-1 right']);
  resumeWeek(code, old);
  expect(loadMarks(code)['1-1']?.version).toBe(old[0]?.version);
});

const video = (n: number, title: string, id: string): Material => ({
  id: 'lecture-' + n,
  type: 'video',
  title,
  url: 'https://www.youtube.com/watch?v=' + id,
});
it('keeps a saved lecture when the lectures are numbered again', () => {
  const intro = '8mAITcNt710',
    lists = '8mAITcNt712';
  const first = [video(1, 'Intro', intro), video(2, 'Lists', lists)];
  saveBookmarks(code, ['lecture-2'], first);
  const added = [video(1, 'Welcome', '8mAITcNt700'), video(2, 'Intro', intro)];
  // The lecture is gone for now, and the one that has its number was never saved.
  expect(loadBookmarks(code, added)).toEqual([]);
  expect(loadBookmarks(code, added)).toEqual([]);
  expect(loadBookmarks(code, [...added, video(3, 'Lists', lists)])).toEqual(['lecture-3']);
  expect(readStorage('bookmarks_' + code)).toEqual(['lecture-3']);
});
