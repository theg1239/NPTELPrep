import { expect, it } from 'vitest';
import { renderToString } from 'katex';
import { sayMath } from '@/lib/say-math';
import { spoken } from '@/lib/question-view';

const say = (source: string) => sayMath(renderToString(source, { output: 'mathml' }));

it('puts a formula into words that keep apart what looks alike as plain letters', () => {
  expect(say('x^2')).toBe('x squared');
  expect(say('x_2')).toBe('x sub 2');
  expect(say('2x')).toBe('2 x');
  expect(say('e^{-x}')).toBe('e superscript minus x end superscript');
  expect(say('\\frac{1}{2}')).toBe('1 over 2');
  expect(say('\\frac{a+b}{c}')).toBe('fraction a plus b over c end fraction');
  expect(say('\\sqrt{x+1}')).toBe('square root of x plus 1 end root');
  expect(say('a \\le b')).toBe('a is at most b');
  expect(say("f'(x)")).toBe('f prime open bracket x close bracket');
  expect(say('30^\\circ')).toBe('30 degrees');
  expect(say('\\hat{y}')).toBe('y hat');
  expect(say('\\underline{\\text{fancy}}')).toBe('underlined fancy');
  expect(say('\\sum_{i=1}^{n} i')).toBe('sum from i equals 1 to n, i');
});
it('reads the rows of a matrix', () => {
  expect(say('\\begin{bmatrix}1&0\\\\-2&x\\end{bmatrix}')).toBe(
    'open square bracket 2 rows: 1, 0; minus 2, x; end rows close square bracket'
  );
});
it('reads a question with its formulas and powers aloud', () => {
  const line = spoken({
    kind: 'choice',
    number: 1,
    text: 'Find $\\frac{1}{x}$ for \\$5',
    multiple: false,
    answers: ['A'],
    options: [
      { label: 'A', text: '2 x 10<sup>3</sup>' },
      { label: 'B', text: '0' },
    ],
  });
  expect(line.text).toBe('Find 1 over x for $5. Answer: 2 x 10 superscript 3');
  const joined = spoken({
    kind: 'text',
    number: 1,
    text: 'Mass of K$_2$O ($\\rho$) in g m$^{-3}$',
    answers: [{ type: 'number', value: 5 }],
  });
  expect(joined.text).toBe(
    'Mass of K sub 2 O (ρ) in g m superscript minus 3 end superscript. Answer: 5'
  );
});
it('reads a table without its bars, and a line to fill in as a blank', () => {
  const { text } = spoken({
    kind: 'text',
    number: 1,
    text: 'Match:\n| | |\n| --- | --- |\n| A. Infill | i. $x^2$ |\n| | ii. None |\nIt is _____ here',
    answers: [{ type: 'number', value: 5 }],
  });
  expect(text).toBe('Match: A. Infill, i. x squared; ii. None. It is blank here. Answer: 5');
});
it('reads aloud the options that the right one refers to', () => {
  const read = (options: string[]) =>
    spoken({
      kind: 'choice',
      number: 1,
      text: 'Heat travels by',
      multiple: false,
      answers: ['C'],
      options: options.map((text, i) => ({ label: 'ABC'.charAt(i), text })),
    }).text;
  expect(read(['radiation', 'convection', 'both (a) and (b)'])).toBe(
    'Heat travels by. Answer: both (a) and (b): radiation, convection'
  );
  expect(read(['radiation', 'convection', 'conduction'])).toBe(
    'Heat travels by. Answer: conduction'
  );
});
