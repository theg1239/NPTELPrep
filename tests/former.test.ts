import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { advance, start, type Attempt } from '@/lib/attempt';
import type { CourseDocument, Former, Question } from '@/lib/course-data';
import { recordFormer } from '@/lib/former';
import {
  currentMarks,
  currentMissed,
  loadMarks,
  misses,
  packWeeks,
  persist,
  renewSaved,
  resumeWeek,
  syncWeek,
  unpackWeeks,
} from '@/lib/progress';
import { markable, questionId, selectQuiz, weekQuestions, type QuizQuestion } from '@/lib/quiz';
import {
  restoreAttempt,
  saveAttempt,
  saveDrafts,
  unfinished,
  withDrafts,
} from '@/lib/saved-attempt';
import { flashcardAt, reviewIds, saveFlashcard, saveStorage } from '@/lib/storage';
import { wording } from '@/lib/question-version';
import { parseFormer } from '@/lib/validate';
import { courses } from './fixtures';

const { code } = courses[0];
beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
});
afterEach(() => vi.unstubAllGlobals());

const labels = 'ABCDEF';
/** A question with its first option right, unless said otherwise. */
function ask(text: string, options: string[], answers = ['A']): Question {
  return {
    kind: 'choice',
    number: 0,
    text,
    multiple: answers.length > 1,
    options: options.map((text, i) => ({ label: labels.charAt(i), text })),
    answers,
  };
}
function course(weeks: Record<number, Question[]>): CourseDocument {
  return {
    ...courses[0],
    weeks: Object.keys(weeks).map(Number),
    assignments: Object.entries(weeks).map(([week, questions]) => ({
      week: Number(week),
      title: '',
      questions: questions.map((q, i) => ({ ...q, number: i + 1 })),
    })),
  };
}
/** The course as the site reads it with the record of a release. */
function withFormer(now: CourseDocument, former: Former): CourseDocument {
  const assignments = now.assignments.map(a => {
    const own = former[a.week];
    return own ? { ...a, former: own } : a;
  });
  return { ...now, assignments };
}
const release = (before: CourseDocument, now: CourseDocument) =>
  withFormer(now, recordFormer([before], now));
const asked = (now: CourseDocument, week: number) =>
  weekQuestions(now.assignments, week).map(q => ({ ...q, week }));
/** As the course page gets it. */
function index(now: CourseDocument) {
  const weeks = now.weeks.map(week => {
    const questions = weekQuestions(now.assignments, week).map(q => markable(q, week));
    return { week, ids: questions.map(questionId), questions };
  });
  return unpackWeeks(JSON.parse(JSON.stringify(packWeeks(weeks))));
}
/** Picks an option for each question in turn, saving as the quiz page does. */
function play<Q extends QuizQuestion>(state: Attempt<Q>, picks: number[]) {
  for (const index of picks) {
    const next = advance(state, { type: 'pick', index }, 1);
    persist(code, 2, next, state);
    state = advance(next, { type: 'go', at: next.at + 1 }, 1);
  }
  return state;
}
const picked = (answers: Record<string, { selectedOptions: number[]; correct?: boolean }>) =>
  Object.entries(answers).map(([id, a]) =>
    [
      id,
      a.selectedOptions.join('+'),
      a.correct === undefined ? 'open' : a.correct ? 'right' : 'wrong',
    ].join(' ')
  );
async function missed(now: CourseDocument) {
  const ids = await reviewIds(code, async () => []);
  return misses(currentMarks(code, index(now)), currentMissed(code, index(now), ids));
}

const planets = ask('Which planet is the largest of them all?', ['Jupiter', 'Saturn', 'Neptune']);
const metals = ask('Which metal is liquid at room temperature?', ['Mercury', 'Copper', 'Silver']);
const rivers = ask('Which river flows through the city of Cairo?', ['Nile', 'Ganges', 'Danube']);
// Read again from the scan: an option more, one spelt right, and the last two the other way round.
const metalsNow = ask(
  'Which metal is liquid at room temperature?',
  ['Mercury', 'Silver', 'Coppper', 'None of these'],
  ['A']
);
const before = course({ 1: [planets, metals, rivers] });

it('keeps every answer when a question gets other options', async () => {
  const now = release(before, course({ 1: [rivers, metalsNow, planets] }));
  play(resumeWeek(code, asked(before, 1)), [0, 1, 0]);
  expect(picked(currentMarks(code, index(now)))).toEqual([
    '1-1 0 right',
    '1-2 2 wrong',
    '1-3 0 right',
  ]);
  expect(await missed(now)).toEqual(['1-2']);
  const week = resumeWeek(code, asked(now, 1));
  expect(week.phase.kind).toBe('result');
  expect(picked(week.answers)).toEqual(['1-1 0 right', '1-2 2 wrong', '1-3 0 right']);
});

it('asks again when the option that was picked is gone', () => {
  const now = release(
    before,
    course({ 1: [planets, ask(metals.text, ['Mercury', 'Silver', 'Gallium oxide']), rivers] })
  );
  play(resumeWeek(code, asked(before, 1)), [0, 1, 0]);
  renewSaved(code, index(now));
  expect(picked(currentMarks(code, index(now)))).toEqual(['1-1 0 right', '1-3 0 right']);
  expect(resumeWeek(code, asked(now, 1)).at).toBe(1);
  expect(Object.keys(loadMarks(code))).toHaveLength(3);
});

it('goes on with a half-done exam, its answers and its clock after weeks and options change', () => {
  const old = course({ 2: [planets, metals], 3: [rivers] }),
    now = release(old, course({ 1: [planets, metalsNow], 2: [rivers] })),
    key = code + ':0000abcd',
    params = { style: 'exam', count: '10', attempt: '0000abcd', weeks: '2,3' };
  const exam = start(selectQuiz(old.assignments, params).questions, 'exam', Date.now() - 9000);
  const half = [0, 1].reduce(
    (state, at) =>
      advance(
        advance(state, { type: 'pick', index: 1 }, Date.now()),
        { type: 'go', at: at + 1 },
        Date.now()
      ),
    exam
  );
  saveAttempt(key, half, 'Course');
  const left = unfinished(code)[0];
  const query = Object.fromEntries(new URL(left?.href ?? '', 'https://x').searchParams);
  const page = selectQuiz(now.assignments, query);
  expect(page.questions.map(q => q.text)).toEqual(half.questions.map(q => q.text));
  const back = restoreAttempt(key, start(page.questions, page.mode, Date.now()));
  expect(back?.at).toBe(2);
  expect(back?.phase).toEqual(half.phase);
  expect(Object.values(back?.answers ?? {}).map(a => a.selectedOptions.length)).toEqual([1, 1]);
  for (const q of half.questions.slice(0, 2)) {
    const after = back?.questions.find(({ text }) => text === q.text);
    const was = half.answers[questionId(q)]?.selectedOptions[0] ?? 9,
      is = after && back?.answers[questionId(after)]?.selectedOptions[0];
    expect(is).toBe(q.text === metals.text ? [0, 2, 1][was] : was);
  }
});

it('keeps a retry of the mistakes in a week that got a question in the middle', () => {
  vi.stubGlobal('history', {
    state: {},
    replaceState(this: { state: object }, state: object) {
      this.state = state;
    },
  });
  const retry = start(asked(before, 1).slice(1), 'mistakes', 0);
  saveAttempt(
    undefined,
    advance(advance(retry, { type: 'pick', index: 1 }, 1), { type: 'go', at: 1 }, 2)
  );
  const added = ask('Which gas do plants take in from the air?', ['Carbon dioxide', 'Argon']);
  const now = release(before, course({ 1: [planets, added, metalsNow, rivers] }));
  const back = restoreAttempt(undefined, resumeWeek(code, asked(now, 1)));
  expect(back?.mode).toBe('mistakes');
  expect(back?.questions.map(questionId)).toEqual(['1-3', '1-4']);
  expect(back?.at).toBe(1);
  expect(picked(back?.answers ?? {})).toEqual(['1-3 2 wrong']);
});

it('takes mistakes, open answers and the flashcard along', async () => {
  const old = course({ 2: [planets, metals, rivers] }),
    now = release(old, course({ 1: [rivers, planets], 2: [metalsNow] }));
  const week = play(resumeWeek(code, asked(old, 2)), [1, 1]);
  // Starting over leaves the mistakes without their answers.
  const done = play(week, [0]);
  const result = advance(done, { type: 'finish' }, 1);
  const again = advance(result, { type: 'restart' }, 2);
  persist(code, 2, again, result);
  const several = start(asked(old, 2), 'exam', 0);
  saveDrafts(code, advance(several, { type: 'pick', index: 2 }, 1), several);
  expect(await missed(old)).toEqual(['2-1', '2-2']);
  expect(await missed(now)).toEqual(['1-2', '2-1']);
  renewSaved(code, index(now));
  expect(await missed(now)).toEqual(['1-2', '2-1']);
  expect(picked(withDrafts(code, start(asked(now, 1), 'week', 0)).answers)).toEqual(['1-2 2 open']);
  saveFlashcard(code, 2, 1, asked(old, 2)[1]?.version);
  const back = release(now, course({ 2: [rivers, planets, metals] }));
  expect(flashcardAt(code, 2, asked(release(old, back), 2))).toBe(2);
});

it('knows the mistakes brought over from the old site by their version', async () => {
  saveStorage('quizProgress', { [code]: { incorrectQuestions: [metals.text] } });
  const load = async () =>
    asked(before, 1).map(q => ({ id: questionId(q), text: q.text, version: q.version }));
  expect(await reviewIds(code, load)).toEqual(['1-2']);
  const now = release(before, course({ 1: [planets, rivers, metalsNow] }));
  expect(await missed(now)).toEqual(['1-3']);
});

it('never hides an answer from a page of the older release', async () => {
  const now = release(before, course({ 1: [planets, metalsNow, rivers] })),
    open = play(resumeWeek(code, asked(before, 1)), [0, 1]);
  renewSaved(code, index(now));
  // The course page of the older release can still come from the cache.
  expect(picked(currentMarks(code, index(before)))).toEqual(['1-1 0 right', '1-2 1 wrong']);
  play(start(asked(now, 1).slice(1, 2), 'mistakes', 3), [0]);
  expect(picked(syncWeek(open, loadMarks(code), 4).answers)).toEqual([
    '1-1 0 right',
    '1-2 1 wrong',
  ]);
  expect(picked(currentMarks(code, index(now)))).toEqual(['1-1 0 right', '1-2 0 right']);
  expect(await missed(now)).toEqual([]);
});

const was = (former: Former) =>
  Object.values(former).flatMap(week =>
    Object.values(week)
      .flat()
      .map(w => w.slice(8))
  );

it('records where each option went, and nothing for what the browser knows itself', () => {
  expect(recordFormer([before], course({ 2: [rivers, planets, metals] }))).toEqual({});
  const now = course({ 1: [planets, metalsNow, rivers] });
  expect(was(recordFormer([before], now))).toEqual(['021']);
  // An option that only reads better is where it was.
  const respelt = course({ 1: [ask(planets.text, ['Jupiter', 'Saturn', 'Neptun'])] });
  expect(was(recordFormer([course({ 1: [planets] })], respelt))).toEqual(['']);
  // The same words with options of its own.
  const other = course({ 1: [ask(planets.text, ['Earth', 'Mars', 'Venus'])] });
  expect(was(recordFormer([course({ 1: [planets] })], other))).toEqual([]);
});

it('follows the options when words of the question have become one of them', () => {
  const joined = ask('Complete the line. I hope you have a', ['Let it be a', 'I wish you a']),
    split = ask('Complete the line.', ['I hope you have a', 'Let it be a', 'I wish you a'], ['C']),
    old = course({ 1: [joined, planets] }),
    now = release(old, course({ 1: [split, planets] }));
  play(resumeWeek(code, asked(old, 1)), [1]);
  for (const mark of ['whole', 'before 2027']) {
    expect(picked(currentMarks(code, index(now))), mark).toEqual(['1-1 2 right']);
    const saved = loadMarks(code)['1-1'];
    const version = wording({ ...joined, number: 1 });
    saveStorage('answers_' + code, { '1-1': { ...saved, selectedOptions: [1], version } });
  }
});

it('never takes another question for the same one', () => {
  const sets = [
    [
      ask('Which is true?', ['Iron rusts', 'Gold rusts']),
      ask('Which is true?', ['Ice floats', 'Ice sinks']),
    ],
    [
      ask('What is 12 + 7 in base ten?', ['19', '21']),
      ask('What is 12 + 7 in base ten?', ['13', '26']),
    ],
    [planets, ask('Which planet is the closest to the sun?', ['Mercury', 'Venus', 'Mars'])],
  ];
  for (const [a, b] of sets)
    if (a && b) expect(recordFormer([course({ 1: [a] })], course({ 1: [b] }))).toEqual({});
  // Two that are equally like it could both be the one.
  const twice = [metalsNow, { ...metalsNow, text: metalsNow.text + ' ' }];
  const only = course({ 1: [metals] });
  expect(was(recordFormer([only], course({ 1: twice, 2: [planets] }))).length).toBeLessThan(2);
});

it('carries the record along from release to release', () => {
  const second = course({ 1: [planets, metalsNow, rivers] }),
    third = course({
      2: [planets, ask(metals.text, ['None of these', 'Mercury', 'Silver', 'Copper'], ['B'])],
    }),
    first = recordFormer([before], second),
    both = recordFormer([second], third, first);
  expect(was(both).sort()).toEqual(['1230', '132']);
  expect(was(recordFormer([before, second], third)).sort()).toEqual(['1230', '132']);
  expect(recordFormer([second], third, both)).toEqual(both);
  play(resumeWeek(code, asked(before, 1)), [0, 1, 0]);
  const now = withFormer(third, both);
  renewSaved(code, index(now));
  expect(picked(currentMarks(code, index(now)))).toEqual(['2-1 0 right', '2-2 3 wrong']);
});

it('reads only what a record can hold', () => {
  const former = { '1': { aaaa1111: ['bbbb2222', 'cccc333310-'] } };
  expect(parseFormer(former)).toEqual(former);
  expect(parseFormer([])).toBeNull();
  expect(parseFormer({ '1': { aaaa1111: ['short'], bbbb2222: 'x' }, x: {} })).toEqual({ '1': {} });
});
