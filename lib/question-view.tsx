import { createElement, type ReactNode } from 'react';
import { renderToString } from 'katex';
import type { Figure, Question } from './course-data';
import { answerText } from './quiz';

export type QuestionView = Question & {
  content: ReactNode;
  choices: ReactNode[];
  solution: ReactNode;
};

const formula = /\\\$|\$((?:\\.|[^$\\])+)\$/g;

function splitOutsideMath(text: string, separator: RegExp) {
  const parts: string[] = [];
  let start = 0;
  let plain = 0;
  function splitUntil(end: number) {
    for (const match of text.slice(plain, end).matchAll(separator)) {
      const index = plain + match.index;
      parts.push(text.slice(start, index));
      start = index + match[0].length;
    }
  }
  for (const match of text.matchAll(formula)) {
    splitUntil(match.index);
    plain = match.index + match[0].length;
  }
  splitUntil(text.length);
  parts.push(text.slice(start));
  return parts;
}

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

function inline(text: string) {
  const parts: ReactNode[] = [];
  let start = 0;
  for (const match of text.matchAll(formula)) {
    parts.push(marked(text.slice(start, match.index)));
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
  if (!start) return marked(text);
  parts.push(marked(text.slice(start)));
  return parts;
}

function cells(line: string) {
  return splitOutsideMath(line.trim().replace(/^\||(?<!\\)\|$/g, ''), /(?<!\\)\|/g).map(cell =>
    cell.trim().replaceAll('\\|', '|')
  );
}

export function courseText(text: string): ReactNode {
  if (!/[\r\n]/.test(text)) return inline(text);
  const lines = splitOutsideMath(text, /\r?\n/g);
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    const separator = lines[i + 1];
    if (i) blocks.push(<br key={'br' + i} />);
    if (line.includes('|') && separator?.includes('|')) {
      const header = cells(line);
      const rule = cells(separator);
      if (rule.length === header.length && rule.every(cell => /^:?-+:?$/.test(cell))) {
        const rows: string[][] = [];
        i++;
        while (lines[i + 1]?.includes('|')) {
          const row = cells(lines[i + 1] ?? '');
          if (row.length !== header.length) break;
          rows.push(row);
          i++;
        }
        blocks.push(
          <div className="overflow-x-auto" key={i}>
            <table>
              <thead>
                <tr>
                  {header.map((cell, j) => (
                    <th key={j}>{inline(cell)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, k) => (
                  <tr key={k}>
                    {row.map((cell, j) => (
                      <td key={j}>{inline(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
    }
    blocks.push(inline(line));
  }
  return blocks;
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
