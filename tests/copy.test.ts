import { afterEach, expect, it, vi } from 'vitest';
import { copySelection } from '@/lib/copy';

class FakeNode {
  parentElement: FakeElement | null = null;
  childNodes: FakeNode[] = [];
}

class FakeText extends FakeNode {
  constructor(public data: string) {
    super();
  }
}

class FakeElement extends FakeNode {
  classes: string[];
  dataset: Record<string, string>;
  constructor(
    public localName: string,
    opts: { classes?: string[]; dataset?: Record<string, string>; children?: FakeNode[] } = {}
  ) {
    super();
    this.classes = opts.classes ?? [];
    this.dataset = opts.dataset ?? {};
    for (const child of opts.children ?? []) {
      child.parentElement = this;
      this.childNodes.push(child);
    }
  }
  matches(selector: string): boolean {
    return selector.split(',').some(part => {
      const s = part.trim();
      if (s === '.sr:not(.was .sr):not(.note .sr)')
        return this.classes.includes('sr') && !this.closest('.was') && !this.closest('.note');
      if (s.startsWith('.')) return this.classes.includes(s.slice(1));
      if (s === '[data-label]') return 'label' in this.dataset;
      return this.localName === s;
    });
  }
  closest(selector: string): FakeElement | null {
    for (let el: FakeElement | null = this; el; el = el.parentElement) {
      if (el.matches(selector)) return el;
    }
    return null;
  }
  querySelector(selector: string): FakeElement | null {
    for (const child of this.childNodes) {
      if (child instanceof FakeElement) {
        if (child.matches(selector)) return child;
        const nested = child.querySelector(selector);
        if (nested) return nested;
      }
    }
    return null;
  }
}

class FakeHTMLElement extends FakeElement {}
class FakeHTMLImageElement extends FakeHTMLElement {
  src = '';
  alt = '';
  width = 0;
  height = 0;
}

class FakeFragment extends FakeNode {
  constructor(children: FakeNode[]) {
    super();
    for (const child of children) this.childNodes.push(child);
  }
  querySelector(selector: string): FakeElement | null {
    for (const child of this.childNodes) {
      if (child instanceof FakeElement) {
        if (child.matches(selector)) return child;
        const nested = child.querySelector(selector);
        if (nested) return nested;
      }
    }
    return null;
  }
}

function el(
  tag: string,
  opts: { classes?: string[]; dataset?: Record<string, string> },
  ...children: (FakeNode | string)[]
) {
  return new (tag === 'img' ? FakeHTMLImageElement : FakeHTMLElement)(tag, {
    ...opts,
    children: children.map(c => (typeof c === 'string' ? new FakeText(c) : c)),
  });
}

function frag(...children: (FakeNode | string)[]) {
  return new FakeFragment(children.map(c => (typeof c === 'string' ? new FakeText(c) : c)));
}

function runCopy(fragment: FakeFragment) {
  vi.stubGlobal('Text', FakeText);
  vi.stubGlobal('Element', FakeElement);
  vi.stubGlobal('HTMLElement', FakeHTMLElement);
  vi.stubGlobal('HTMLImageElement', FakeHTMLImageElement);
  const anchor = fragment.childNodes[0] ?? fragment;
  const range = {
    startContainer: anchor,
    endContainer: anchor,
    cloneRange() {
      return this;
    },
    setStartBefore() {},
    setEndAfter() {},
    cloneContents: () => fragment,
  };
  vi.stubGlobal('getSelection', () => ({ isCollapsed: false, getRangeAt: () => range }));
  const data = new Map<string, string>();
  let prevented = false;
  copySelection({
    target: null,
    clipboardData: {
      setData(type: string, value: string) {
        data.set(type, value);
      },
    },
    preventDefault() {
      prevented = true;
    },
  });
  return { prevented, plain: data.get('text/plain'), html: data.get('text/html') };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('strips screen-reader text when copying a single right answer from an answers page', () => {
  const fragment = frag(
    el('span', { classes: ['l'] }, 'B', el('span', { classes: ['sr'] }, ' Right answer')),
    el('span', { classes: ['t'] }, 'sqrt(g/L)'),
    el('svg', {})
  );
  const copied = runCopy(fragment);
  expect(copied.prevented).toBe(true);
  expect(copied.plain).toBe('sqrt(g/L)');
  expect(copied.html).toBe('sqrt(g/L)');
});

it('formats selected choice options even when the outer .ro list is not in the selection', () => {
  const fragment = frag(
    el(
      'li',
      { dataset: { label: 'A' } },
      el('span', { classes: ['l'] }, 'A'),
      el('span', { classes: ['t'] }, 'g/L')
    ),
    el(
      'li',
      { classes: ['good'], dataset: { label: 'B' } },
      el('span', { classes: ['l'] }, 'B', el('span', { classes: ['sr'] }, ' Right answer')),
      el('span', { classes: ['t'] }, 'sqrt(g/L)'),
      el('svg', {})
    )
  );
  const copied = runCopy(fragment);
  expect(copied.prevented).toBe(true);
  expect(copied.plain).toBe('A. g/L\nB. sqrt(g/L) (right answer)');
  expect(copied.html).toBe('<p>A. g/L</p><p>B. sqrt(g/L) (right answer)</p>');
});

it('copies the options of a quiz with their letters, and says where a picture was', () => {
  const picture = el('img', {});
  if (picture instanceof FakeHTMLImageElement) picture.alt = 'Graph with four vertices';
  const fragment = frag(
    el(
      'h1',
      {},
      el('span', { classes: ['sr'] }, 'Question 1 of 2. '),
      'Which is regular?',
      picture
    ),
    el(
      'button',
      { classes: ['opt', 'rest'], dataset: { label: 'A' } },
      el('span', { classes: ['l'] }, 'A'),
      el('span', { classes: ['t'] }, 'The first')
    ),
    el(
      'button',
      { classes: ['opt', 'ok'], dataset: { label: 'B' } },
      el('span', { classes: ['l'] }, 'B', el('svg', {})),
      el('span', { classes: ['t'] }, 'The second'),
      el('span', { classes: ['sr'] }, 'Right answer')
    ),
    el('button', {}, 'Next')
  );
  const copied = runCopy(fragment);
  expect(copied.plain).toBe(
    'Which is regular? [Graph with four vertices]\nA. The first\nB. The second (right answer)'
  );
  expect(copied.html).toContain('<p>A. The first</p><p>B. The second (right answer)</p>');
});

it('strips the hidden question counter when copying a quiz question heading', () => {
  const fragment = frag(
    el('span', { classes: ['sr'] }, 'Question 1 of 18. '),
    'The natural frequency is'
  );
  const copied = runCopy(fragment);
  expect(copied.prevented).toBe(true);
  expect(copied.plain).toBe('The natural frequency is');
});

it('keeps the space after Right answer when copying a quiz result item, and strips it when copying only the answer', () => {
  const whole = frag(
    el('div', { classes: ['t'] }, 'Calculate the corner speed'),
    el(
      'div',
      { classes: ['was'] },
      el('svg', {}),
      el('span', {}, el('span', { classes: ['sr'] }, 'Right answer: '), '85')
    )
  );
  expect(runCopy(whole).plain).toBe('Calculate the corner speed\nRight answer: 85');

  const answerOnly = frag(
    el('svg', {}),
    el('span', {}, el('span', { classes: ['sr'] }, 'Right answer: '), '85')
  );
  expect(runCopy(answerOnly).plain).toBe('85');
});

it('omits hidden quiz notes and labels visible notes when copying a question', () => {
  const unanswered = frag(
    el('div', { classes: ['t'] }, 'What is 2 + 2?'),
    el(
      'div',
      { classes: ['note', 'later'] },
      el('span', { classes: ['sr'] }, 'Note: '),
      'The answer is 4.'
    )
  );
  const copiedUnanswered = runCopy(unanswered);
  expect(copiedUnanswered.prevented).toBe(true);
  expect(copiedUnanswered.plain).toBe('What is 2 + 2?');
  expect(copiedUnanswered.html).not.toContain('answer is 4');

  const answered = frag(
    el('div', { classes: ['t'] }, 'What is 2 + 2?'),
    el(
      'div',
      { classes: ['note'] },
      el('span', { classes: ['sr'] }, 'Note: '),
      'NPTEL’s key says 5.'
    )
  );
  expect(runCopy(answered).plain).toBe('What is 2 + 2?\nNote: NPTEL’s key says 5.');

  const noteOnly = frag(el('span', { classes: ['sr'] }, 'Note: '), 'NPTEL’s key says 5.');
  expect(runCopy(noteOnly).plain).toBe('NPTEL’s key says 5.');
});

it('leaves out what is in the page but not on the screen when all of it is selected', () => {
  const page = frag(
    el('div', { classes: ['script-error'] }, 'This page didn’t finish loading.'),
    el(
      'main',
      {},
      el('h1', {}, el('span', { classes: ['sr'] }, 'Question 1 of 2. '), 'What is 2 + 2?'),
      el('noscript', {}, 'This quiz needs JavaScript.')
    ),
    el('script', {}, 'self.data=[]')
  );
  const copied = runCopy(page);
  expect(copied.plain).toBe('What is 2 + 2?');
  expect(copied.html).toBe('<p>What is 2 + 2?</p>');
});

it('leaves plain selections to the browser', () => {
  const fragment = frag(el('p', {}, 'Just plain words.'));
  expect(runCopy(fragment).prevented).toBe(false);
});
