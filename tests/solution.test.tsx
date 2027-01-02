import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Note, Solution } from '@/components/question';
import { optionGrid } from '@/components/quiz';
import { presentQuestion } from '@/lib/question-view';

vi.mock('@/lib/actions/reports', () => ({}));

it('stacks wide picture options so diagrams stay readable', () => {
  expect(optionGrid([{}, {}])).toBe('opts');
  expect(optionGrid([{ figure: { width: 120 } }, { figure: { width: 160 } }])).toBe('opts pics');
  expect(optionGrid([{ figure: { width: 180 } }, { figure: { width: 220 } }])).toBe(
    'opts pics mid'
  );
  expect(optionGrid([{ figure: { width: 120 } }, { figure: { width: 280 } }])).toBe(
    'opts pics stack'
  );
  expect(optionGrid([{ figure: { width: 120 } }, { figure: { width: 350 } }])).toBe(
    'opts pics full'
  );
});

it('shows each right, missed and wrong choice once when reviewing a partial answer', () => {
  const q = presentQuestion({
    kind: 'choice',
    multiple: true,
    number: 1,
    text: 'Pick the primes',
    options: [
      { label: 'A', text: 'Two' },
      { label: 'B', text: 'Four' },
      { label: 'C', text: 'Five' },
      { label: 'D', text: 'Six' },
    ],
    answers: ['A', 'C'],
  });
  const markup = renderToStaticMarkup(
    <Solution q={q} mistake={{ selectedOptions: [0, 1], text: '' }} />
  );
  const words = Array.from(markup.matchAll(/>([^<]+)/g), match => match[1]).join('');
  expect(words).toContain('Right answer: A. Two');
  expect(words.match(/Two/g)).toHaveLength(1);
  expect(words).toContain('Your answer, wrong: B. Four');
  expect(words).toContain('Right answer: C. Five (missed)');
  expect(words).not.toContain('Six');
});

it('says which questions were not answered when reviewing all of them', () => {
  const q = presentQuestion({
    kind: 'text',
    number: 1,
    text: 'How many bits are in a byte?',
    answers: [{ type: 'number', value: 8 }],
  });
  const skipped = renderToStaticMarkup(<Solution q={q} skipped />);
  expect(skipped).toContain('Not answered');
  expect(skipped).toContain('Right answer: </span>8');
  expect(renderToStaticMarkup(<Solution q={q} />)).not.toContain('Not answered');
});

it('says why the answer differs from the official key, after the answer', () => {
  const q = presentQuestion({
    kind: 'choice',
    multiple: false,
    number: 1,
    text: 'MongoDB uses which kind of database?',
    options: [
      { label: 'A', text: 'NoSQL' },
      { label: 'B', text: 'Relational' },
    ],
    answers: ['A'],
    note: 'NPTEL’s key says B, but MongoDB stores documents, not tables.',
  });
  const markup = renderToStaticMarkup(<Solution q={q} />);
  expect(markup).toContain('<span class="sr">Note: </span>');
  expect(markup.indexOf('stores documents')).toBeGreaterThan(markup.indexOf('NoSQL'));
  const hidden = renderToStaticMarkup(<Note q={q} hidden />);
  expect(hidden).toContain('note later');
  expect(hidden).toContain('aria-hidden="true"');
  expect(
    renderToStaticMarkup(
      <Solution
        q={presentQuestion({
          kind: 'text',
          number: 2,
          text: '1 + 1',
          answers: [{ type: 'number', value: 2 }],
        })}
      />
    )
  ).not.toContain('class="note"');
});

it('tells the student when a single-choice question accepts more than one option', () => {
  const base = {
    kind: 'choice' as const,
    multiple: false,
    number: 1,
    text: 'Which equals 1/3?',
    options: [
      { label: 'A', text: '1/3' },
      { label: 'B', text: '2/6' },
      { label: 'C', text: '1/2' },
    ],
    answers: ['A', 'B'],
  };
  const either = presentQuestion(base);
  const markup = renderToStaticMarkup(<Solution q={either} />);
  expect(markup).toContain('More than one option is right; any one counts.');
  expect(renderToStaticMarkup(<Note q={either} hidden />)).toContain('note later');

  const withNote = presentQuestion({
    ...base,
    note: '2/6 and 1/3 are the same.',
  });
  expect(renderToStaticMarkup(<Solution q={withNote} />)).toContain(
    'More than one option is right; any one counts. 2/6 and 1/3 are the same.'
  );

  const multi = presentQuestion({ ...base, multiple: true });
  expect(renderToStaticMarkup(<Solution q={multi} />)).not.toContain('any one counts');
});

function review(options: string[], answers: string[], picked?: number, multiple = false) {
  const q = presentQuestion({
    kind: 'choice',
    multiple,
    number: 1,
    text: 'Which are fruit?',
    options: options.map((text, i) => ({ label: 'ABCDE'.charAt(i), text })),
    answers,
  });
  const mistake = picked === undefined ? undefined : { selectedOptions: [picked], text: '' };
  return Array.from(
    renderToStaticMarkup(<Solution q={q} mistake={mistake} />).matchAll(/>([^<]+)/g),
    match => match[1]
  ).join('');
}

it('says what the options are that the right one refers to', () => {
  const both = ['Apple', 'Pear', 'Stone', 'Both a and b'];
  expect(review(both, ['D'])).toBe('Right answer: D. Both a and bA. AppleB. Pear');
  expect(review(both, ['A'], 3)).toBe(
    'Right answer: A. AppleYour answer, wrong: D. Both a and bA. AppleB. Pear'
  );
  for (const text of [
    'Both (A) & (B)',
    'a. and b.',
    'Both ‘a’ and ‘b’ are correct',
    'Only A and B',
  ])
    expect(review(['Apple', 'Pear', 'Stone', text], ['D'])).toContain('A. AppleB. Pear');
  expect(review(['Apple', 'Pear', 'Plum', 'All of the above.'], ['D'])).toContain(
    'A. AppleB. PearC. Plum'
  );
  expect(review(['Apple', 'Pear', 'Both A and B', 'All of these'], ['D'])).toBe(
    'Right answer: D. All of theseA. AppleB. Pear'
  );
  expect(review(['a', 'an', 'the', 'All of these'], ['D'])).toBe(
    'Right answer: D. All of theseA. aB. anC. the'
  );
});

it('keeps the review short when an option needs no explaining', () => {
  expect(review(['Apple', 'Stone', 'Sand', 'None of the above'], ['D'])).toBe(
    'Right answer: D. None of the above'
  );
  expect(review(['Vitamin A and B', 'Stone'], ['A'])).toBe('Right answer: A. Vitamin A and B');
  // Every option it names already has a line.
  expect(review(['Apple', 'Pear', 'All of the above'], ['A', 'B', 'C'], 0, true)).toBe(
    'Right answer: A. AppleRight answer: B. Pear (missed)Right answer: C. All of the above (missed)'
  );
  // The letters are those of statements in the question.
  expect(review(['Only A', 'Only B', 'Both A and B', 'Neither A nor B'], ['C'])).toBe(
    'Right answer: C. Both A and B'
  );
  expect(
    review(['Statement A is true and Statement B is false', 'Pear', 'Both A and B are true'], ['C'])
  ).toBe('Right answer: C. Both A and B are true');
  expect(review(['A, B, C', 'B, A, C', 'C, B, A'], ['A'])).toBe('Right answer: A. A, B, C');
});
