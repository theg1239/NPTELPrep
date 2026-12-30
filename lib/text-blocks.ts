export const formula = /\\\$|\$((?:\\.|[^$\\])+)\$/g;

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
  /^\s*(?:def \w+\(|(?:for|while|if|elif) .*:\s*(?:#.*)?$)/,
  /^\s*(?:using namespace \w|import [\w.*]+;?\s*$|from \w+ import |module \w+\s*\()/,
];
// Lines that belong to a program when one is around them.
const statement = [
  /[;{]\s*(?:(?:\/\/|\/\*|#).*)?$/,
  /^\s*(?:\/\/|\}|\{)/,
  /^\s*(?:else|do|try|begin|end|endmodule|public|private|protected)\s*:?\s*$/,
  /^\s*(?:return|print|import|elif|else if|except|finally)\b/,
  /^\s*[\w.[\]]+\s*[-+*/]?=(?!=)/,
  /^\s*[\w.]+\(.*\)\s*$/,
];
const indented = /^(?: {2,}|\t)\s*\S/;

function codeEnd(lines: string[], from: number) {
  const line = (i: number) => (lines[i] ?? '').replace(/^\d+: ?/, '');
  const sure = (i: number) => program.some(p => p.test(line(i)));
  const inside = (i: number) =>
    sure(i) || indented.test(line(i)) || statement.some(p => p.test(line(i)));
  if (!inside(from) || (indented.test(line(from)) && !sure(from))) return from;
  let end = from;
  let known = false;
  let count = 0;
  for (let i = from; i < lines.length; i++) {
    if (inside(i) || (i > from && /\}\s*$/.test(line(i)))) {
      known ||= sure(i);
      count++;
      end = i + 1;
    } else if (i > end || !inside(i + 1)) break;
  }
  return known && count > 1 ? end : from;
}

function pipeCells(line: string) {
  return splitOutsideMath(line.trim().replace(/^\||(?<!\\)\|$/g, ''), /(?<!\\)\|/g).map(cell =>
    cell.trim().replaceAll('\\|', '|')
  );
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
  const lines = splitOutsideMath(text, /\r?\n/g);
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i] ?? '';
    const next = lines[i + 1] ?? '';
    if (line.includes('|') && next.includes('|') && /^[\s|:-]*-[\s|:-]*$/.test(next)) {
      const header = pipeCells(line);
      const rows = rowsFrom(lines, i + 2, header.length, pipeCells);
      blocks.push({ type: 'table', header, rows });
      i += 2 + rows.length;
      continue;
    }
    const end = codeEnd(lines, i);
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
