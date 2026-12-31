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
