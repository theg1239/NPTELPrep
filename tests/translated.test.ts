import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { followTranslator } from '@/lib/translated';

class FakeNode {
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  get isConnected(): boolean {
    return this.parentNode ? this.parentNode.isConnected : body.is(this);
  }
  is(node: FakeNode) {
    return node === this;
  }
  get textContent(): string {
    return this.childNodes.map(child => child.textContent).join('');
  }
  removeChild(child: FakeNode) {
    if (child.parentNode !== this) throw new Error('Not a child of this node');
    this.childNodes.splice(this.childNodes.indexOf(child), 1);
    child.parentNode = null;
    return child;
  }
  insertBefore(node: FakeNode, next: FakeNode | null) {
    if (next && next.parentNode !== this) throw new Error('Not a child of this node');
    node.parentNode = this;
    this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, node);
    return node;
  }
}
class FakeText extends FakeNode {
  constructor(public data: string) {
    super();
  }
  override get textContent() {
    return this.data;
  }
}
class FakeElement extends FakeNode {
  constructor(
    readonly localName: string,
    ...children: FakeNode[]
  ) {
    super();
    for (const child of children) this.insertBefore(child, null);
  }
  replaceWith(node: FakeNode) {
    const parent = this.parentNode;
    parent?.insertBefore(node, this);
    parent?.removeChild(this);
  }
}
const observers: ((records: object[]) => void)[] = [];
let body = new FakeElement('body');
const { removeChild, insertBefore } = FakeNode.prototype;

beforeEach(() => {
  body = new FakeElement('body');
  observers.length = 0;
  vi.stubGlobal('Text', FakeText);
  vi.stubGlobal('HTMLElement', FakeElement);
  vi.stubGlobal('document', { body });
  vi.stubGlobal(
    'MutationObserver',
    class {
      constructor(told: (records: object[]) => void) {
        observers.push(told);
      }
      observe() {}
    }
  );
  Reflect.apply(followTranslator, undefined, [FakeNode.prototype]);
});
afterEach(() => {
  Object.assign(FakeNode.prototype, { removeChild, insertBefore });
  vi.unstubAllGlobals();
});

function translate(text: FakeText) {
  const parent = text.parentNode;
  const box = new FakeElement('font', new FakeText('hi:' + text.data));
  parent?.insertBefore(box, text);
  parent?.removeChild(text);
  observers[1]?.([
    { removedNodes: [text], addedNodes: [], previousSibling: box, nextSibling: null },
  ]);
}

it('removes and adds beside a text that a translator has swapped', () => {
  const first = new FakeText('Retry '),
    second = new FakeText('your mistake'),
    button = new FakeElement('button', first, second);
  body.insertBefore(button, null);
  translate(first);
  translate(second);
  expect(button.textContent).toBe('hi:Retry hi:your mistake');
  button.insertBefore(new FakeElement('b', new FakeText('all ')), second);
  expect(button.textContent).toBe('hi:Retry all hi:your mistake');
  button.removeChild(second);
  expect(button.textContent).toBe('hi:Retry all ');
});

it('puts a changed text back, to be translated again', () => {
  const number = new FakeText('1'),
    status = new FakeElement('p', number, new FakeText(' of 10'));
  body.insertBefore(status, null);
  translate(number);
  number.data = '2';
  observers[0]?.([{ target: number }]);
  expect(status.textContent).toBe('2 of 10');
  translate(number);
  expect(status.textContent).toBe('hi:2 of 10');
});

it('still fails for a node that was never there', () => {
  expect(() => body.removeChild(new FakeText('lost'))).toThrow('Not a child');
});
