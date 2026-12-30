type Node = { tag: string; text: string; children: Node[] };

function parse(math: string) {
  const root: Node = { tag: 'root', text: '', children: [] },
    open = [root];
  for (const [, end, tag, single, text] of math.matchAll(
    /<(\/?)([a-z]+)(?:\s[^>]*?)?(\/?)>|([^<]+)/g
  )) {
    const parent = open.at(-1) ?? root;
    if (text) parent.text += text;
    else if (end) open.pop();
    else if (tag) {
      const node: Node = { tag, text: '', children: [] };
      parent.children.push(node);
      if (!single) open.push(node);
    }
  }
  return root;
}

const signs = new Map(
  Object.entries({
    '+': 'plus',
    '−': 'minus',
    '-': 'minus',
    '±': 'plus or minus',
    '∓': 'minus or plus',
    '=': 'equals',
    '≠': 'is not equal to',
    '≈': 'is about',
    '≃': 'is about',
    '∼': 'tilde',
    '≡': 'is identical to',
    '∝': 'is proportional to',
    '<': 'is less than',
    '>': 'is greater than',
    '≤': 'is at most',
    '≥': 'is at least',
    '≪': 'is much less than',
    '≫': 'is much greater than',
    '×': 'times',
    '⋅': 'dot',
    '·': 'dot',
    '∗': 'star',
    '*': 'star',
    '÷': 'divided by',
    '/': 'over',
    '(': 'open bracket',
    ')': 'close bracket',
    '[': 'open square bracket',
    ']': 'close square bracket',
    '{': 'open brace',
    '}': 'close brace',
    '⟨': 'open angle',
    '⟩': 'close angle',
    '|': 'bar',
    '∣': 'bar',
    '∥': 'double bar',
    '!': 'factorial',
    '%': 'percent',
    '′': 'prime',
    '∈': 'in',
    '∉': 'not in',
    '⊂': 'is a subset of',
    '⊆': 'is a subset of or equal to',
    '∪': 'union',
    '∩': 'intersection',
    '∅': 'empty set',
    '∧': 'and',
    '∨': 'or',
    '¬': 'not',
    '⊕': 'circled plus',
    '⊗': 'circled times',
    '∀': 'for all',
    '∃': 'there exists',
    '→': 'to',
    '⟶': 'to',
    '←': 'from',
    '↔': 'if and only if',
    '⇔': 'if and only if',
    '⇒': 'implies',
    '⟹': 'implies',
    '↦': 'maps to',
    '⇌': 'in equilibrium with',
    '∑': 'sum',
    '∏': 'product',
    '∫': 'integral',
    '∬': 'double integral',
    '∭': 'triple integral',
    '∮': 'contour integral',
    '∂': 'partial',
    '∇': 'del',
    '∞': 'infinity',
    '∠': 'angle',
    '⊥': 'perpendicular to',
    '⊤': 'transpose',
    '†': 'dagger',
    '∘': 'degrees',
    '°': 'degrees',
    '…': 'dot dot dot',
    '⋯': 'dot dot dot',
    '⋮': 'dot dot dot',
    '⋱': 'dot dot dot',
  })
);
const accents = new Map(
  Object.entries({
    '^': 'hat',
    ˆ: 'hat',
    '‾': 'bar',
    '¯': 'bar',
    ˉ: 'bar',
    '~': 'tilde',
    '˜': 'tilde',
    '∼': 'tilde',
    '˙': 'dot',
    '¨': 'double dot',
    '⃗': 'vector',
    '→': 'vector',
  })
);

function plain({ text, children }: Node): string {
  return (text + children.map(plain).join(''))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[\u00ad\u200b-\u200f\u2060-\u2064]/g, '')
    .trim();
}
/** One letter or number needs no words to say where it ends. */
function short(node: Node): boolean {
  const [only, ...rest] = node.children;
  if (only) return !rest.length && !/^m(?:frac|sqrt|root|table)$/.test(only.tag) && short(only);
  return /^m[in]$/.test(node.tag);
}
function whole(name: string, node: Node) {
  return name + ' ' + say(node) + (short(node) ? '' : ' end ' + name);
}
function raised(node: Node) {
  const text = plain(node);
  if (/^′+$/.test(text)) return Array.from(text, () => 'prime').join(' ');
  if (text === '∘') return 'degrees';
  if (short(node) && text === '2') return 'squared';
  if (short(node) && text === '3') return 'cubed';
  return whole('superscript', node);
}
function range(from?: Node, to?: Node) {
  return (from ? ' from ' + say(from) : '') + (to ? ' to ' + say(to) : '') + ',';
}
function large(node: Node) {
  return /^[∑∏∫∬∭∮⋃⋂]$/.test(plain(node));
}

function say(node: Node): string {
  const [a, b, c] = node.children;
  switch (node.tag) {
    case 'annotation':
    case 'mphantom':
    case 'mspace':
      return '';
    case 'mi':
    case 'mn':
    case 'mo': {
      const text = plain(node).normalize('NFKC');
      return signs.get(plain(node)) ?? signs.get(text) ?? text;
    }
    case 'mtext':
      return plain(node);
    case 'mfrac':
      if (!a || !b) return '';
      return short(a) && short(b)
        ? say(a) + ' over ' + say(b)
        : 'fraction ' + say(a) + ' over ' + say(b) + ' end fraction';
    case 'msqrt':
      return (
        'square root of ' +
        all(node.children) +
        (node.children.every(short) && node.children.length === 1 ? '' : ' end root')
      );
    case 'mroot':
      return a && b ? 'root ' + say(b) + ' of ' + say(a) + ' end root' : '';
    case 'msub':
      if (!a || !b) return '';
      return large(a) ? say(a) + range(b) : say(a) + ' ' + whole('sub', b);
    case 'msup':
      if (!a || !b) return '';
      return large(a) ? say(a) + range(undefined, b) : say(a) + ' ' + raised(b);
    case 'msubsup':
      if (!a || !b || !c) return '';
      return large(a) ? say(a) + range(b, c) : say(a) + ' ' + whole('sub', b) + ' ' + raised(c);
    case 'munder':
      if (!a || !b) return '';
      if (plain(b) === '‾') return 'underlined ' + say(a);
      return large(a) ? say(a) + range(b) : say(a) + ' with ' + say(b) + ' below,';
    case 'munderover':
      if (!a || !b || !c) return '';
      return large(a)
        ? say(a) + range(b, c)
        : say(a) + ' with ' + say(b) + ' below and ' + say(c) + ' above,';
    case 'mover': {
      if (!a || !b) return '';
      const accent = accents.get(plain(b));
      return accent ? say(a) + ' ' + accent : say(a) + ' with ' + say(b) + ' above,';
    }
    case 'mtable':
      return (
        node.children.length +
        (node.children.length === 1 ? ' row: ' : ' rows: ') +
        node.children.map(row => row.children.map(say).filter(Boolean).join(', ')).join('; ') +
        '; end rows'
      );
    default:
      return all(node.children);
  }
}
function all(nodes: Node[]) {
  return nodes.map(say).filter(Boolean).join(' ');
}

/** The words for a formula, from its MathML. Browsers leave formulas out of the names of buttons. */
export function sayMath(math: string) {
  return say(parse(math))
    .replace(/\s+/g, ' ')
    .replace(/ (?=[,;])/g, '')
    .trim();
}
