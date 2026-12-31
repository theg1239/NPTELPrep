import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
import { early } from '@/lib/early';

class El extends EventTarget {
  isConnected = true;
  value = '';
  held = false;
  constructor(
    readonly kind: string,
    public textContent = kind
  ) {
    super();
  }
  matches(selector: string) {
    return selector.split(',').some(part => this.kind.includes(part));
  }
  closest(selector: string) {
    return this.matches(selector) ? this : null;
  }
  setAttribute() {
    this.held = true;
  }
  removeAttribute() {
    this.held = false;
  }
  click = vi.fn();
  setRangeText(text: string) {
    this.value = text;
  }
}
function page() {
  const heard = new EventTarget();
  runInNewContext(early, {
    addEventListener: heard.addEventListener.bind(heard),
    removeEventListener: heard.removeEventListener.bind(heard),
    Event,
    KeyboardEvent: Event,
  });
  return (type: string, target?: El, more: object = {}) => {
    const event = Object.assign(new Event(type), more);
    Object.defineProperty(event, 'target', { value: target });
    heard.dispatchEvent(event);
  };
}

it('presses the last button tapped once the page is ready, and only once', () => {
  const send = page(),
    first = new El('button'),
    second = new El('button');
  send('click', first);
  send('click', second);
  send('click', second);
  expect([first.held, second.held]).toEqual([false, true]);
  send('hydrated');
  send('click', first);
  send('ready');
  expect(first.click).not.toHaveBeenCalled();
  expect(second.click).toHaveBeenCalledOnce();
  expect(second.held).toBe(false);
  send('click', first);
  send('ready');
  expect(first.click).not.toHaveBeenCalled();
});

it('chooses the option picked in a menu, even if the page puts the menu back', () => {
  const send = page(),
    menu = new El('select'),
    chosen: string[] = [];
  menu.addEventListener('change', () => chosen.push(menu.value));
  menu.value = 'week 2';
  send('input', menu);
  send('change', menu);
  menu.value = 'week 1';
  send('ready');
  expect(chosen).toEqual(['week 2']);
});

it('searches for what was typed before Enter, unless more was typed since', () => {
  for (const more of [false, true]) {
    const send = page(),
      box = new El('input[type=search]'),
      enter = vi.fn();
    box.addEventListener('keydown', enter);
    send('input', box);
    send('keydown', box, { key: 'Enter' });
    if (more) send('input', box);
    send('ready');
    expect(enter).toHaveBeenCalledTimes(more ? 0 : 1);
  }
});

it('puts back what was typed when the page clears it', () => {
  const send = page(),
    box = new El('input'),
    seen: string[] = [];
  box.addEventListener('input', () => seen.push(box.value));
  box.value = 'trees';
  send('input', box);
  box.value = '';
  send('ready');
  expect(seen).toEqual(['trees']);
});

it('leaves a button alone when a link was tapped after it, or it now does something else', () => {
  const send = page(),
    button = new El('button');
  send('click', button);
  send('click', new El('a'));
  send('ready');
  const again = page();
  again('click', button);
  button.textContent = 'Stop';
  again('ready');
  expect(button.click).not.toHaveBeenCalled();
});

it('does not press a button again when the page answered the tap as it started', () => {
  const heard = new EventTarget(),
    button = new El('button');
  runInNewContext(early, {
    addEventListener: heard.addEventListener.bind(heard),
    removeEventListener: heard.removeEventListener.bind(heard),
  });
  const tap = new Event('click');
  // Browsers say an event is still under way. Node does not.
  Object.defineProperties(tap, { target: { value: button }, eventPhase: { value: 2 } });
  heard.addEventListener('click', () => heard.dispatchEvent(new Event('hydrated')));
  heard.dispatchEvent(tap);
  heard.dispatchEvent(new Event('ready'));
  expect(button.click).not.toHaveBeenCalled();
  expect(button.held).toBe(false);
});

it('picks an option tapped early only if its question is still the one shown', () => {
  for (const reopened of [false, true]) {
    const send = page(),
      option = new El('button', 'A True'),
      pair = { innerHTML: 'Question 1 A True B False' };
    Object.assign(option, { closest: (wanted: string) => (wanted === '.pair' ? pair : option) });
    send('click', option);
    if (reopened) pair.innerHTML = 'Question 5 A True B False';
    send('ready');
    expect(option.click).toHaveBeenCalledTimes(reopened ? 0 : 1);
  }
});
