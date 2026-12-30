import { createElement, Fragment, type ReactNode } from 'react';
import { renderToString } from 'katex';
import type { Figure, Question } from './course-data';
import { answerText } from './quiz';
import { formula, textBlocks } from './text-blocks';

export type QuestionView = Question & {
  content: ReactNode;
  choices: ReactNode[];
  solution: ReactNode;
};

// Browsers space a minus as subtraction unless it starts a row. After an opening bracket, a
// comma or a relation it is a sign.
function signs(math: string) {
  return math.replace(
    /(<mo[^>]*>(?:[[({=,|<>≤≥≠≈∈⊂⊆∪∩→⇒:]|&lt;|&gt;)<\/mo>(?:<mspace[^>]*>(?:<\/mspace>)?)?)<mo>([−+±])<\/mo>/g,
    '$1<mo form="prefix">$2</mo>'
  );
}

// A formula never wraps, so one that may not fit gets a box to scroll in. The count is close to
// twice the width in ems: a cell of a matrix and a sign such as = take more room than a letter.
function width(math: string) {
  const drawn = math.replace(/<annotation[\s\S]*?<\/annotation>/g, '');
  const symbols = drawn.replace(/<[^>]*>|\s/g, '').replace(/&[^;]+;/g, '.').length;
  const cells = drawn.match(/<mtd/g)?.length ?? 0;
  const spaced = drawn.match(/<mo[^>]*>(?:[=+−×→↔⇒↦≤≥∈,]|&lt;|&gt;)<\/mo>|<mspace/g)?.length ?? 0;
  const room = symbols + cells * 1.7 + spaced * 0.9;
  return room > 29 ? 'math wide' : room > 15 ? 'math long' : 'math';
}

// The April 2025 questions write x₁ as x<sub>1</sub>, sometimes one inside another.
// Any other tag, or one that is never closed, is part of the question and shows as written.
function marked(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const open of text.matchAll(/<(sub|sup|i)>/g)) {
    const name = open[1];
    if (!name || open.index < start) continue;
    const from = open.index + open[0].length;
    let depth = 1;
    for (const tag of text.slice(from).matchAll(new RegExp(`<(/?)${name}>`, 'g'))) {
      depth += tag[1] ? -1 : 1;
      if (depth) continue;
      const to = from + tag.index;
      parts.push(
        text.slice(start, open.index),
        createElement(name, { key: open.index }, marked(text.slice(from, to)))
      );
      start = to + tag[0].length;
      break;
    }
  }
  return start ? [...parts, text.slice(start)] : text;
}

// Some questions carry Markdown. In f**2 + d**2 the stars are part of the question.
function styled(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of text.matchAll(
    /(?<![\w*)\]])\*\*(?=[^\s*])((?:[^*]|\*(?!\*))*?[^\s*])\*\*(?![\w*])|(?<=^|[\s(])`([^`\n]+)`(?![\w`])/g
  )) {
    const [whole, bold, code] = match;
    parts.push(
      marked(text.slice(start, match.index)),
      createElement(bold ? 'b' : 'code', { key: 'm' + match.index }, bold ? marked(bold) : code)
    );
    start = match.index + whole.length;
  }
  return start ? [...parts, marked(text.slice(start))] : marked(text);
}

function inline(text: string, plain = styled) {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of text.matchAll(formula)) {
    parts.push(plain(text.slice(start, match.index)));
    const source = match[1];
    if (!source) parts.push('$');
    else {
      try {
        const math = signs(
          renderToString(source, {
            output: 'mathml',
            trust: false,
            throwOnError: true,
            strict: 'error',
            maxExpand: 500,
            maxSize: 20,
          })
        );
        parts.push(
          <span
            key={match.index}
            className={width(math)}
            role="math"
            aria-label={source}
            dangerouslySetInnerHTML={{ __html: math }}
          />
        );
      } catch {
        parts.push(match[0]);
      }
    }
    start = match.index + match[0].length;
  }
  if (!start) return plain(text);
  parts.push(plain(text.slice(start)));
  return parts;
}

function cells(row: string[], tag: 'td' | 'th') {
  return row.map((cell, i) => createElement(tag, { key: i }, inline(cell)));
}

export function courseText(text: string): ReactNode {
  if (!/[\r\n]/.test(text)) return inline(text);
  return textBlocks(text).map((block, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {block.type === 'line' ? (
        inline(block.text)
      ) : block.type === 'code' ? (
        <pre>{inline(block.text, marked)}</pre>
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

function image(figure: Figure) {
  return (
    <img
      key={figure.key}
      src={'/' + figure.key}
      width={figure.width}
      height={figure.height}
      alt={figure.alt}
      loading="lazy"
    />
  );
}

function questionPrompt(question: Question) {
  if (question.kind !== 'choice') return question.text;
  // Some scans repeat the entire choice list at the end of the prompt.
  const lines = question.text.trimEnd().split(/\r?\n/);
  const start = lines.length - question.options.length;
  if (
    start > 0 &&
    question.options.every((o, i) => o.text.trim() && lines[start + i]?.trim() === o.text.trim())
  ) {
    return lines.slice(0, start).join('\n').trimEnd() || question.text;
  }
  return question.text;
}

export function presentQuestion(input: Question): QuestionView {
  const question = { ...input, text: questionPrompt(input) };
  const prompt = courseText(question.text);
  const content = question.figures?.length ? (
    <>
      {prompt}
      {question.figures.map(image)}
    </>
  ) : (
    prompt
  );
  if (question.kind === 'text')
    return { ...question, content, choices: [], solution: courseText(answerText(question)) };
  const choices = question.options.map(option =>
    option.figure ? (
      <>
        {courseText(option.text)}
        {image(option.figure)}
      </>
    ) : (
      courseText(option.text)
    )
  );
  const solution = question.options.map((option, i) =>
    question.answers.includes(option.label) ? (
      <div key={option.label}>
        {option.label}. {choices[i]}
      </div>
    ) : null
  );
  return { ...question, content, choices, solution };
}
