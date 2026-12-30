import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Solution } from '@/components/question';
import { presentQuestion } from '@/lib/question-view';

vi.mock('@/lib/actions/reports', () => ({}));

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
  const html = renderToStaticMarkup(
    <Solution q={q} mistake={{ selectedOptions: [0, 1], text: '' }} />
  ).replace(/<[^>]*>/g, '');
  expect(html).toContain('Right answer: Two');
  expect(html.match(/Two/g)).toHaveLength(1);
  expect(html).toContain('Your answer, wrong: Four');
  expect(html).toContain('Right answer: Five (missed)');
  expect(html).not.toContain('Six');
});
