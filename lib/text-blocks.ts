/** $x$, or $$x$$ for one on a line of its own. */
export const formula = /\\\$|(\$\$?)((?:\\.|[^$\\])+)\1/g;

export type Block =
  | { type: 'line'; text: string }
  | { type: 'code'; text: string }
  | { type: 'table'; header: string[] | null; rows: string[][] };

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

// Lines that only a program has.
const program = [
  /^\s*#\s*(?:include|define|ifdef|ifndef|endif|pragma)\b/,
  /^\s*(?:public|private|protected|static|final|virtual|inline|typedef|struct|class|enum|namespace|template)\b.*[;{(]/,
  /^\s*(?:unsigned |const )?(?:int|void|char|float|double|long|short|bool|boolean|String|auto)\b[\w\s*&<>[\]]*(?:[=(;,]|$)/,
  /^\s*(?:for|while|if|switch|printf|scanf|cout|cin)\s*(?:\(|<<|>>).*[;{)]/,
  /^\s*(?:for|while)\s+[\w=,\s]+\{\s*$/,
  /^\s*(?:def \w+\(|class \w+(?:\([^)]*\))?:|(?:for|while|if|elif) .*:\s*(?:#.*)?$|with .+ as \w+:\s*(?:#.*)?$)/,
  /^\s*(?:using namespace \w|import [\w.*]+(?: as \w+)?;?\s*$|from [\w.]+ import |module \w+\s*\(|library\(\w+\)\s*$)/,
  /^\s*print\s*\(/,
  /^\s*[\w.]+\s*<-\s*(?!.*\?\s*$)(?!.*\band\s*$)\S/,
  /^\s*(?:wire|reg|assign)\b.*;\s*$/,
  /^\s*template\s*<.*>/,
  // main() {
  /^\s*(?:\w+\s+)?\w+\s*\([^()]*\)\s*\{\s*$/,
  // MOV A, #45H
  /^\s*(?:\w+:\s*)?(?!Select|From)[A-Z][A-Za-z]{1,5}\s+[#@[]?[\w.]+\]?(?:\(\w+\))?\s*,\s*[#@[(]?-?[\w.]+[\])]?(?:\(\w+\))?(?:\s*,\s*#?[\w.]+)?\s*(?:;.*)?$/,
];
/** x = [1, 2]; or close(1); Two in a row are a program, one may be a quantity. */
const ended =
  /^\s*(?:(?:[\w.]+(?:\([^()]*\)|\[[^\]]*\])?|\[[^\]]*\])\s*[-+*/]?=(?!=)[^$]*|[\w.]+(?:\s+\w+)?\([^$]*\)\s*);\s*(?:(?:%|\/\/|#).*)?$/;
// Lines that belong to a program when one is around them.
const statement = [
  /[;{]\s*(?:(?:\/\/|\/\*|#).*)?$/,
  /^\s*(?:\/\/|\}|\{)/,
  /^\s*(?:else|do|try|begin|end|endmodule|public|private|protected)\s*:?\s*$/,
  /^\s*(?:return|print|import|from|elif|else if|except|finally)\b/,
  /^\s*[\w.[\]'"]+(?:\s*,\s*[\w.[\]'"]+)*\s*[-+*/]?=(?!=)/,
  /^\s*['"][^'"]+['"]\s*:/,
  /^\s*[\w.]+\s*<-/,
  /^\s*[\w.]+\(.*\)\s*$/,
  // Comments and loops of MATLAB, and instructions with one operand or none.
  /^\s*%/,
  /^\s*for\s+\w+\s*=\s*[\w.]+:[\w.:()-]+\s*;?\s*$/,
  /^\s*(?:\w+:\s*)?[A-Z]{2,5}(?:\s+[#@]?[\w.]+)?\s*$/,
  /^\s*(?:MOV|ADD|SUB|MUL|DIV|LEA|LD|ST)\s+[A-Z]\w*[\s,][^.?]*,[^.?,]+$/,
  /^\s*(?:(?:figure|disp|plot|title) ?\(.*\)|(?:hold|grid) (?:on|off)|clc|clear(?: all)?|close all|end|global [A-Za-z]\w*|function \w+ = \w+\(.*\)|if [^.?]*[=~<>]=[^.?]*)\s*(?:%.*)?$/,
  // A line to fill in, as in ______ //LINE-1
  /^\s*_{4,}\s*\/\//,
];
/** class Demo<T>, when its { is on the next line. */
const declaration =
  /^\s*(?:(?:public|private|protected|abstract|final|static|typedef)\s+)*(?:class|interface|struct|union|enum)(?:\s+\w+(?:\s*<.*>)?)?(?:\s*(?:extends|implements|:)\s.*)?\s*$/;
const indented = /^(?: {2,}|\t)\s*\S/;
const pseudocode =
  /^\s*(?:if|else(?:\s+if)?|elif|for|while|repeat|do|switch|case|try|catch|function|procedure|def)\b/i;

const sqlStart =
  /^\s*(?:CREATE\s+(?:TABLE|VIEW|INDEX)|ALTER\s+TABLE|DROP\s+(?:TABLE|VIEW)|INSERT\s+INTO|DELETE\s+FROM|EXEC\s+SQL)\b/i;
const sqlClause =
  /^\s*(?:\(?\s*SELECT|FROM|WHERE|GROUP\s+BY|HAVING|ORDER\s+BY|VALUES|SET|MODIFY|UNION|INTERSECT|EXCEPT|(?:(?:LEFT|RIGHT|INNER|OUTER)\s+)?JOIN|DECLARE|END_EXEC|INTO)\b/i;

function sqlEnd(lines: string[], from: number) {
  const first = lines[from] ?? '';
  const second = lines[from + 1] ?? '';
  const starts =
    sqlStart.test(first) ||
    (/^\s*SELECT\b/i.test(first) && /^\s*FROM\b/i.test(second)) ||
    (/^\s*UPDATE\s+\w+\s*$/i.test(first) && /^\s*SET\b/i.test(second));
  if (!starts) return from;
  const inside = (i: number) => {
    const l = lines[i] ?? '';
    return (
      !/[.?]\s*$/.test(l) &&
      (sqlStart.test(l) ||
        sqlClause.test(l) ||
        indented.test(l) ||
        /^\s*\(/.test(l) ||
        /[,;)]\s*$/.test(l))
    );
  };
  let end = from + 1;
  for (let i = from + 1; i < lines.length; i++) {
    if (inside(i)) end = i + 1;
    else if (
      i > end ||
      !(
        lines[i]?.trim() === '' &&
        (sqlStart.test(lines[i + 1] ?? '') ||
          (/^\s*SELECT\b/i.test(lines[i + 1] ?? '') && /^\s*FROM\b/i.test(lines[i + 2] ?? '')))
      )
    )
      break;
  }
  return end > from + 1 ? end : from;
}

/** One odd line may stand inside a program, but not a sentence such as "Consider these calls:". */
const sentence = /^[A-Z][a-z]* (?=(?:\S+ ){3}).*[a-z][.:?]\s*$/;

function codeEnd(lines: string[], from: number) {
  const line = (i: number) => (lines[i] ?? '').replace(/^\d+(?:: ?|[.)] +| (?=\w+ *=))/, '');
  const sure = (i: number) =>
    program.some(p => p.test(line(i))) ||
    (ended.test(line(i)) && ended.test(line(i + 1))) ||
    (pseudocode.test(line(i)) && !/[.?]\s*$/.test(line(i)) && indented.test(line(i + 1)));
  const likely = (i: number) => statement.some(p => p.test(line(i)));
  const inside = (i: number) =>
    sure(i) ||
    indented.test(line(i)) ||
    likely(i) ||
    ((/\)\s*$/.test(line(i)) || declaration.test(line(i))) && /^\s*\{\s*$/.test(line(i + 1)));
  const starts =
    sure(from) || (indented.test(line(from)) ? likely(from) && sure(from + 1) : inside(from));
  if (!starts) return from;
  // Programs often have more than one empty line between their parts.
  const resumes = (i: number) => {
    const next = lines.findIndex((l, j) => j > i && l.trim());
    return next > i && inside(next);
  };
  let end = from;
  let known = false;
  let count = 0;
  let depth = 0;
  for (let i = from; i < lines.length; i++) {
    const body = depth > 0 && lines.slice(i).some(l => /^\s*\}/.test(l));
    if (inside(i) || body || (i > from && /\}\s*$/.test(line(i)))) {
      known ||= sure(i);
      count++;
      depth += line(i).split('{').length - line(i).split('}').length;
      end = i + 1;
    } else if (line(i).trim() ? i > end || sentence.test(line(i)) || !inside(i + 1) : !resumes(i))
      break;
  }
  return known && count > 1 ? end : from;
}

function pipeCells(line: string) {
  return splitOutsideMath(line.trim().replace(/^\||(?<!\\)\|$/g, ''), /(?<!\\)\|/g).map(cell =>
    cell.trim().replaceAll('\\|', '|')
  );
}

/** The cells of a row, or none when the bars belong to |x|, to a norm or to a grammar such as A → a | b. */
function spacedCells(line: string) {
  const plain = line.replace(formula, '');
  const mathematical = /→|->|::=|\|\||[^\s|]\|[^\s|]|(?:^|\s)\|[^\s|]+\|(?:\s|$)/.test(plain);
  return mathematical ? [] : pipeCells(line);
}

const marker = /^\(?(\w+)[.):]/;
const following = [
  ['1', '2'],
  ['a', 'b'],
  ['i', 'ii'],
  ['p', 'q'],
];
/** Lists to match have no header, but Markdown makes one of their first row: 1. above 2. */
function startsList(first = '', second = '') {
  const one = marker.exec(first)?.[1]?.toLowerCase();
  const two = marker.exec(second)?.[1]?.toLowerCase();
  return following.some(([a, b]) => one === a && two === b);
}
/** So has a list of quantities: Climb 0.985, Landing 0.995. */
function startsQuantities(header: string[], rows: string[][]) {
  return (
    header.length === 2 &&
    rows.length > 1 &&
    [header, ...rows.slice(0, 2)].every(
      ([name = '', value = '']) => /^[-−$]*\d/.test(value) && !/^[-−$]*[\d(]/.test(name)
    )
  );
}

/** A matrix has no header either. Numbers after an empty first cell do head their columns. */
function isData([first = '', ...rest]: string[]) {
  const number = /^\$?[-−+]?[\d.,]+%?\$?$/;
  return number.test(first) && rest.every(cell => !cell || number.test(cell));
}

/** A table without the rule under its header, whose first cell may be missing or doubled. */
function plainTable(lines: string[], from: number) {
  const header = spacedCells(lines[from] ?? '');
  const columns = spacedCells(lines[from + 1] ?? '').length;
  if (header.length === 2 && columns === 2) {
    const rows = rowsFrom(lines, from + 1, 2, spacedCells);
    const all = [header, ...rows];
    if (rows.length < 2 || all.some(row => row.some(cell => !cell || /[{}]/.test(cell))))
      return null;
    return { header, rows };
  }
  if (header.length < 3 || columns < 3) return null;
  if (header.length === columns - 1) header.unshift('');
  else if (header.length === columns + 1 && !header[0]) header.shift();
  if (header.length !== columns) return null;
  return { header, rows: rowsFrom(lines, from + 1, columns, spacedCells) };
}

function tabCells(line: string) {
  return line
    .trimEnd()
    .split(/ *\t+ */)
    .map(cell => cell.trim());
}

function rowsFrom(lines: string[], from: number, columns: number, cells: typeof tabCells) {
  const rows: string[][] = [];
  for (let i = from; i < lines.length; i++) {
    const row = cells(lines[i] ?? '');
    if (row.length !== columns) break;
    rows.push(row);
  }
  return rows;
}

/** Splits text into lines, tables and programs. The code and tables of old scans are not marked. */
export function textBlocks(text: string): Block[] {
  // A question that quotes one which opens with a table or a program has "From question 5:" on its
  // first row.
  const apart = text.replace(/^(From question \d+:) (?=\||```)/, '$1\n');
  // A database prints its tables between lines such as +----+------+.
  const lines = splitOutsideMath(apart, /\r?\n/g).filter(
    line => !/^\+(?:-+\+)+$/.test(line.trim())
  );
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i] ?? '';
    const next = lines[i + 1] ?? '';
    if (/^\s*```[\w+#-]*\s*$/.test(line)) {
      const close = lines.findIndex((l, j) => j > i && /^\s*```\s*$/.test(l));
      if (close > i + 1) {
        blocks.push({ type: 'code', text: lines.slice(i + 1, close).join('\n') });
        i = close + 1;
        continue;
      }
    }
    if (line.includes('|') && next.includes('|') && /^[\s|:-]*-[\s|:-]*$/.test(next)) {
      const header = pipeCells(line);
      const rows = rowsFrom(lines, i + 2, header.length, l =>
        l.includes('|') ? pipeCells(l) : []
      );
      i += 2 + rows.length;
      const listed =
        startsList(header[0], rows[0]?.[0]) || startsQuantities(header, rows) || isData(header);
      if (listed) rows.unshift(header);
      blocks.push({
        type: 'table',
        header: !listed && header.some(Boolean) ? header : null,
        rows,
      });
      continue;
    }
    const plain = plainTable(lines, i);
    if (plain) {
      const { header, rows } = plain;
      blocks.push({
        type: 'table',
        ...(isData(header) ? { header: null, rows: [header, ...rows] } : plain),
      });
      i += 1 + plain.rows.length;
      continue;
    }
    const end = codeEnd(lines, i) > i ? codeEnd(lines, i) : sqlEnd(lines, i);
    if (end > i) {
      blocks.push({ type: 'code', text: lines.slice(i, end).join('\n') });
      i = end;
      continue;
    }
    if (line.includes('\t') && next.includes('\t')) {
      const first = tabCells(line);
      const columns = tabCells(next).length;
      const rows = rowsFrom(lines, i + 1, columns, tabCells);
      // A first row that is one cell short has nothing above the names on the left.
      const short = first.length === columns - 1 && rows.length > 1;
      if (first.length === columns || short) {
        rows.unshift(short ? ['', ...first] : first);
        blocks.push({ type: 'table', header: null, rows });
        i += rows.length;
        continue;
      }
    }
    blocks.push({ type: 'line', text: line });
    i++;
  }
  return blocks;
}
