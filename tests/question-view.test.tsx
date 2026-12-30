import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { courseText, presentQuestion } from '@/lib/question-view';

it('escapes course HTML, preserves literal dollars, line breaks and bad formulas', () => {
  const html = renderToStaticMarkup(
    <div>{courseText('<img src=x onerror=alert(1)> \\$5\n$\\broken{$ $x^2$')}</div>
  );
  expect(html).toContain('&lt;img');
  expect(html).not.toContain('<img');
  expect(html).toContain('$5<br/>$\\broken{$');
  expect(html).toContain('<math');
  expect(html).toContain('<msup>');
  expect(
    renderToStaticMarkup(<div>{courseText('$\\href{javascript:foo}{evil}$')}</div>)
  ).not.toContain('href="');
});
it('renders tables with MathML, text and figure-only choices', () => {
  const q = presentQuestion({
    kind: 'choice',
    number: 1,
    text: '| x | y |\n|---|---|\n| $x$ | <script> |',
    multiple: false,
    answers: ['A'],
    options: [
      {
        label: 'A',
        text: '',
        figure: {
          key: 'figures/' + 'b'.repeat(64) + '.webp',
          alt: 'Diagram',
          width: 10,
          height: 8,
        },
      },
      { label: 'B', text: 'Other' },
    ],
  });
  const html = renderToStaticMarkup(
    <div>
      {q.content}
      {q.solution}
    </div>
  );
  expect(html).toContain('<table>');
  expect(html).toContain('<math');
  expect(html).toContain('&lt;script&gt;');
  expect(html).toContain('src="/figures/');
  expect(html).toContain('width="10" height="8" alt="Diagram"');
});
