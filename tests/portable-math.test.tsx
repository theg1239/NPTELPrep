import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { courseText } from '@/lib/question-view';

function draw(formula: string) {
  const html = renderToStaticMarkup(<>{courseText('$' + formula + '$')}</>);
  return html.replace(/<annotation.*<\/annotation>/, '');
}

it('writes styled letters as characters, since Chrome ignores mathvariant', () => {
  expect(draw('\\mathbb{R}^n')).toContain('<mi>ℝ</mi>');
  expect(draw('\\mathbb{E}[X]')).toContain('<mi>𝔼</mi>');
  expect(draw('\\mathcal{O}(n)')).toContain('<mi>𝒪</mi>');
  expect(draw('\\mathcal{L}')).toContain('<mi>ℒ</mi>');
  expect(draw('\\mathfrak{B}')).toContain('<mi>𝔅</mi>');
  expect(draw('\\mathbf{r}_1')).toContain('<mi>𝐫</mi>');
  expect(draw('\\mathbf{12}')).toContain('<mn>𝟏𝟐</mn>');
  expect(draw('\\mathbf{\\nabla}')).toContain('<mi>𝛁</mi>');
  expect(draw('\\boldsymbol{\\omega}')).toContain('<mi>𝝎</mi>');
  expect(draw('\\mathsf{NP}^{\\mathsf{SAT}}')).toContain('<mi>𝖭</mi><mi>𝖯</mi>');
  expect(draw('\\mathsf{01}')).toContain('<mn>𝟢𝟣</mn>');
  expect(draw('\\textbf{a \\& b}')).toContain('&amp;');
  expect(draw('\\mathrm{d}x')).toContain('<mi mathvariant="normal">d</mi>');
});
it('uses accents that Safari keeps close to the letter', () => {
  expect(draw('\\dot{x}')).toContain(
    '<mi>x</mi><mrow><mo lspace="0" rspace="0">.</mo><mspace depth="0.08em"></mspace></mrow></mover>'
  );
  expect(draw('\\ddot{x}')).toContain('>..</mo><mspace depth="0.08em">');
  expect(draw('\\vec{F}')).toContain('>→</mo></mover>');
});
it('sets a prime beside its letter, where the font has raised it already', () => {
  expect(draw("A'B")).toMatch(/<mrow><mi>A<\/mi><mo[^>]*>′<\/mo><\/mrow><mi>B<\/mi>/);
  expect(draw("f''(x)")).not.toContain('<msup>');
  expect(draw("x_1'")).toMatch(
    /<mrow><msub><mi>x<\/mi><mn>1<\/mn><\/msub><mo[^>]*>′<\/mo><\/mrow>/
  );
  expect(draw("(A'B)'")).not.toContain('<msup>');
  expect(draw("x^{a'}")).toMatch(
    /<msup><mi>x<\/mi><mrow><mi>a<\/mi><mo[^>]*>′<\/mo><\/mrow><\/msup>/
  );
  expect(draw("\\left(\\frac{a}{b}\\right)'")).toContain('<msup>');
  expect(draw('x^2')).toContain('<msup>');
});
it('leaves no space around a sign that stands alone or last in a power', () => {
  const tight = (sign: string) => `<mi>${sign}</mi>`;
  expect(draw('m^*(E)')).toContain(`<msup><mi>m</mi>${tight('∗')}</msup>`);
  expect(draw('90^\\circ')).toContain(tight('∘') + '</msup>');
  expect(draw('x_i^+')).toContain(`<mi>i</mi>${tight('+')}</msubsup>`);
  expect(draw('SO_4^{2-}')).toContain(`<mn>2</mn>${tight('−')}</mrow></msubsup>`);
  expect(draw('x^{a-b} - c')).not.toContain('lspace');
});
it('leaves no space inside the bars of |z|, and keeps it around the one in P(A | B)', () => {
  expect(draw('\\lvert z\\rvert^2')).toContain('<mi>∣</mi><mi>z</mi><msup><mi>∣</mi>');
  for (const bars of ['\\left|z\\right|^2', '\\left\\|z\\right\\|', '\\big|z\\big|'])
    expect(draw(bars).match(/<mo lspace="0" rspace="0" [^>]+>[∣∥]<\/mo>/g)).toHaveLength(2);
  expect(draw('P(A \\mid B)')).toContain('<mo>∣</mo>');
  expect(draw('a \\parallel b')).toContain('<mo>∥</mo>');
});
it('marks only letters as upright, since Firefox sets a space beside the mark', () => {
  expect(draw('n/2')).toContain('<mi>n</mi><mi>/</mi><mn>2</mn>');
  expect(draw('|x|.')).toContain('<mi>∣</mi><mi>x</mi><mi>∣</mi><mi>.</mi>');
  expect(draw('\\infty')).toContain('<mi>∞</mi>');
  expect(draw('\\partial x')).toContain('<mi mathvariant="normal">∂</mi>');
  expect(draw('\\Delta x')).toContain('<mi mathvariant="normal">Δ</mi>');
});
it('stretches the bars of a determinant and of a fraction', () => {
  for (const tall of [
    '\\begin{vmatrix}a&b\\\\c&d\\end{vmatrix}',
    '\\left\\|\\frac{a}{b}\\right\\|',
  ])
    expect(draw(tall).match(/<mo [^>]*stretchy="true"[^>]*>[∣∥]<\/mo>/g)).toHaveLength(2);
});
it('hangs the numbers of an isotope on the element, not on the sign before it', () => {
  expect(draw('_{0}^{1}n + _{1}^{2}H \\to _{1}^{3}H')).not.toMatch(/<msubsup><mo/);
  expect(draw('T^+_1')).toContain('<msubsup><mi>T</mi>');
});
it('draws the bar over a whole term as a border', () => {
  expect(draw('\\overline{AB}')).toContain(
    '<mrow class="over"><mrow><mi>A</mi><mi>B</mi></mrow></mrow>'
  );
  const nested = draw('\\overline{\\hat{A}+\\overline{B}}');
  expect(nested.match(/<mrow class="over">/g)).toHaveLength(2);
  expect(nested.match(/<mover/g)).toHaveLength(1);
  expect(nested).not.toContain('‾');
  expect(draw('\\underline{\\text{two words}}')).toContain(
    '<mrow class="under"><mtext>two\u00a0words</mtext></mrow>'
  );
  expect(draw('\\underset{k}{\\underline{x}}')).toContain('<mi>k</mi></munder>');
});
it('stacks what is written above and below another symbol', () => {
  for (const formula of ['\\dddot{x}', '\\overset{k_1}{\\underset{k_2}{\\rightleftharpoons}}'])
    expect(draw(formula)).not.toMatch(/<m[io](?: [^>]*)?><m/);
  expect(draw('\\dddot{x}').match(/<mrow>/g)?.length).toBe(
    draw('\\dddot{x}').match(/<\/mrow>/g)?.length
  );
});
it('keeps the two signs of >>, << and := together', () => {
  expect(draw('R >> r')).toContain('>&gt;&gt;</mo>');
  expect(draw('a << b')).toContain('>&lt;&lt;</mo>');
  expect(draw('f(x) := x')).toContain('>:=</mo>');
  expect(draw('a < b > c')).not.toMatch(/(&[lg]t;){2}/);
});
it('leaves a thin space around the name of a function, but none before a bracket', () => {
  const spaced = (formula: string) =>
    draw(formula)
      .replace(/<mspace width="0.1667em">/g, ' ')
      .replace(/<[^>]+>|\u2061/g, '');
  expect(spaced('l_1\\cos\\theta_1')).toBe('l1 cos θ1');
  expect(spaced('\\cos(x)\\sin x')).toBe('cos(x) sin x');
  expect(spaced('\\sin^2 x')).toBe('sin2 x');
  expect(spaced('\\sin^{2}(x)')).toBe('sin2(x)');
  expect(spaced('\\arg\\min_L x')).toBe('arg minL x');
  expect(spaced('\\frac{1}{\\log_2 n}')).toBe('1log2 n');
  expect(spaced('\\frac{a}{\\log_2}')).toBe('alog2');
  expect(spaced('\\ln\\left(\\frac{a}{b}\\right)')).toBe('ln(ab)');
  expect(spaced('\\left(a\\right)\\cos x')).toBe('(a) cos x');
  expect(spaced('xy + z')).toBe('xy+z');
});
