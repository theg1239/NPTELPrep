import { escaped, lineMath, lineMathHtml, small } from './line-math';

const block =
  /^(?:address|article|div|dl|footer|h[1-6]|header|li|main|ol|p|pre|section|table|tr|ul)$/;
const kept = /^(?:b|code|i|sub|sup|table|tbody|td|th|thead|tr|u)$/;

/** Where a block starts or ends, and where one question ends and the next starts. */
const edge = '\ue010',
  between = '\ue011';

/** What was selected, as plain text for a chat or as simple HTML for a document. */
function write(node: Node, html: boolean): string {
  if (node instanceof Text) {
    const text = node.parentElement?.closest('pre')
      ? node.data
      : node.data.replace(/[^\S\u00a0]+/g, ' ');
    return html ? escaped(text) : text;
  }
  const label = node instanceof HTMLElement ? node.dataset['label'] : undefined;
  if (node instanceof Element) {
    const name = node.localName;
    if (name === 'math') return html ? lineMathHtml(node.outerHTML) : lineMath(node.outerHTML);
    if (name === 'button' && !label) return '';
    if (node.matches('svg,select,.l,.later,.sr:not(.was .sr):not(.note .sr)')) return '';
    // Firefox selects these with the rest of a page, though nobody sees them.
    if (node.matches('script,noscript,.script-error')) return '';
    if (name === 'br') return html ? '<br>' : '\n';
    if (node instanceof HTMLImageElement)
      return html
        ? `<img src="${escaped(node.src)}" width="${node.width}" height="${node.height}">`
        : ` [${node.alt || 'picture'}] `;
  }
  const all = (parent: Node) => Array.from(parent.childNodes, child => write(child, html)).join('');
  if (!(node instanceof HTMLElement)) return all(node);
  const name = node.localName,
    option = label && node.querySelector('.t');
  const inside = option
    ? label + '. ' + all(option).trim() + (node.matches('.good,.ok') ? ' (right answer)' : '')
    : all(node);
  if (html) {
    if (name === 'pre') return `<pre>${inside}</pre>`;
    if (name === 'table') return `<table border="1">${inside}</table>`;
    if (kept.test(name)) return `<${name}>${inside}</${name}>`;
    // A paragraph cannot hold another block, and an empty one is only a gap.
    return (!label && !block.test(name)) || !inside.trim() || /<(?:p|pre|table)\b/.test(inside)
      ? inside
      : `<p>${inside.trim()}</p>`;
  }
  if (name === 'sub' || name === 'sup') return small(inside, name);
  if (name === 'td' || name === 'th') return inside.trim() + '\t';
  if (!label && !block.test(name)) return inside;
  const gap = name === 'li' && !label ? between : edge;
  return gap + inside.replace(/\t+$/, '') + gap;
}

type CopyEvent = {
  target: EventTarget | null;
  clipboardData: Pick<DataTransfer, 'setData'> | null;
  preventDefault(): void;
};

/**
 * Browsers copy a formula with every symbol on a line of its own, and 1/4 or 10³ as "1 4" and "103".
 * This copies what the page shows in a form that keeps its meaning.
 */
export function copySelection(event: CopyEvent) {
  const selection = getSelection();
  if (!selection || selection.isCollapsed || !event.clipboardData) return;
  if (event.target instanceof Element && event.target.matches('input,textarea')) return;
  const range = selection.getRangeAt(0).cloneRange();
  const formula = ({ parentElement }: Node) => parentElement?.closest('math');
  const first = formula(range.startContainer),
    last = formula(range.endContainer);
  // Part of a formula means nothing alone.
  if (first) range.setStartBefore(first);
  if (last) range.setEndAfter(last);
  const part = range.cloneContents();
  if (!part.querySelector('math,sub,sup,.ro,[data-label],.sr,.later')) return;
  const text = write(part, false)
    .replace(/\s*[\ue010\ue011][\ue010\ue011\n]*/g, gap => (gap.includes(between) ? '\n\n' : '\n'))
    .replace(/[ \t]+\n/g, '\n');
  event.clipboardData.setData('text/plain', text.trim());
  event.clipboardData.setData('text/html', write(part, true));
  event.preventDefault();
}
