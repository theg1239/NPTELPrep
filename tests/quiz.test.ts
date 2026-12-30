import { it, expect } from 'vitest';
import { courses } from './fixtures';
import { grade, selectQuiz, toggleOption } from '@/lib/quiz';

const assignments = courses[0].assignments;
const [single, multiple] = assignments[0].questions;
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
it('grades typed alternatives and omits unanswerable text from quizzes', () => {
  const quiz = selectQuiz(assignments, 'weekly', { weeks: '2' });
  expect(quiz.questions).toHaveLength(1);
  expect(grade(quiz.questions[0], { selectedOptions: [], text: ' Eight ' })).toBe(true);
  expect(grade(quiz.questions[0], { selectedOptions: [], text: '7' })).toBe(false);
  expect(selectQuiz(assignments, 'timed', { count: '1', minutes: '4' })).toMatchObject({
    minutes: 4,
    questions: [expect.anything()],
  });
});

it('sends at most twenty progress questions and can target previous misses', () => {
  const many = [
    {
      week: 1,
      title: 'week',
      questions: Array.from({ length: 40 }, (_, i) => ({ ...single, number: i + 1 })),
    },
  ];
  expect(selectQuiz(many, 'progress', {}).questions).toHaveLength(20);
  const { questions } = selectQuiz(many, 'progress', { review: '1-33' });
  expect(questions.map(q => q.number)).toEqual([33]);
});
