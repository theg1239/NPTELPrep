import { expect, it } from 'vitest';
import { renderToString } from 'katex';
import { lineMath, lineMathHtml, small } from '@/lib/line-math';
import { portable } from '@/lib/portable-math';

const drawn = (source: string) => portable(renderToString(source, { output: 'mathml' }));

it.each([
  ['x^2 + 1', 'x² + 1'],
  ['x_1 - x_{12}', 'x₁ − x₁₂'],
  ['-x = -1', '−x = −1'],
  ['V_{abc}^{p}', 'V_abc^p'],
  ['x^{a+b}', 'x^(a+b)'],
  ['10^{-3}', '10⁻³'],
  ['a^m b^{(k)}', 'a^m b^(k)'],
  ['\\frac{1}{4}', '1/4'],
  ['\\left(\\frac{1}{4}\\right) I_n', '(1/4)I_n'],
  ['\\frac{1}{4} x', '(1/4)x'],
  ['\\frac{a+b}{2c}', '(a + b)/(2c)'],
  ['\\frac{x_1}{y^2}', 'x₁/y²'],
  ['\\sqrt{x}', '√x'],
  ['\\sqrt[3]{x+1}', '³√(x + 1)'],
  ['\\sum_{i=1}^{n} i', '∑ᵢ₌₁ⁿ i'],
  ['\\int_0^{\\pi} \\sin x\\,dx', '∫₀^π sin x dx'],
  ['\\lim_{x \\to 0} f(x)', 'lim_(x→0) f(x)'],
  ["f'(x) \\le 30^\\circ", 'f′(x) ≤ 30°'],
  ['\\hat{y} + \\vec{v} + \\dot{x}', 'y\u0302 + v\u20d7 + x\u0307'],
  ['\\begin{bmatrix}1&0\\\\-2&x\\end{bmatrix}', '[1, 0; −2, x]'],
  ['5\\text{ kg} < 6', '5 kg < 6'],
  ['x \\in \\mathbb{R}', 'x ∈ ℝ'],
])('writes %s on one line', (source, line) => {
  expect(lineMath(drawn(source)).normalize('NFD')).toBe(line.normalize('NFD'));
});

it('writes a space as one, which a page gives back as an entity', () => {
  const page = drawn('0 \\text{ if } x~y').replace(/\u00a0/g, '&nbsp;');
  expect(page).toContain('&nbsp;');
  expect(lineMath(page)).toBe('0 if x y');
  expect(lineMathHtml(page)).toBe('0 if x y');
});

it('keeps small letters as elements for a document', () => {
  expect(lineMathHtml(drawn('V_{ab}^2 < \\frac{x_1}{y}'))).toBe(
    'V<sub>ab</sub><sup>2</sup> &lt; x<sub>1</sub>/y'
  );
});

it('writes powers outside a formula', () => {
  expect('10' + small('3', 'sup')).toBe('10³');
  expect('CO' + small('2', 'sub')).toBe('CO₂');
});
