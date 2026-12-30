import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { advance, start, type Attempt } from '@/lib/attempt';
import { markable, questionId, questionVersion, type QuizQuestion } from '@/lib/quiz';
import {
  currentMarks,
  currentMissed,
  loadMarks,
  misses,
  persist,
  resumeWeek,
} from '@/lib/progress';
import { quizProgress } from '@/lib/storage';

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
  return questions.map((q, i) => ({ ...q, number: i + 1, week: 1, version: questionVersion(q) }));
}
const index = (questions: QuizQuestion[]) => [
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
const retry = (now: QuizQuestion[]) =>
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

it('keeps answers saved before versions with their number', () => {
  const answer = { selectedOptions: [0], text: '', correct: true };
  localStorage.setItem('answers_' + code, JSON.stringify({ '1-1': answer }));
  expect(right(currentMarks(code, index(old)))).toEqual(['1-1 right']);
  resumeWeek(code, old);
  expect(loadMarks(code)['1-1']?.version).toBe(old[0]?.version);
});
