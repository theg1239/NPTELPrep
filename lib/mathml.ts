/** `bar` is the side a line is drawn on, which `portable` writes as a class. */
export type Node = { tag: string; text: string; bar: string; children: Node[] };

export function parse(math: string) {
  const root: Node = { tag: 'root', text: '', bar: '', children: [] },
    open = [root];
  for (const [, end, tag, attributes = '', single, text] of math.matchAll(
    /<(\/?)([a-z]+)(\s[^>]*?)?(\/?)>|([^<]+)/g
  )) {
    const parent = open.at(-1) ?? root;
    if (text) parent.text += text;
    else if (end) open.pop();
    else if (tag) {
      const bar = /class="(over|under)"/.exec(attributes)?.[1] ?? '';
      const node: Node = { tag, text: '', bar, children: [] };
      parent.children.push(node);
      if (!single) open.push(node);
    }
  }
  return root;
}

/** The characters of a formula, without those that only tell a browser how to space it. */
export function characters({ text, children }: Node): string {
  return (text + children.map(characters).join(''))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, '\u00a0')
    .replace(/&amp;/g, '&')
    .replace(/[\u00ad\u200b-\u200f\u2060-\u2064]/g, '');
}

export function plain(node: Node) {
  return characters(node).trim();
}
