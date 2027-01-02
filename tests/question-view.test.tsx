import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { courseText, presentQuestion, spoken } from '@/lib/question-view';

it('escapes course HTML, preserves literal dollars, line breaks and bad formulas', () => {
  const html = renderToStaticMarkup(
    <div>{courseText('<img src=x onerror=alert(1)> \\$5\n$\\broken{$ $x^2$')}</div>
  );
  expect(html).toContain('&lt;img');
  expect(html).not.toContain('<img');
  expect(html).toContain('$5<br/>$\\broken{$');
  expect(html).toContain('<math');
  expect(html).toContain('<msup>');
  expect(html).toContain('<math aria-label="x squared"');
  expect(html).not.toContain('<annotation');
  expect(html).not.toContain('class="katex"');
  expect(
    renderToStaticMarkup(<div>{courseText('$\\href{javascript:foo}{evil}$')}</div>)
  ).not.toContain('href="');
});
it('draws a formula between double dollars, and two that touch as two', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  const count = (text: string) => html(text).split('<math').length - 1;
  expect(html('by:\n$$I = I_0$$\nwhere')).not.toContain('$');
  expect(count('by:\n$$I = I_0$$\nwhere')).toBe(1);
  expect(count('$a$$b$$c$ and $d$')).toBe(4);
});
it('draws subscripts and superscripts, and leaves other tags as written', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('x<sub>1</sub> is $y$')).toContain('x<sub>1</sub> is <span');
  expect(html('e<sup>-x<sup>2</sup></sup> + <i>L</i><sub>a</sub>')).toBe(
    'e<sup role="math" aria-label="superscript -x superscript 2">-x' +
      '<sup role="math" aria-label="superscript 2">2</sup></sup> + <i>L</i><sub>a</sub>'
  );
  expect(html('$\\nabla<sup>2</sup>U$')).toContain('<msup>');
  expect(html('We went to a <u>fancy</u> place')).toBe('We went to a <u>fancy</u> place');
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
      {q.choices}
    </div>
  );
  expect(html).toContain('<table>');
  expect(html).toContain('aria-label="x is less than y"');
  expect(html).toContain('<math');
  expect(html).toContain('&lt;script&gt;');
  expect(html).toContain('src="/figures/');
  expect(html).toContain('width="10" height="8" alt="Diagram"');
  expect(html).toContain('loading="lazy"');
  const eager = presentQuestion(
    {
      kind: 'text',
      number: 1,
      text: 'Look at this graph.',
      figures: [
        {
          key: 'figures/' + 'c'.repeat(64) + '.webp',
          alt: 'Graph',
          width: 400,
          height: 300,
        },
      ],
      answers: [{ type: 'number', value: 1 }],
    },
    true
  );
  const eagerHtml = renderToStaticMarkup(<div>{eager.content}</div>);
  expect(eagerHtml).not.toContain('loading="lazy"');
  expect(eagerHtml).toContain('fetchPriority="high"');
});

it('draws a picture once when a question and the one it quotes both list it', () => {
  const picture = (letter: string) => ({
    key: 'figures/' + letter.repeat(64) + '.webp',
    alt: 'Network',
    width: 400,
    height: 300,
  });
  const { content } = presentQuestion({
    kind: 'text',
    number: 2,
    text: 'Find the flow.',
    figures: [picture('a'), picture('a'), picture('b')],
    answers: [{ type: 'number', value: 1 }],
  });
  expect(renderToStaticMarkup(<div>{content}</div>).match(/<img/g)).toHaveLength(2);
});

it('marks a picture that an earlier question of the week came with', () => {
  const figure = { key: 'figures/' + 'a'.repeat(64) + '.webp', alt: '', width: 400, height: 300 };
  const printed = new Set<string>();
  const [first, second] = [1, 2].map(number => {
    const question = { kind: 'text' as const, number, text: 'Find it.', figures: [figure] };
    const { content } = presentQuestion({ ...question, answers: [] }, false, printed);
    return renderToStaticMarkup(<div>{content}</div>);
  });
  expect(first).not.toContain('class="again"');
  expect(second).toContain('class="again"');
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
  expect(html('$36 \\angle -78^\\circ$')).toContain('form="prefix"');
  expect(html('$a - b$')).not.toContain('form="prefix"');
  expect(html('$[1.6 \\quad -2.6]$')).toContain('form="prefix"');
  expect(html('$[0\\ -1\\ 0]$')).toContain('form="prefix"');
  expect(html('$a \\ - \\ b$')).not.toContain('form="prefix"');
  const row = html('$6 - j \\quad 8 + j \\quad -4 + j \\quad 2 - 3j \\quad 6 - j$');
  expect(row).toContain('<mrow><mo>−</mo><mn>4</mn></mrow>');
  expect(row).toContain('<mrow><mrow></mrow><mo>−</mo><mi>j</mi>');
  expect(html('$x_1 = 0$')).toContain('class="math"');
  expect(html('$x_1 + x_2 + x_3 \\le b_1 + b_2$')).toContain('math long');
  expect(
    html('$\\begin{bmatrix} -6 & 1 & 0 & 0 & 0 & -20 & 0 & -10 & 0 & 0 \\end{bmatrix}$')
  ).toContain('math wide');
  expect(
    html(
      '$\\mathrm{A \\otimes B = \\{X \\cap Y \\mid \\forall\\ X \\in A, Y \\in B, X \\cap Y \\neq \\phi\\}}$'
    )
  ).toContain('math wide');
  expect(html('$(' + 'a + '.repeat(40) + 'b)$')).toContain('math wide');
});

it('lets a line end before a sign of a formula too long for a phone', () => {
  const pieces = (text: string) =>
    renderToStaticMarkup(<>{courseText(text)}</>)
      // Without this mark Firefox draws them all on one line.
      .split('<wbr/>')
      .map(part => part.replace(/<[^>]*>/g, ''));
  expect(
    pieces('$D_{xx} \\frac{a}{b} + 2(D_{xy} + 2D_{ss}) \\frac{c}{d} - D_{yy} \\ge -q_0(x, y)$.')
  ).toEqual(['Dxxab', '+2(Dxy+2Dss)cd', '−Dyy', '≥−q0(x,y).']);
  expect(
    pieces('$|1 - a + \\sqrt{b + c}|, \\frac{1}{2}(p, q), 100,000, \\frac{1}{2}(r, s) = xxxxxxxx$')
  ).toEqual(['∣1', '−a', '+b+c∣,', '12(p,q),', '100,000,', '12(r,s)', '=xxxxxxxx']);
  expect(pieces('$V(x_1, x_2, x_3) := x_1^2 + x_2^2 + x_3^2$')).toEqual([
    'V(x1,x2,x3):=',
    'x12',
    '+x22',
    '+x32',
  ]);
  expect(
    pieces('$F = (a \\lor \\lnot b) \\land (b \\lor \\lnot c \\lor d) \\land (c \\lor d)$')
  ).toEqual(['F=', '(a∨¬b)', '∧(b∨¬c∨d)', '∧(c∨d)']);
  expect(pieces('$T = D^3(1 - D + D^3)^{2} / (1 - 2D + D^2)(R^2 - a^2)$')).toEqual([
    'T=',
    'D3(1−D+D3)2',
    '/(1−2D+D2)',
    '(R2−a2)',
  ]);
  expect(pieces('$S = \\{(-1, 2), (x + y, 3), (4, 5)\\} \\cup \\{-6, 7, -8\\}$')).toEqual([
    'S=',
    '{(−1,2),',
    '(x+y,3),',
    '(4,5)}',
    '∪{−6,',
    '7,',
    '−8}',
  ]);
  // At the end of a line a B without its = would read as a factor of the A before it.
  const matrix = '\\begin{pmatrix} 8 & -7 & 2 \\\\ -1 & 5 & 0 \\\\ 9 & 6 & -3 \\end{pmatrix}';
  expect(pieces(`$A = ${matrix}$ $B = ${matrix}$`)).toEqual([
    'A=',
    '(8−72−15096−3) B=',
    '(8−72−15096−3)',
  ]);
  expect(pieces('$aaaaaaaa <= -bbbbbbbb + cccccccc =$')).toEqual([
    'aaaaaaaa',
    '&lt;=−bbbbbbbb',
    '+cccccccc',
    '=',
  ]);
  const names = '\\Pi_{name}(relation1) SIGN \\Pi_{name}(relation2)';
  for (const [sign, drawn] of [
    ['\\subset', '⊂'],
    ['\\supseteq', '⊇'],
    ['\\notin', '∉'],
    ['\\times', '×'],
  ] as const)
    expect(pieces('$' + names.replace('SIGN', sign) + '$')).toEqual([
      'Πname(relation1)',
      drawn + 'Πname(relation2)',
    ]);
  // A line ends before a × only when the rest is still too long, and never inside a number.
  expect(pieces('$F = \\vec{V} \\times \\nabla f + aaaaaaaaaaaaaaaa$')).toEqual([
    'F=',
    'V→×∇f',
    '+aaaaaaaaaaaaaaaa',
  ]);
  expect(pieces('$aaaa \\times -bbbbbbbbbbbbbbbbbbbbbbbbbbbb$')).toEqual([
    'aaaa',
    '×−bbbbbbbbbbbbbbbbbbbbbbbbbbbb',
  ]);
  for (const whole of [
    '$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa \\times 10^{8}$',
    '$a + b = c - d$',
    '$\\left[ aaaa + bbbb + cccc + dddd + eeee + ffff \\right]$',
    '$e^{aaaa + bbbb + cccc + dddd + eeee + ffff}$',
    '$\\displaystyle aaaa + bbbb + cccc + dddd + eeee + ffff$',
  ])
    expect(pieces(whole)).toHaveLength(1);
});

it('lets a line end between the equations of a long list, and nowhere else', () => {
  const formulas = (text: string) =>
    renderToStaticMarkup(<>{courseText(text)}</>)
      .split('</span> <span')
      .map(part => part.replace(/<[^>]*>/g, '').replace(/^ class="[^"]*" translate="no">/, ''));
  expect(
    formulas('$V_1 = 2137.579\\text{ m/s}, \\quad V_2 = 2350.87\\text{ m/s}; V_3 = -1$')
  ).toEqual(['V1=2137.579\u00a0m/s,', 'V2=2350.87\u00a0m/s;', 'V3=−1']);
  for (const whole of [
    '$x = 1, y = 2$',
    '$x_1 + x_2 + x_3 + x_4 = 10,000,000$',
    '$x_n = 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12$',
    '$\\{ (x, y) : x + y = 100000, x - y = 200000 \\}$',
    '$f(x) = \\begin{cases} 100000, & x = 0 \\\\ 200000, & x = 1 \\end{cases}$',
    '$\\left. P(x = 100000, y = 200000) \\right|_{a = 1, b = 2}$',
    '$\\forall x \\ y \\ z \\ w, x + y + z + w = 100000$',
    '$\\rm x = 10000000, y = 20000000$',
  ])
    expect(formulas(whole)).toHaveLength(1);
});

it('keeps the punctuation beside a formula in its box, so that it cannot wrap alone', () => {
  const html = (text: string) =>
    renderToStaticMarkup(<>{courseText(text)}</>)
      .replace(/<span class="katex">(.*?)<\/span>/g, '$1')
      .replace(/<math.*?<\/math>/g, 'M');
  expect(html('Area (in $m^2$), of $x$. Next')).toBe(
    'Area (in <span class="math" translate="no">M),</span> of <span class="math" translate="no">M.</span> Next'
  );
  expect(html('at ($x$, $y$)')).toBe(
    'at <span class="math" translate="no">(M,</span> <span class="math" translate="no">M)</span>'
  );
  expect(html('($\\bad{$, \\$5.')).toBe('($\\bad{$, $5.');
});

it('keeps a formula on the line of the letters that touch it', () => {
  const html = (text: string) =>
    renderToStaticMarkup(<>{courseText(text)}</>).replace(
      /<math[^>]*>[\s\S]*?<\/math>/g,
      math => '{' + math.replace(/<[^>]*>/g, '') + '}'
    );
  const box = (inside: string) => `<span class="math" translate="no">${inside}</span>`;
  expect(html('The $^1$H NMR')).toBe(`The ${box('{1}H')} NMR`);
  expect(html('of K$_2$CO$_3$ in')).toBe(`of ${box('K{2}CO{3}')} in`);
  expect(html('Ca(OH)$_2$')).toBe(box('Ca(OH){2}'));
  expect(html('at -j$\\omega$')).toBe(`at ${box('-j{ω}')}`);
  // Words that only lack a space may still end a line.
  expect(html('$x$and$y$')).toBe(box('{x}and') + '<wbr/>' + box('{y}'));
  expect(html('$x$,$y$')).toBe(box('{x},') + '<wbr/>' + box('{y}'));
});
it('keeps the indentation and line breaks of a program', () => {
  const html = renderToStaticMarkup(
    <>
      {courseText(
        'What does this print?\n\ndef f(x):\n    if x > 1: # Line 2\n        return **x\n    return 0\n\nPick one.'
      )}
    </>
  );
  expect(html).toContain(
    '<pre translate="no">def f(x):\n    if x &gt; 1: # Line 2\n        return **x\n    return 0</pre>'
  );
  expect(html).toContain('Pick one.');
  const fenced = renderToStaticMarkup(
    <>{courseText('Trace:\n\n```cpp\nint x = 1;\n\nreturn x;\n```\n\nOutput?')}</>
  );
  expect(fenced).toContain('<pre translate="no">int x = 1;\n\nreturn x;</pre>');
  expect(fenced).not.toContain('```');
  const sql = renderToStaticMarkup(
    <>
      {courseText('Query:\nSELECT name\nFROM student\n    WHERE id = 1;\nSelect the right answer.')}
    </>
  );
  expect(sql).toContain('<pre translate="no">SELECT name\nFROM student\n    WHERE id = 1;</pre>');
  expect(sql).toContain('<br/>Select the right answer.');
  const py = renderToStaticMarkup(
    <>{courseText('Output?\nimport numpy as np\na, b = np.array([1]), 2\nprint(a)')}</>
  );
  expect(py).toContain(
    '<pre translate="no">import numpy as np\na, b = np.array([1]), 2\nprint(a)</pre>'
  );
  const sets = 'Let\nL1 = {w | w is even}\nL2 = {w | w is odd}\nWhich is regular?';
  expect(renderToStaticMarkup(<>{courseText(sets)}</>)).not.toContain('<pre translate="no">');
  const pseudo = renderToStaticMarkup(
    <>{courseText('Which phase?\n\nif yes\n    reply with ACCEPTED\nif no\n    do not respond')}</>
  );
  expect(pseudo).toContain(
    '<pre translate="no">if yes\n    reply with ACCEPTED\nif no\n    do not respond</pre>'
  );
});

it('ends a program at a sentence', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(
    html('void f(int i) {\n    x = i;\n}\nConsider the following function calls:\nf(0);\nf(1);')
  ).toBe(
    '<pre translate="no">void f(int i) {\n    x = i;\n}</pre><br/>' +
      'Consider the following function calls:<br/><pre translate="no">f(0);\nf(1);</pre>'
  );
  expect(html('int x = 1;\nRead the next number.\nint y = 2;\nx = y;')).toContain(
    'int x = 1;\nRead the next number.\nint y = 2;'
  );
});

it('keeps a template line and a line to fill in inside the program', () => {
  const program =
    'using namespace std;\n\ntemplate<class T>\nT twice(T x) {\n    return x + x;\n}\n\n' +
    '__________ //LINE-1\nclass Pair{\n    int x;\n};';
  const html = renderToStaticMarkup(<>{courseText('Fill it in.\n' + program + '\nWhich?')}</>);
  expect(html.match(/<pre translate="no">/g)).toHaveLength(1);
  expect(html).toContain('};</pre><br/>Which?');
});

it('keeps a Python program whole from its first line to its last', () => {
  const pre = (program: string) =>
    expect(
      renderToStaticMarkup(<>{courseText('What does it print?\n' + program + '\nPick one.')}</>)
    ).toBe('What does it print?<br/><pre translate="no">' + program + '</pre><br/>Pick one.');
  pre('with open(name) as f:\n    f.write(x);\nf.close()\n\nwith open(name) as f:\n    y=f.read()');
  pre('import random\n\n\ndef play():\n  return 1\n\n\ns=0\nprint(s)');
});

it('knows MATLAB, assembly, numbered lines and a bare main as programs', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  for (const code of [
    'fs = 1000;\nt = 0:(1/fs):1;\ny = sin(2*pi*5*t);',
    '        CLR A\n        MOV R7, #16\nAGAIN:  DJNZ R7, AGAIN\n        HLT',
    'MOV EAX, ap\nMOV EDX, XWORD PTR [ECX - P]\nMOV XWORD PTR ival, EDX',
    'x = 1;\ny = 2;\nfigure (2)\nhold on\nif length(x) ~= y\nend',
    '1. int x = 5;\n2. p1 = &x;',
    '1) N=200;\n2) X=2*N;',
    'main() {\n    main();\n}',
    'f <- function(a,b){\na*2\na+b\n}',
    'class Demo<T>\n{\n    T t;\n}\n\n\npublic class Main\n{\n    int x;\n}',
    'struct node\n{\n    int data;\n};',
    'Return_type fn(int12 a)\n{\n    b = a + 1;\n    c = b * 2;\n    return c;\n}',
  ])
    expect(html('Run\n' + code + '\nWhat is it?').replace(/&amp;/g, '&')).toBe(
      `Run<br/><pre translate="no">${code.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre><br/>What is it?`
    );
  for (const text of [
    'Given\nv = 5;\nFind the speed',
    'Consider\n6x - 2y = 1;\n3x + y = 2;',
    'Select R.b, S.y of these',
    'Cover\n(i) cost;\n(ii) time;',
  ])
    expect(html(text)).not.toContain('<pre translate="no">');
});

it('keeps a minus on the same line as what it belongs to', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('{P(a), -Q(a)}')).toBe('{P(a), <span class="m">-Q</span>(a)}');
  expect(html('S -> NP')).toBe('S <span class="m">-&gt;</span> NP');
  expect(html('p->next')).toBe('p<span class="m">-&gt;</span>next');
  expect(html('leads to ------.')).toBe('leads to <span class="m">------</span>.');
  expect(html('- a -- b')).toBe('- a -- b');
  expect(html('6-7 years')).toBe('<span class="m">6-7</span> years');
  expect(html('12-03-2021, 1.5-2.5, 100-200')).toBe('12-03-2021, 1.5-2.5, 100-200');
  // A copied command has to run.
  expect(html('tar -xzf a.tar').replace(/<[^>]+>/g, '')).toBe('tar -xzf a.tar');
  expect(html('A-1, k-means, a - b, -5')).toBe('A-1, k-means, a - b, -5');
  expect(html('int main() {\n  x = -y;\n}')).toContain('x = -y;');
});

it('draws rows that are split by tabs, and a table whose rule is short', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('Data:\nArea 1\tArea 2\nBase\t500\t600\nLoad\t1\t2\nFind x.')).toContain(
    '<tr><td></td><td>Area 1</td><td>Area 2</td></tr><tr><td>Base</td>'
  );
  expect(html('| x | 1 | 2 |\n|---|---| \n| y | 3 | 4 |')).toContain('<td>4</td>');
  expect(html('| A | B |\n|---|---|\n| Total ground truth pixels | 4 |')).toContain(
    '<td class="wraps">Total ground truth pixels</td><td>4</td>'
  );
  expect(html('one\ttwo\nthree')).not.toContain('<table>');
});

it('gives a column room for the length a formula is drawn at, not for its source', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  const table = html(
    '| $R_{\\text{app}}\\ (\\Omega)$ | $a_1 + a_2 + a_3 + b_1 + b_2 + b_3$ |\n|---|---|\n| 1 | 2 |'
  );
  expect(table.match(/class="wraps"/g)).toHaveLength(1);
  expect(table).toMatch(/<th><span class="math"/);
});

it('draws Markdown bold and code but leaves powers and shell quotes', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('Use **x[ (x > 1) ]** in `df` now')).toBe(
    'Use <b>x[ (x &gt; 1) ]</b> in <code translate="no">df</code> now'
  );
  expect(html('Let *V* be *all* over *R*, *y<sub>1</sub>* + 2')).toBe(
    'Let <i>V</i> be <i>all</i> over <i>R</i>, <i>y<sub>1</sub></i> + 2'
  );
  expect(html('*p*(a) - *p*(b)')).toBe('<i>p</i>(a) - <i>p</i>(b)');
  expect(html('∫<sub>*a*</sub><sup>*b*</sup> *p*(x)')).toBe(
    '∫<sub><i>a</i></sub><sup role="math" aria-label="superscript b"><i>b</i></sup> <i>p</i>(x)'
  );
  expect(html('an ◆ ~~unter~~ ◆ ~~Guten Tag.~~ Hier')).toBe(
    'an ◆ <s>unter</s> ◆ <s>Guten Tag.</s> Hier'
  );
  expect(html('Con**sent** or **Con**sent')).toBe('Con<b>sent</b> or <b>Con</b>sent');
  for (const text of [
    'f**2 + d**2',
    'x%**%y%**%z',
    'x~~y~~z ~~~ ~~p',
    'x**y**z',
    'i=`expr i + 1`',
    '**kwargs, **args',
    'int *a, *b',
    'int *a=(int*) x',
    'a *cos(b) + c*d',
    '*COMMENT*',
    '2 * a * b',
  ])
    expect(html(text)).toBe(text);
});

it('drops the stars of a bold phrase that has a formula in it', () => {
  const words = (text: string) =>
    renderToStaticMarkup(<>{courseText(text)}</>).replace(/<[^>]*>/g, '');
  expect(words('It is **$x$** in air and **5.0 $y$**.')).toBe('It is x in air and 5.0 y.');
  expect(words('**One** $x$ **two**')).toBe('One x two');
  expect(words('a**2 + $x$ + b**2')).toBe('a**2 + x + b**2');
});
it('drops labels and choices that the scan printed twice', () => {
  const view = (text: string, options: string[], labels = ['a.', 'b.', 'c.']) =>
    presentQuestion({
      kind: 'choice',
      number: 1,
      text,
      multiple: false,
      answers: [labels[1] ?? ''],
      options: options.map((option, i) => ({ label: labels[i] ?? '', text: option })),
    });
  const q = view('Pick\na) x\nb) y\nc) z', ['a) x', 'b) y', 'c) z']);
  if (q.kind !== 'choice') throw new Error('Expected choices');
  expect(q.text).toBe('Pick');
  expect(q.options.map(o => o.label + o.text)).toEqual(['ax', 'by', 'cz']);
  expect(q.answers).toEqual(['b']);
  const pairs = ['a. and b.', 'b. and c.', 'c. and a.'];
  for (const options of [pairs, ['A. Zewail', 'Porter', 'Evans']]) {
    const kept = view('Pick', options);
    expect(kept.kind === 'choice' && kept.options.map(o => o.text)).toEqual(options);
  }
  const two = view('Pick', ['(a) True', '(b) False'], ['A', 'B']);
  expect(two.kind === 'choice' && two.options.map(o => o.text)).toEqual(['True', 'False']);
  const onlyPhrase = view('Pick', ['(a) One', '(b) Only two', '(c) Three'], ['A', 'B', 'C']);
  expect(onlyPhrase.kind === 'choice' && onlyPhrase.options.map(o => o.text)).toEqual([
    'One',
    'Only two',
    'Three',
  ]);
  const onlyLabel = view('Pick', ['a. only', 'b. only'], ['A', 'B']);
  expect(onlyLabel.kind === 'choice' && onlyLabel.options.map(o => o.text)).toEqual([
    'a. only',
    'b. only',
  ]);
});

it('lists the choices by letter', () => {
  const view = (labels: string) =>
    presentQuestion({
      kind: 'choice',
      number: 1,
      text: 'P(A)?',
      multiple: false,
      answers: ['B'],
      options: Array.from(labels, label => ({ label, text: 'choice ' + label })),
    });
  const labels = (q: ReturnType<typeof view>) => q.kind === 'choice' && q.options.map(o => o.label);
  const mixed = view('CABD');
  expect(labels(mixed)).toEqual(['A', 'B', 'C', 'D']);
  expect(mixed.choices).toEqual(['choice A', 'choice B', 'choice C', 'choice D']);
  expect(labels(view('201'))).toEqual(['2', '0', '1']);
});

it('breaks the rows of a matrix but not a program that prints \\n', () => {
  const text = (value: string) =>
    presentQuestion({
      kind: 'text',
      number: 1,
      text: value,
      answers: [{ type: 'number', value: 1 }],
    }).text;
  expect(text('A = [5 3]\\n[-3 1]')).toBe('A = [5 3]\n[-3 1]');
  expect(text('printf("%d\\n", 1)')).toBe('printf("%d\\n", 1)');
  expect(text("print a,'\\t',b,'\\n',c")).toBe("print a,'\\t',b,'\\n',c");
  expect(text('$\\nabla f \\neq 0$')).toBe('$\\nabla f \\neq 0$');
});

it('drops choices that the scan ran together after the prompt', () => {
  const text = (prompt: string, ...options: string[]) =>
    presentQuestion({
      kind: 'choice',
      number: 1,
      text: prompt,
      multiple: false,
      answers: ['A'],
      options: options.map((option, i) => ({ label: 'ABCD'[i] ?? '', text: option })),
    }).text;
  expect(
    text(
      'Will the signal (A) get amplified 4 times, (B) be\nsilenced.',
      'get amplified 4 times',
      'be silenced.'
    )
  ).toBe('Will the signal');
  expect(text('Plots are used in hills\nplains\ntundra', 'hills', 'plains', 'tundra')).toBe(
    'Plots are used in'
  );
  expect(text('Sort 4 1 3', '4', '1', '3')).toBe('Sort 4 1 3');
  expect(text('Which loop ends?\ns = 1;\ns = 2;', 's = 1;', 's = 2;')).toBe('Which loop ends?');
});

it('draws no heading row for a table whose headings are blank', () => {
  const html = renderToStaticMarkup(
    <>{courseText('Match\n|  |  |\n| --- | --- |\n| a) Diode | i) Voltage |')}</>
  );
  expect(html).not.toContain('<thead>');
  expect(html).toContain('<tbody><tr><td>a) Diode</td><td>i) Voltage</td></tr></tbody>');
});
it('keeps the words before a quoted question out of its table', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  const table = '| Doc | Actual |\n| --- | --- |\n| 1 | Yes |';
  expect(html('From question 5: ' + table)).toBe('From question 5:<br/>' + html(table));
});
it('keeps the words before a quoted question out of its program', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  const program = '```java\nclass A {\n}\n```\nWhat is printed?';
  expect(html('From question 4: ' + program)).toBe('From question 4:<br/>' + html(program));
});
it('ends a table of one column where its bars end', () => {
  const html = renderToStaticMarkup(
    <>{courseText('A laminate\n|  |\n| --- |\n| 90 |\n| 0 |\n\nFind its stiffness.')}</>
  );
  expect(html.match(/<tr>/g)).toHaveLength(2);
  expect(html).toMatch(/<\/div>(?:<br\/>)+Find its stiffness\.$/);
});
it('draws the first row of a matrix like the rest', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('| 1 | -5 |\n| --- | --- |\n| 6 | 2.5 |')).not.toContain('<th');
  expect(html('Data\n| 1 | 2 |\n|---|---|\n| 2 | 4 |')).not.toContain('<th');
  expect(html('41 | 32 | 24\n29 | 36 | 49')).not.toContain('<th');
  expect(html('| | 1 | 2 |\n| --- | --- | --- |\n| Ben | 40 | 70 |')).toContain('<th>1</th>');
  expect(html('| Year | 2019 |\n| --- | --- |\n| Sales | 40 |')).toContain('<th>2019</th>');
});
it('draws the first row of two lists to match like the rest', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  const lists = html('Match\n| 1. go | a. walk |\n|---|---|\n| 2. see | b. look |');
  expect(lists).not.toContain('<th');
  expect(lists.match(/<tr>/g)).toHaveLength(2);
  expect(
    html('Data\n| Climb | 0.985 |\n|---|---|\n| Cruise | 0.9 |\n| Landing | 0.995 |')
  ).not.toContain('<th');
  expect(html('Data\n| X | 1 |\n|---|---|\n| P | 0.5 |')).toContain('<th>X</th>');
  expect(html('Data\n| a. Name | b. Age |\n|---|---|\n| Ravi | 20 |')).toContain(
    '<th>a. Name</th>'
  );
});
it('draws a table that has bars but no rule, and leaves grammars and |x| alone', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('S No | Item | X\n1 | Cash | 8000\n2 | Debtors | 16000\nFind X.')).toContain(
    '<th>X</th></tr></thead><tbody><tr><td>1</td><td>Cash</td><td>8000</td></tr>'
  );
  expect(html('+--+----+---+\n| ID | A | B |\n+--+----+---+\n| 1 | 2 | 3 |\n+--+----+---+')).toBe(
    html('ID | A | B\n1 | 2 | 3')
  );
  expect(html('| a | b | c |\n1 | 2 | 3 | 4')).toContain('<th></th><th>a</th>');
  expect(html('Dest | Next Hop\nA | D\nB | C')).toContain(
    '<th>Dest</th><th>Next Hop</th></tr></thead><tbody><tr><td>A</td><td>D</td></tr>'
  );
  for (const text of [
    'A→aAa | aAb | b\nB→BaB | bBa | b',
    '0.18 for |X| <= 2,\n0.15 for 2 < |X| <= 4',
    '||x + y|| = ||x|| + ||y||\n||x|| = ||y|| + ||z||',
    'A = {x | x is even}\nB = {x | x is odd}\nC = {x | x is prime}',
  ])
    expect(html(text)).not.toContain('<table>');
});
it('names the language of a question that is mostly not in English', () => {
  const lang = (text: string, option: string) => {
    const question = {
      kind: 'choice' as const,
      number: 1,
      text,
      multiple: false,
      options: [
        { label: 'A', text: option },
        { label: 'B', text: '2' },
      ],
      answers: ['A'],
    };
    expect(spoken(question).lang).toBe(presentQuestion(question).lang);
    return spoken(question).lang;
  };
  expect(lang('क्या यह सही है (NFHS)?', 'हां')).toBe('hi-IN');
  expect(lang('भवतः $\\underline{\\text{भ्राता}}$ गच्छति।', 'कर्म')).toBe('hi-IN');
  expect(lang('ஆர்க் இல்லாதது?', 'வெப்பம்')).toBe('ta-IN');
  expect(lang('明日、旅行へ行きます。', 'です')).toBe('ja-JP');
  expect(lang('저는 학생입니다.', '한국')).toBe('ko-KR');
  expect(lang('Which word means प्यार?', 'love')).toBeUndefined();
  expect(lang('Hören Sie die Dialoge', '2')).toBeUndefined();
});
it('keeps a hyphen and a danda on the line of the formula before them', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('an $S$-box')).toContain('</math>-</span>box');
  expect(html('अतः $x$।')).toContain('</math>।</span>');
  expect(html('$x$ - y')).toContain('</math></span> - y');
});

it('keeps formulas and programs out of translation, and the words around them in', () => {
  const html = (text: string) => renderToStaticMarkup(<>{courseText(text)}</>);
  expect(html('Find $x$ now')).toMatch(/^Find <span class="math" translate="no">.*<\/span> now$/);
  expect(html('Run `ls` now')).toBe('Run <code translate="no">ls</code> now');
  expect(html('Use *care* now')).toBe('Use <i>care</i> now');
});
