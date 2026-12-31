import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Solution } from '@/components/question';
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
  expect(words).toContain('Right answer: Two');
  expect(words.match(/Two/g)).toHaveLength(1);
  expect(words).toContain('Your answer, wrong: Four');
  expect(words).toContain('Right answer: Five (missed)');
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
