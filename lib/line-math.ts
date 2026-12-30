import { characters, parse, plain, type Node } from './mathml';

// Every phone has these small characters. The other letters are missing from many fonts.
const raised = new Map(
  Array.from('0⁰1¹2²3³4⁴5⁵6⁶7⁷8⁸9⁹+⁺-⁻−⁻=⁼(⁽)⁾nⁿiⁱ'.matchAll(/(.)(.)/gu), pair)
);
const lowered = new Map(
  Array.from('0₀1₁2₂3₃4₄5₅6₆7₇8₈9₉+₊-₋−₋=₌(₍)₎iᵢ'.matchAll(/(.)(.)/gu), pair)
);
function pair([, from = '', to = '']: RegExpMatchArray) {
  return [from, to] as const;
}

const accents = new Map(
  Object.entries({
    '^': '\u0302',
    ˆ: '\u0302',
    '~': '\u0303',
    '˜': '\u0303',
    '∼': '\u0303',
    '¯': '\u0305',
    ˉ: '\u0305',
    '‾': '\u0305',
    '.': '\u0307',
    '˙': '\u0307',
    '..': '\u0308',
    '¨': '\u0308',
    '→': '\u20d7',
    '\u20d7': '\u20d7',
  })
);
const large = /^[∑∏∫∬∭∮⋃⋂]$/;
const spaced = /^[=≠≈≃≅∼≡∝<>≤≥≪≫×÷⋅·∈∉⊂⊆⊃⊇∪∩∧∨⊕⊗→⟶←↔⇔⇒⟹↦⇌∣]$|^(?:<<|>>|:=)$/;
const signs = /^[-+−±∓]$/;

/** How small raised and lowered text is written where there is only plain text: x², x_ab, x^(a+b). */
export function small(text: string, side: 'sub' | 'sup') {
  const inner = text.replace(/ ?([^\p{L}\p{N}]) ?/gu, '$1');
  if (!inner || /^[′″‴∘°†*∗]+$/.test(inner)) return inner.replace(/∘/g, '°');
  const letters = side === 'sup' ? raised : lowered;
  const written = Array.from(inner, char => letters.get(char));
  if (written.every(char => char !== undefined)) return written.join('');
  return (
    (side === 'sup' ? '^' : '_') +
    (/^(?:[\p{L}\p{N}]+|\([^()]*\))$/u.test(inner) ? inner : '(' + inner + ')')
  );
}

/** The small parts of a line for a page, which `lineMathHtml` turns into elements. */
const marks = { sub: ['\ue000', '\ue001'], sup: ['\ue002', '\ue003'] } as const;
const smallParts =
  /\ue000[^\ue000\ue001]*\ue001|\ue002[^\ue002\ue003]*\ue003|[_^](?:[\p{L}\p{N}]+|\([^()]*\))/gu;
function marked(text: string, side: 'sub' | 'sup') {
  return marks[side][0] + text + marks[side][1];
}
export function escaped(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
/** The formula as HTML that a word processor keeps, with real small letters. */
export function lineMathHtml(math: string) {
  return escaped(lineMath(math, marked))
    .replace(/\ue000/g, '<sub>')
    .replace(/\ue001/g, '</sub>')
    .replace(/\ue002/g, '<sup>')
    .replace(/\ue003/g, '</sup>');
}

/** A letter or a number, which may have small parts, needs no brackets around it. */
function grouped(text: string) {
  return /^(?:[\p{L}\p{M}∞∂∇]+|[\d.,]+)[\p{N}′]*$/u.test(text.replace(smallParts, ''))
    ? text
    : '(' + text + ')';
}

/**
 * Writes a formula on one line, as (a + b)/c, so that it can be pasted anywhere. `script` writes
 * the small parts.
 */
export function lineMath(math: string, script = small) {
  function row(nodes: Node[]) {
    let line = '';
    const parts = nodes.flatMap(flat);
    for (const [i, node] of parts.entries()) {
      const text = plain(node),
        before = line.trimEnd();
      if (node.tag === 'mo' && signs.test(text)) {
        const sign = !before || /[([{,;=≠≈<>≤≥→⇒×÷⋅·∈]$/.test(before);
        line += sign ? text : ' ' + text + ' ';
      } else if (node.tag === 'mo' && spaced.test(text)) line += ' ' + text + ' ';
      else if (node.tag === 'mo' && /^[,;]$/.test(text)) line = before + text + ' ';
      else {
        const written = write(node);
        // 1/4 beside a letter would read as 1/(4x).
        const beside = [parts[i - 1], parts[i + 1]].some(
          near => near && !/^m(?:o|space|text)$/.test(near.tag) && plain(near)
        );
        // In x^m y the y is not part of the power.
        if (/[_^][\p{L}\p{N}]+$/u.test(line) && /^[\p{L}\p{N}]/u.test(written)) line += ' ';
        line += node.tag === 'mfrac' && beside ? '(' + written + ')' : written;
      }
    }
    return line.replace(/ {2,}/g, ' ');
  }
  /** A group that only holds things together adds nothing to a line. */
  function flat(node: Node): Node[] {
    if (node.tag === 'annotation') return [];
    return /^(?:root|math|semantics|mrow|mstyle|mpadded)$/.test(node.tag) && !node.bar
      ? node.children.flatMap(flat)
      : [node];
  }
  function accented(base: Node, mark: string) {
    const text = write(base);
    return Array.from(text).length === 1 || mark === '\u0305'
      ? Array.from(text, char => (char === ' ' ? char : char + mark)).join('')
      : grouped(text) + mark;
  }
  function scripts(base: Node, sub?: Node, sup?: Node) {
    const text = write(base),
      after = (sub ? script(write(sub), 'sub') : '') + (sup ? script(write(sup), 'sup') : '');
    if (large.test(plain(base))) return text + after + ' ';
    // A name such as max or lim ends before what it applies to.
    return (/[+/ −-]/.test(text) && !/^\(.*\)$/.test(text) ? '(' + text + ')' : text) + after;
  }
  function write(node: Node): string {
    const [a, b, c] = node.children;
    if (node.bar) {
      const inner = row(node.children);
      return node.bar === 'over' ? inner.replace(/\S/gu, '$&\u0305') : inner;
    }
    switch (node.tag) {
      case 'mphantom':
        return '';
      case 'mspace':
        return ' ';
      case 'mtext':
        return characters(node).replace(/\s/g, ' ');
      case 'mi':
      case 'mn':
      case 'mo':
        return plain(node);
      case 'mfrac':
        return a && b ? grouped(write(a)) + '/' + grouped(write(b)) : '';
      case 'msqrt':
        return '√' + grouped(row(node.children));
      case 'mroot':
        return a && b ? script(write(b), 'sup') + '√' + grouped(write(a)) : '';
      case 'msub':
        return a ? scripts(a, b) : '';
      case 'msup':
        return a ? scripts(a, undefined, b) : '';
      case 'msubsup':
      case 'munderover':
        return a ? scripts(a, b, c) : '';
      case 'munder':
        return a && b && plain(b) === '‾' ? write(a) : a ? scripts(a, b) + ' ' : '';
      case 'mover': {
        const mark = b && accents.get(plain(b));
        return a ? (mark ? accented(a, mark) : scripts(a, undefined, b)) : '';
      }
      case 'mtable':
        return node.children
          .map(line => line.children.map(cell => row([cell]).trim()).join(', '))
          .join('; ')
          .replace(/, (?=[=≈<>≤≥])/g, ' ');
      default:
        return row(node.children);
    }
  }
  return row([parse(math)]).trim();
}
