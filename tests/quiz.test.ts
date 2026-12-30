import { it, expect } from 'vitest';
import { courses } from './fixtures';
import { grade, answerText, gradable, practiceWeek, selectQuiz, toggleOption } from '@/lib/quiz';

const assignments = courses[0].assignments;
const [single, multiple] = assignments[0]?.questions ?? [];
if (single?.kind !== 'choice' || multiple?.kind !== 'choice')
  throw new Error('Missing choice fixture');
it('replaces a radio choice, toggles checkboxes and grades exact sets only', () => {
  expect(toggleOption(single, [2], 1)).toEqual([1]);
  expect(grade(single, { selectedOptions: [1], text: '' })).toBe(true);
  const selected = toggleOption(multiple, [2], 0);
  expect(grade(multiple, { selectedOptions: selected, text: '' })).toBe(true);
  expect(grade(multiple, { selectedOptions: toggleOption(multiple, selected, 0), text: '' })).toBe(
    false
  );
  expect(grade(multiple, { selectedOptions: [0, 1, 2], text: '' })).toBe(false);
});
it('grades typed alternatives and omits single-option questions', () => {
  const quiz = selectQuiz(assignments, { weeks: '2' });
  expect(quiz.questions).toHaveLength(1);
  if (!quiz.questions[0]) throw new Error('Missing typed question');
  expect(grade(quiz.questions[0], { selectedOptions: [], text: ' Eight ' })).toBe(true);
  expect(grade(quiz.questions[0], { selectedOptions: [], text: '7' })).toBe(false);
});

it('plays the same questions in Practice and weekly quizzes and rejects empty weeks', () => {
  const course = courses[0];
  expect(practiceWeek(course, '2')?.questions.map(q => q.number)).toEqual(
    selectQuiz(assignments, { weeks: '2' }).questions.map(q => q.number)
  );
  const empty = { ...course, weeks: [3] };
  expect(practiceWeek(empty, undefined)).toBeNull();
  expect(practiceWeek(empty, '3')).toBeNull();
  expect(practiceWeek(empty, '1')).toBeNull();
});

it('defaults to the first playable week and skips empty weeks between lessons', () => {
  const unusable = multiple.options.slice(0, 1);
  const course = {
    ...courses[0],
    weeks: [0, 1, 2, 3],
    assignments: [
      { week: 0, title: '', questions: [{ ...multiple, options: unusable }] },
      ...assignments,
      { week: 3, title: '', questions: [] },
    ],
  };
  expect(practiceWeek(course, undefined)?.week).toBe(1);
  expect(practiceWeek(course, '0')).toBeNull();
  expect(practiceWeek(course, '3')).toBeNull();
});

it('selects only requested mistakes and limits custom quizzes', () => {
  const many = [
    {
      week: 1,
      title: 'week',
      questions: Array.from({ length: 40 }, (_, i) => ({ ...single, number: i + 1 })),
    },
  ];
  expect(selectQuiz(many, { count: '20' }).questions).toHaveLength(20);
  expect(selectQuiz(many, { review: 'bad' }).questions).toHaveLength(0);
  expect(selectQuiz(many, { count: 'all' }).questions).toHaveLength(40);
  const { questions } = selectQuiz(many, { review: '1-33' });
  expect(questions.map(q => q.number)).toEqual([33]);
});

it('uses the input mode even if a checkbox question has one correct label', () => {
  const q = { ...single, multiple: true };
  expect(toggleOption(q, [1], 2)).toEqual([1, 2]);
  const broken = { ...q, options: q.options.slice(1, 2) };
  expect(gradable(broken)).toBe(false);
  expect(grade(broken, { selectedOptions: [0], text: '' })).toBe(false);
  expect(
    gradable({
      ...single,
      text: '',
      figures: [
        { key: 'figures/' + 'a'.repeat(64) + '.webp', width: 10, height: 10, alt: 'Chart' },
      ],
    })
  ).toBe(true);
});
it('accepts decimal equivalents, closed ranges and case-insensitive words', () => {
  const q = {
    kind: 'text' as const,
    text: 'Test',
    number: 1,
    answers: [
      { type: 'number' as const, value: 250 },
      { type: 'range' as const, min: -1, max: 0 },
      { type: 'text' as const, value: ' Yes ' },
    ],
  };
  for (const text of ['250', '250.0', ' 250 ', '-1', '-.25', '0', ' yes '])
    expect(grade(q, { text, selectedOptions: [] })).toBe(true);
  for (const text of ['1', '0xfa', '', ' ', '250xyz', 'Infinity', '-1.01'])
    expect(grade(q, { text, selectedOptions: [] })).toBe(false);
  expect(answerText(q)).toContain('-1 to 0 (inclusive)');
});
it('rejects duplicate, partial and non-decimal query values', () => {
  expect(selectQuiz(assignments, { weeks: ['1', '2'] }).questions).toEqual([]);
  expect(selectQuiz(assignments, { weeks: '1,bad' }).questions).toEqual([]);
  expect(selectQuiz(assignments, { count: '1.3' }).questions).toEqual([]);
});

it('grades grouped decimals, Unicode signs and text with variable whitespace', () => {
  const check = (value: number | string, text: string) =>
    grade(
      {
        kind: 'text',
        number: 1,
        text: 'Test',
        answers: [typeof value === 'string' ? { type: 'text', value } : { type: 'number', value }],
      },
      { text, selectedOptions: [] }
    );
  for (const text of ['1,00,000', '100,000', '100\u00a0000', '100000.0'])
    expect(check(100000, text)).toBe(true);
  expect(check(-1000, ' − 1,000 ')).toBe(true);
  expect(check(' New   Delhi ', 'new\u00a0 Delhi')).toBe(true);
  expect(check(0.333, '0.3333')).toBe(true);
  expect(check(0.333, '0.3325')).toBe(true);
  expect(check(0.333, '0.3335')).toBe(false);
  expect(check(0.333, '0.33')).toBe(false);
  expect(check(-0.333, '−0.3333')).toBe(true);
  expect(check(1.2e-7, '1.201e-7')).toBe(true);
  expect(check(1000, '1,000.01')).toBe(false);
  expect(check(1000, '1,0,00')).toBe(false);
  expect(check(1000, '1 0 00')).toBe(false);
});
