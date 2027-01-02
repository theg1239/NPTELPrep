import { expect, it } from 'vitest';
import type { Question, TypedAnswer } from '@/lib/course-data';
import { sameVersion, versioned, wording } from '@/lib/question-version';

const choice = (text: string, options: string[], answers = ['A']): Question => ({
  kind: 'choice',
  number: 1,
  text,
  multiple: false,
  options: options.map((text, i) => ({ label: 'ABCD'.charAt(i), text })),
  answers,
});
const typed = (text: string, ...answers: TypedAnswer[]): Question => ({
  kind: 'text',
  number: 1,
  text,
  answers,
});
/** Which question of the corrected week each answer of the old one belongs to. */
function carried(before: Question[], after: Question[]) {
  const now = versioned(after);
  return versioned(before).map(old => now.findIndex(q => sameVersion(old.version, q.version)));
}

const pump = ['A pump lifts water', 'A turbine lowers it', 'Neither of them'];

it('keeps an answer when only the wording of its question is corrected', () => {
  const old = choice('Wich machine lifts water', pump);
  expect(carried([old], [choice('Which machine lifts water?', pump)])).toEqual([0]);
  const context = 'From question 3: A plant has two machines.\n\nThis question: ';
  expect(carried([old], [choice(context + 'Which machine lifts water?', pump, ['B'])])).toEqual([
    0,
  ]);
  const range = (text: string) => choice('Find $K_1$', [text, '2.7-2.8', '3.2-3.3']);
  expect(carried([range('2.1-2.2')], [range('$2.1$ – 2.2.')])).toEqual([0]);
});

it('drops an answer when an option or the order of the options changes', () => {
  const old = choice('Find the slope', ['$x^2+1$', '$x^2-1$', '$1.5x$']);
  for (const options of [
    ['$x^2-1$', '$x^2+1$', '$1.5x$'],
    ['$x^2+1$', '$x^2-1$', '$15x$'],
    ['$x^2+1$', '$x^2-1$'],
  ])
    expect(carried([old], [choice('Find the slope.', options)])).toEqual([-1]);
});

it('never takes one of two statements with the same options for the other', () => {
  const truth = (text: string) => choice(text, ['True', 'False']);
  const [sun, moon] = [truth('The sun is a star'), truth('The moon is a star')];
  expect(carried([sun, moon], [moon])).toEqual([-1, 0]);
  expect(carried([sun], [moon])).toEqual([-1]);
  const context = 'From question 1: Look at the sky.\n\nThis question: ';
  expect(carried([sun, moon], [truth(context + 'The moon is a star.'), sun])).toEqual([1, 0]);
  const both = ['Both statements are right', 'Only the first one is right', 'Neither is right'];
  const pair = [choice('Heat', both), choice('Work', both)];
  expect(carried(pair, [choice('Work.', both), choice('Heat.', both)])).toEqual([1, 0]);
  // Nothing is left to tell these two apart once their words change.
  const picture = (text: string) => choice(text, both);
  expect(
    carried([picture('Fig. 1?'), picture('Fig 1')], [picture('Fig-1'), picture('Fig 1!')])
  ).toEqual([-1, -1]);
});

it('knows a typed question by its answer and its last words', () => {
  const old = typed('Find the time in s', { type: 'range', min: 3, max: 4 });
  const context = 'From question 1: A ball falls.\n\nThis question: ';
  expect(
    carried([old], [typed(context + 'Find the time in s.', { type: 'range', min: 3, max: 4 })])
  ).toEqual([0]);
  expect(carried([old], [typed('Find the mass', { type: 'range', min: 3, max: 4 })])).toEqual([-1]);
  expect(carried([old], [typed('Find the time in ms', { type: 'number', value: 3500 })])).toEqual([
    -1,
  ]);
  // The same words with a corrected answer are marked again.
  expect(carried([old], [typed('Find the time in s', { type: 'number', value: 5 })])).toEqual([0]);
});

it('still knows the answers saved before versions had two halves', () => {
  const old = choice('Find $x^2$', ['+1', '-1', '0']);
  const saved = wording(old);
  const now = (q: Question) => sameVersion(saved, versioned([q])[0]?.version);
  expect(now(old)).toBe(true);
  expect(now(choice('Find  $x^{2}$\n', ['+1', '-1', '0'], ['B']))).toBe(true);
  expect(now(choice('Find $x^3$', ['+1', '-1', '0']))).toBe(false);
  expect(now(choice('Find $x^2$', ['-1', '+1', '0']))).toBe(false);
  // Fixed, as browsers hold answers under it.
  expect(saved).toBe('sl0mc');
});

it('tells options apart by their pictures when they have no words', () => {
  const picture = (...names: string[]): Question => ({
    ...choice('Pick the graph of the function', []),
    kind: 'choice',
    multiple: false,
    answers: ['A'],
    options: names.map((name, i) => ({
      label: 'AB'.charAt(i),
      text: '',
      figure: { key: 'figures/' + name + '.webp', width: 1, height: 1, alt: 'Graph' },
    })),
  });
  expect(carried([picture('a', 'b')], [picture('a', 'b')])).toEqual([0]);
  expect(carried([picture('a', 'b')], [picture('b', 'a')])).toEqual([-1]);
});

it('tells questions with the same words apart by their pictures', () => {
  const drawn = (question: Question, name: string): Question => ({
    ...question,
    figures: [{ key: 'figures/' + name + '.webp', width: 1, height: 1, alt: 'Circuit' }],
  });
  const reading = (min: number) => typed('Find the current in A', { type: 'range', min, max: 9 });
  const week = [
    drawn(choice('Find the gain', pump), 'a'),
    drawn(choice('Find the gain', pump, ['B']), 'b'),
    drawn(reading(3), 'c'),
    drawn(reading(3), 'd'),
    drawn(reading(4), 'e'),
  ];
  const versions = versioned(week).map(q => q.version);
  for (const [i, version] of versions.entries())
    expect(versions.map(other => sameVersion(version, other))).toEqual(week.map((_, j) => i === j));
  expect(carried(week, [...week].reverse())).toEqual([4, 3, 2, 1, 0]);
});
