import { createElement, Fragment, type ReactNode } from 'react';
import { renderToString } from 'katex';
import type { Figure, Question } from './course-data';
import { namedOptions } from './named-options';
import { answerText, untagged } from './quiz';
import { portable } from './portable-math';
import { sayMath } from './say-math';
import { formula, textBlocks } from './text-blocks';
import { inOrder, tidy } from './tidy-question';

export type QuestionView = Question & {
  version?: string;
  was?: readonly string[];
  content: ReactNode;
  choices: ReactNode[];
  /** The typed answer. Choices show their own right options. */
  solution: ReactNode;
  /** The right options in words, for a screen reader. */
  right: string;
  remark: ReactNode;
  noteWords: string;
  /** Set when most of the question is not in English. */
  lang: string | undefined;
};

const scripts = [
  ['hi-IN', /\p{Script=Devanagari}/gu],
  ['ta-IN', /\p{Script=Tamil}/gu],
  ['ja-JP', /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/gu],
  ['ko-KR', /\p{Script=Hangul}/gu],
] as const;
/** Which voice can read a question. Sanskrit goes to the Hindi one, as few devices have its own. */
function language(question: Question) {
  const text = [question.text, ...(question.kind === 'choice' ? question.options : [])]
    .map(part => (typeof part === 'string' ? part : part.text))
    .join(' ')
    .replace(/\\[A-Za-z]+/g, '');
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  return scripts.find(([, script]) => (text.match(script)?.length ?? 0) > latin)?.[0];
}

// Browsers space a minus as subtraction unless it starts a row. After an opening bracket, a
// comma, a relation or the ∠ of a phase it is a sign. So it is with a space before it and none after
// it, as in the vector [2 -1 0].
function signs(math: string) {
  return math
    .replace(
      /(<m[io][^>]*>(?:[[({=,|<>≤≥≠≈∈⊂⊆∪∩→⇒:∠]|&lt;|&gt;)<\/m[io]>(?:<mspace[^>]*>(?:<\/mspace>)?)?)<mo>([−+±])<\/mo>/g,
      '$1<mo form="prefix">$2</mo>'
    )
    .replace(
      /(<mspace[^>]*>(?:<\/mspace>)?|<mtext>\s+<\/mtext>)<mo>([−+±])<\/mo>(?!<mspace|<mtext>\s)/g,
      '$1<mo form="prefix">$2</mo>'
    );
}

// A formula never wraps, so one that may not fit gets a box to scroll in. The count is close to
// twice the width in ems: a cell of a matrix and a sign such as = take more room than a letter.
function room(math: string) {
  // The source of the formula follows the drawing as an annotation.
  const [drawn = ''] = math.split('<annotation');
  const symbols = Array.from(drawn.matchAll(/>([^<]+)/g), ([, text = '']) =>
    text.replace(/\s/g, '').replace(/&[^;]+;/g, '.')
  ).join('').length;
  const cells = drawn.match(/<mtd/g)?.length ?? 0;
  const spaced =
    drawn.match(/<mo[^>]*>(?:[=+−×±∓⋅⊗⊕→↔⇒⇔↦⇌≤≥≠≈≡∈∉⊂⊆⊃⊇∩∪∣∖,]|&lt;|&gt;)<\/mo>|<mspace/g)
      ?.length ?? 0;
  return symbols + cells * 1.7 + spaced * 0.9;
}
function width(math: string) {
  const needed = room(math);
  return needed > 29 ? 'math wide' : needed > 15 ? 'math long' : 'math';
}

// The April 2025 questions write x₁ as x<sub>1</sub>, sometimes one inside another.
// Any other tag, or one that is never closed, is part of the question and shows as written.
function raisedText(text: string) {
  return untagged(text.replace(/<sup>/g, ' superscript ')).replace(/\s+/g, ' ').trim();
}
function marked(text: string, plain: (text: string) => ReactNode = signed): ReactNode {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const open of text.matchAll(/<(sub|sup|i|u)>/g)) {
    const name = open[1];
    if (!name || open.index < start) continue;
    const from = open.index + open[0].length;
    let depth = 1;
    for (const tag of text.slice(from).matchAll(new RegExp(`<(/?)${name}>`, 'g'))) {
      depth += tag[1] ? -1 : 1;
      if (depth) continue;
      const to = from + tag.index;
      parts.push(
        plain(text.slice(start, open.index)),
        createElement(
          name,
          {
            key: open.index,
            // Without this 10<sup>3</sup> is read as 103.
            ...(name === 'sup' && {
              role: 'math',
              'aria-label': raisedText('<sup>' + text.slice(from, to).replace(/\*/g, '')),
            }),
          },
          styled(text.slice(from, to))
        )
      );
      start = to + tag[0].length;
      break;
    }
  }
  return start ? [...parts, plain(text.slice(start))] : plain(text);
}

// A line can end after a hyphen, which would leave the minus of -x behind. A word joiner would keep
// them together too, but it is copied along, and then tar -xf does not run.
// The arrow of S -> NP would break in two the same way, and so would a blank made of hyphens and the
// range 6-7.
function signed(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of text.matchAll(
    /(?<=[\s([{,=<≤≥])-(?:\p{L}+|[(√∞])|-+>|(?<!-)-{3,24}(?!-)|(?<![\w.-])\d{1,2}-\d{1,2}(?![\w-]|\.\d)/gu
  )) {
    parts.push(
      text.slice(start, match.index),
      <span key={match.index} className="m">
        {match[0]}
      </span>
    );
    start = match.index + match[0].length;
  }
  return start ? [...parts, text.slice(start)] : text;
}

const asWritten = (text: string) => marked(text, part => part);

// Some questions carry Markdown. In f**2 + d**2, int *a and *NOTE* the stars are part of the question.
// The bold half of con**sent** is the stressed one.
function styled(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of text.matchAll(
    /(?<![\w*)\]%])\*\*(?=[^\s*])((?:[^*]|\*(?!\*))*?[^\s*])\*\*(?![\w*%])|(?<=[a-z]{2})\*\*([a-z]{2,})\*\*(?!\w)|(?<![\w*])\*\*([A-Za-z]{2,})\*\*(?=[a-z]{2})|(?<=^|[\s(])`([^`\n]+)`(?![\w`])|(?<=^|[\s([{])\*(?![A-Z]{3,}\*)([A-Za-z](?:[^*\n]*[^\s*])?)\*(?=$|[\s.,;:?!()\]}<'’])|(?<![\w~])~~(?=[^\s~])([^~\n]*[^\s~])~~(?![\w~])/g
  )) {
    const [whole, phrase, end, beginning, code, italic = '', struck] = match;
    const bold = phrase ?? end ?? beginning;
    // In int *a = (int*) x the stars are pointers.
    if (italic.split('(').length !== italic.split(')').length) continue;
    parts.push(
      marked(text.slice(start, match.index)),
      createElement(
        bold ? 'b' : code ? 'code' : struck ? 's' : 'i',
        { key: 'm' + match.index, ...(code && { translate: 'no' }) },
        code ?? marked(bold ?? struck ?? italic)
      )
    );
    start = match.index + whole.length;
  }
  return start ? [...parts, marked(text.slice(start))] : marked(text);
}

// In n + _{1}^{2}H the numbers belong to the H. TeX would hang them on the plus.
function isotopes(source: string) {
  return source.replace(/(\\to|\\(?:right|left|longright)arrow|[+=])\s+(?=[_^])/g, '$1 {}');
}

function mathml(source: string) {
  return signs(
    renderToString(isotopes(source.replace(/<sup>([^<]*)<\/sup>/g, '^{$1}')), {
      output: 'mathml',
      trust: false,
      throwOnError: true,
      strict: 'error',
      maxExpand: 500,
      maxSize: 20,
    })
  );
}

function named(math: string) {
  const label = sayMath(math).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return portable(math)
    .replace(/<annotation[\s\S]*?<\/annotation>/g, '')
    .replace(/<\/?semantics>/g, '')
    .replace(/^<span class="katex">([\s\S]*)<\/span>$/, '$1')
    .replace(' xmlns="http://www.w3.org/1998/Math/MathML"', '')
    .replace('<math', () => '<math aria-label="' + label + '"');
}

const relation =
  /[=<>]|\\(?:[lg]eq?|[lg]eqslant|[lg]t|neq?|approx|equiv|sim(?:eq)?|cong|propto|in|to|[rR]ightarrow)(?![A-Za-z])/;
// These act on everything that follows them or on both sides of them.
const reaching =
  /\\(?:over|atop|choose|color|rm|bf|it|sf|tt|cal|(?:display|text|script)style)(?![A-Za-z])/;
const token =
  /\\(left|right)(?![A-Za-z])\s*(?:\\[A-Za-z]+|\\?.)|\\(begin|end)(?![A-Za-z])|\\([{}])|\\(?:[A-Za-z]+|.)|[{}()[\],;<>+-]|:?=/g;

/** The equations of a list such as a = 1, b = 2. In 1,000 or x = 1, 2 or f(a = 1, b) no comma ends one. */
function equations(source: string) {
  const list: string[] = [];
  let depth = 0;
  let start = 0;
  let last: number | undefined;
  const cut = (end: number) => {
    if (
      last === undefined ||
      !relation.test(source.slice(start, last)) ||
      !relation.test(source.slice(last, end))
    )
      return;
    list.push(source.slice(start, last));
    start = last;
  };
  for (const match of source.matchAll(token)) {
    const sign = match[1] ?? match[2] ?? match[3] ?? match[0];
    if (/^(?:left|begin|[{([])$/.test(sign)) depth++;
    else if (/^(?:right|end|[})\]])$/.test(sign)) depth--;
    else if (depth === 0 && /^[,;]$/.test(match[0])) {
      cut(match.index);
      last = match.index + 1;
    }
    if (depth < 0) return [];
  }
  cut(source.length);
  return depth || reaching.test(source) ? [] : [...list, source.slice(start)];
}

const joint =
  /^(?:[+-]|:=|\\(?:pm|mp|wedge|vee|land|lor|cup|cap|su[bp]set(?:n?eq)?|notin|oplus|implies|iff|rightleftharpoons|x?(?:long)?(?:left|right|leftright)arrow))$/i;
// After one of these a + or a - is a sign, and a second = or > is part of the first.
const signNext =
  /(?:^|[=<>+\-*/,;:^_&|]|\\(?:\{|not|pm|mp|times|cdot|div|wedge|vee|land|lor|cup|cap|su[bp]set(?:n?eq)?|notin|oplus|implies|iff|[lg]eq?|[lg]eqslant|[lg]t|neq?|approx|equiv|sim(?:eq)?|cong|propto|in|to|[rR]ightarrow))\s*$/;

// What stands before the second bracket of (a)(b), (a)^2(b) and (a)/(b).
const factor = /[)\]](?:\^(?:\{[^{}]*\}|\w))?(\s*\/?\s*)$/;
// Here a sign has nothing after it, or something that belongs to it, as in <= and =^{2}.
const unfinished = /^\s*(?:$|[=<>^_]|\\(?:no)?limits(?![A-Za-z]))/;

const joining = (sign: string) => joint.test(sign) || relation.test(sign);
// A last resort, and never inside a number such as 3 × 10^8.
const multiplying = (sign: string, next: string) =>
  /^\\(?:times|cdot)$/.test(sign) && !/^\s*\d/.test(next);
const joints = [joining, multiplying];

/**
 * One formula cut before each =, + and -, after each comma, and between two brackets as in (a)(b)
 * and (a)/(b), where these stand outside all other brackets. The first = stays with its left side, or
 * A = (1, 2) B = (3, 4) could end its line after the B and read as a product.
 */
function terms(source: string, joins: (sign: string, next: string) => boolean = joining) {
  const list: string[] = [];
  let depth = 0;
  let start = 0;
  // The empty group keeps the room on both sides of a sign, unless it starts the next number of a row.
  let lead = '';
  const split = (at: number, next: string) => {
    list.push(lead + source.slice(start, at));
    start = at;
    lead = next;
  };
  for (const match of source.matchAll(token)) {
    // The braces of a set are no bracket here, so that a line can end after one of its members.
    const sign = match[1] ?? match[2] ?? match[0];
    if (/^(?:left|begin|[{([])$/.test(sign)) {
      const between = factor.exec(source.slice(start, match.index))?.[1];
      if (depth === 0 && between !== undefined && /[([]$/.test(match[0]))
        split(match.index - between.length, '');
      depth++;
    } else if (/^(?:right|end|[})\]])$/.test(sign)) depth--;
    else if (depth === 0) {
      const comma = /^[,;]$/.test(sign);
      const cut = match.index + (comma ? 1 : 0);
      const end = match.index + sign.length;
      if (
        comma
          ? /^(?:\d|\s*$)/.test(source.slice(cut))
          : !joins(sign, source.slice(end)) || signNext.test(source.slice(start, cut))
      )
        continue;
      if (start === 0 && relation.test(sign) && !unfinished.test(source.slice(end))) {
        list.push(source.slice(0, end) + '{}');
        start = end;
      } else
        split(cut, comma || /\\(?:q?quad|\s)\s*[+-]$/.test(source.slice(0, cut + 1)) ? '' : '{}');
    }
    if (depth < 0) return [source];
  }
  return depth || reaching.test(source) ? [source] : [...list, lead + source.slice(start)];
}

// A formula never wraps, so a long list of equations is drawn as one formula for each. One that a
// phone still has no room for is drawn in pieces, which a line may end between. Otherwise the end
// is out of sight, and that is often all that tells two options apart.
function separated(text: string) {
  return text.replace(formula, (whole: string, _, source: string | undefined) => {
    if (!source) return whole;
    const list = equations(source);
    if (list.length < 2 && !joints.some(joins => terms(source, joins).length > 1)) return whole;
    try {
      if (width(mathml(source)) === 'math') return whole;
      return (list.length < 2 ? [source] : list)
        .map(part => part.replace(/^(?:\s|\\[,;: ]|\\q?quad(?![A-Za-z]))+/, ''))
        .map(part => {
          const pieces = joints.reduce(
            (list, joins) =>
              list.flatMap(piece => (room(mathml(piece)) > 22 ? terms(piece, joins) : [piece])),
            [part]
          );
          pieces.forEach(mathml);
          return '$' + pieces.join('$$') + '$';
        })
        .join(' ');
    } catch {
      return whole;
    }
  });
}

// Browsers break a line on either side of a formula, even before a full stop or between the K, the 2
// and the O of K$_2$O. What touches a formula goes in its box, with the minus of -j$\omega$.
const joinedBefore = /(?:(?<![^\s([{,=<≤≥])-)?[\p{L}\p{M}\p{N}()[\]“‘]*$/u;
const joinedAfter = /^[\p{L}\p{M}\p{N}.,;:?!)\]’”%।॥]*(?:[-–](?=\p{L}))?/u;

// The parts between formulas are read on their own, so stars around a formula would never pair up.
// Those of x**y and int **p touch a letter or a space on the side that a bold phrase does not.
const boldFormula = /(?<![\w*)\]])\*\*(?=[^\s*])([^*\n]*\$[^*\n]*[^\s*])\*\*(?![\w*])/g;

function inline(written: string, plain = styled) {
  const text = separated(plain === styled ? written.replace(boldFormula, '$1') : written);
  const parts: ReactNode[] = [];
  let start = 0;
  let box: { key: number; html: string; drawn: string } | undefined;
  const close = () => {
    if (!box) return;
    parts.push(
      <span
        key={box.key}
        className={width(box.drawn)}
        translate="no"
        dangerouslySetInnerHTML={{ __html: box.html }}
      />
    );
    box = undefined;
  };
  for (const match of text.matchAll(formula)) {
    const source = match[2];
    let end = match.index + match[0].length;
    let before = '';
    let after = '';
    if (source) {
      before = joinedBefore.exec(text.slice(start, match.index))?.[0] ?? '';
      after = joinedAfter.exec(text.slice(end))?.[0] ?? '';
      end += after.length;
    }
    // The 3 of K$_2$CO$_3$ hangs on the O, which is in the box already.
    if (start < match.index || !/^[_^]/.test(source ?? '')) {
      // Firefox ends no line between two formulas that touch.
      const touching = box && start === match.index;
      close();
      if (touching) parts.push(<wbr key={'wbr' + match.index} />);
    }
    if (start < match.index - before.length)
      parts.push(plain(text.slice(start, match.index - before.length)));
    if (!source) parts.push('$');
    else {
      try {
        const math = mathml(source);
        box ??= { key: match.index, html: '', drawn: '' };
        box.html += before + named(math) + after;
        box.drawn += (math.split('<annotation')[0] ?? '') + before + after;
      } catch {
        close();
        parts.push(before + match[0] + after);
      }
    }
    start = end;
  }
  close();
  if (!start) return plain(text);
  parts.push(plain(text.slice(start)));
  return parts;
}

/** About how many characters a cell shows. The source of a formula is several times as long. */
function shown(cell: string) {
  return untagged(cell).replace(formula, (_, __, source: string | undefined) =>
    source ? source.replace(/\\[A-Za-z]+/g, '-').replace(/[{}_^\s]/g, '') : '$'
  ).length;
}

function cells(row: string[], tag: 'td' | 'th') {
  return row.map((cell, i) =>
    createElement(tag, { key: i, className: shown(cell) > 16 ? 'wraps' : undefined }, inline(cell))
  );
}

export function courseText(text: string): ReactNode {
  if (!/[\r\n]/.test(text)) return inline(text);
  return textBlocks(text).map((block, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {block.type === 'line' ? (
        inline(block.text)
      ) : block.type === 'code' ? (
        <pre translate="no">{inline(block.text, asWritten)}</pre>
      ) : (
        <div className="overflow-x-auto">
          <table>
            {block.header && (
              <thead>
                <tr>{cells(block.header, 'th')}</tr>
              </thead>
            )}
            <tbody>
              {block.rows.map((row, j) => (
                <tr key={j}>{cells(row, 'td')}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Fragment>
  ));
}

function image(figure: Figure, eager = false, priority = false, again = false) {
  return (
    <img
      key={figure.key}
      className={again ? 'again' : undefined}
      src={'/' + figure.key}
      width={figure.width}
      height={figure.height}
      alt={figure.alt}
      loading={eager ? undefined : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : undefined}
    />
  );
}

export function presentQuestion(
  input: Question & Pick<QuestionView, 'version' | 'was'>,
  eager = false,
  /** The pictures of the questions before this one. Paper shows them small the next time. */
  printed = new Set<string>()
): QuestionView {
  const { version, was } = input;
  const question = {
    ...inOrder(tidy(input)),
    ...(version !== undefined && { version }),
    ...(was && { was }),
  };
  const prompt = courseText(question.text);
  const remark = question.note ? courseText(question.note) : null;
  const noteWords = question.note ? words(question.note) : '';
  const lang = language(question);
  const content = question.figures?.length ? (
    <>
      {prompt}
      {question.figures
        .filter((figure, i, all) => all.findIndex(({ key }) => key === figure.key) === i)
        .map((figure, i) => {
          const again = printed.has(figure.key);
          printed.add(figure.key);
          return image(figure, eager, eager && i === 0, again);
        })}
    </>
  ) : (
    prompt
  );
  if (question.kind === 'text')
    return {
      ...question,
      content,
      choices: [],
      solution: courseText(answerText(question)),
      right: '',
      remark,
      noteWords,
      lang,
    };
  const choices = question.options.map(option =>
    option.figure ? (
      <>
        {courseText(option.text)}
        {image(option.figure, eager)}
      </>
    ) : (
      courseText(option.text)
    )
  );
  const right = question.options
    .filter(o => question.answers.includes(o.label))
    .map(o => o.label + ' ' + words(o.text || o.figure?.alt || ''))
    .join(question.multiple ? ' and ' : ' or ');
  return { ...question, content, choices, solution: null, right, remark, noteWords, lang };
}

function words(text: string) {
  return raisedText(
    text.replace(formula, (whole: string, _, source: string | undefined, at: number) => {
      if (!source) return '$';
      try {
        // Without a space the m$^{-3}$ of a density is read as msuperscript.
        const before = /[\p{L}\p{N}]$/u.test(text.slice(0, at)) ? ' ' : '';
        const after = /^[\p{L}\p{N}]/u.test(text.slice(at + whole.length)) ? ' ' : '';
        return before + sayMath(mathml(source)) + after;
      } catch {
        return whole.replace(/[$\\]/g, '');
      }
    })
  );
}

/** What "Both a and b" stands for. The other options are not read aloud. */
function meant(question: Question) {
  if (question.kind === 'text') return '';
  const isRight = (o: { label: string }) => question.answers.includes(o.label);
  const named = question.options.filter(isRight).flatMap(o => namedOptions(question, o));
  const others = new Set(named.filter(o => !isRight(o)).map(o => o.text || o.figure?.alt));
  return others.size ? ': ' + [...others].join(', ') : '';
}

/** Tables without their bars and rules, and a line to fill in as one word. */
function aloud(text: string) {
  return textBlocks(text)
    .map(block =>
      block.type === 'table'
        ? [block.header ?? [], ...block.rows]
            .map(row => row.filter(Boolean).join(', '))
            .filter(Boolean)
            .join('; ')
            .concat('.')
        : block.text
    )
    .join('\n')
    .replace(/_{3,}/g, ' blank ');
}

/** A question and its answer as one line to read aloud. */
export function spoken(question: Question) {
  return {
    number: question.number,
    lang: language(question),
    text: words(aloud(question.text) + '. Answer: ' + answerText(question) + meant(question)),
  };
}
