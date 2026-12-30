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
  expect(html).toContain('aria-label="x^2"');
  expect(
    renderToStaticMarkup(<div>{courseText('$\\href{javascript:foo}{evil}$')}</div>)
  ).not.toContain('href="');
});
it('draws subscripts and superscripts, and leaves other tags as written', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('x<sub>1</sub> is $y$')).toContain('x<sub>1</sub> is <span');
  expect(html('e<sup>-x<sup>2</sup></sup> + <i>L</i><sub>a</sub>')).toBe(
    'e<sup>-x<sup>2</sup></sup> + <i>L</i><sub>a</sub>'
  );
  expect(html('The <sub> tag, a <b>b and <sup onclick=x>1</sup>')).toBe(
    'The &lt;sub&gt; tag, a &lt;b&gt;b and &lt;sup onclick=x&gt;1&lt;/sup&gt;'
  );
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
      { label: 'B', text: '$x < y$' },
    ],
  });
  const html = renderToStaticMarkup(
    <div>
      {q.content}
      {q.choices[1]}
      {q.solution}
    </div>
  );
  expect(html).toContain('<table>');
  expect(html).toContain('aria-label="x &lt; y"');
  expect(html).toContain('<math');
  expect(html).toContain('&lt;script&gt;');
  expect(html).toContain('src="/figures/');
  expect(html).toContain('width="10" height="8" alt="Diagram"');
});

it('keeps multiline formulas and absolute values inside table cells', () => {
  const html = renderToStaticMarkup(
    <div>{courseText('Solve $a +\nb$ now\n| $|a|$ | y |\n|---|---|\n| $|x|$ | a\\|b |')}</div>
  );
  expect(html.match(/<math\b/g)).toHaveLength(3);
  expect(html.match(/<td\b/g)).toHaveLength(2);
  expect(html).toContain('a|b');
  expect(html).toContain('now<br/>');
});

it('removes a repeated option list from scans without deleting part of a question', () => {
  const common = {
    kind: 'choice' as const,
    number: 1,
    multiple: false,
    answers: ['A'],
    options: [
      { label: 'A', text: 'Yes' },
      { label: 'B', text: 'No' },
    ],
  };
  expect(presentQuestion({ ...common, text: 'Continue?\nYes\nNo' }).text).toBe('Continue?');
  expect(presentQuestion({ ...common, text: 'Continue?\nNo' }).text).toBe('Continue?\nNo');
});

it('spaces a leading minus as a sign and boxes only a formula that may not fit', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('$[-b, a - b]$').match(/form="prefix"/g)).toHaveLength(1);
  expect(html('$x \\in -b$')).toContain('form="prefix"');
  expect(html('$a - b$')).not.toContain('form="prefix"');
  expect(html('$x_1 = 0$')).toContain('class="math"');
  expect(html('$x_1 + x_2 + x_3 \\le b_1 + b_2$')).toContain('math long');
  expect(
    html('$\\begin{bmatrix} -6 & 1 & 0 & 0 & 0 & -20 & 0 & -10 & 0 & 0 \\end{bmatrix}$')
  ).toContain('math wide');
  expect(html('$' + 'a + '.repeat(40) + 'b$')).toContain('math wide');
});
