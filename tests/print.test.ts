import { expect, it } from 'vitest';
import type { Question } from '@/lib/course-data';
import { overPage, paperFit, printedAddress } from '@/lib/print';

it('writes the address of a printed page without what an app added to it', () => {
  const site = 'https://nptelprep.in';
  expect(printedAddress(site + '/')).toBe('nptelprep.in');
  expect(printedAddress(site + '/courses/106106126/week/2/answers?fbclid=IwAR0&igsh=Mz#q4')).toBe(
    'nptelprep.in/courses/106106126/week/2/answers'
  );
  expect(printedAddress(site + '/courses/106106126/flashcards?week=2&utm_source=whatsapp')).toBe(
    'nptelprep.in/courses/106106126/flashcards?week=2'
  );
  expect(printedAddress(site + '/courses/106106126/quiz?weeks=1%2C2&count=10')).toBe(
    'nptelprep.in/courses/106106126/quiz?weeks=1,2&count=10'
  );
});

it('makes only a formula wider than the paper smaller', () => {
  expect(paperFit(500, 16)).toBe(1);
  expect(paperFit(1240, 16)).toBe(0.5);
  // The same formula on a screen with text at 200%.
  expect(paperFit(2480, 32)).toBe(0.5);
});

it('lets only a question longer than a page go on to the next one', () => {
  const figures = ['a', 'b', 'c'].map(key => ({ key, width: 700, height: 500, alt: 'Diagram' }));
  const question: Question = { kind: 'text', number: 1, text: 'Find x.', answers: [] };
  const none = new Set<string>();
  expect(overPage(question, none)).toBe(false);
  expect(overPage({ ...question, figures: figures.slice(1) }, none)).toBe(true);
  expect(overPage({ ...question, text: 'Early feminist research. '.repeat(100) }, none)).toBe(
    false
  );
  expect(overPage({ ...question, text: 'Early feminist research. '.repeat(180) }, none)).toBe(true);
  expect(overPage({ ...question, text: '| Li | -3.04 |\n'.repeat(40) }, none)).toBe(true);
  // The source of a formula is longer than what it shows.
  expect(overPage({ ...question, text: '$\\mathrm{x}_{1}$ '.repeat(300) }, none)).toBe(false);
});

it('counts a picture that was printed before as a small one', () => {
  const figures = ['a', 'b', 'c'].map(key => ({ key, width: 700, height: 500, alt: 'Diagram' }));
  const question: Question = { kind: 'text', number: 2, text: 'Find y.', answers: [], figures };
  expect(overPage(question, new Set())).toBe(true);
  expect(overPage(question, new Set(['a', 'b', 'c']))).toBe(false);
});
