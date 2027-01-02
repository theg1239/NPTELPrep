import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Icon, Mark, type IconName } from './icon';
/** The arrow keys scroll a wide formula, table or program once it has focus. */
export function scrolls(el: Element | null) {
  return !!el?.matches('.math,.overflow-x-auto,pre');
}
export function Segments<T extends string>({
  label,
  options,
  value,
  choose,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: NoInfer<T>;
  choose: (value: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={v === value} onClick={() => choose(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}
/** Chrome rings what gets the focus after typing, also when it is asked not to. */
export function focusWithoutRing(el: {
  focus(options: FocusOptions): void;
  matches(selector: string): boolean;
  toggleAttribute(name: string, on: boolean): void;
  addEventListener(type: 'blur', heard: () => void, options: { once: true }): void;
}) {
  el.focus({ preventScroll: true, focusVisible: false });
  if (!el.matches(':focus-visible')) return;
  el.toggleAttribute('data-unringed', true);
  el.addEventListener('blur', () => el.toggleAttribute('data-unringed', false), { once: true });
}
/** The keyboard of a phone stays over what a search found until the box is left. */
export function closeKeyboard(
  event: {
    key: string;
    nativeEvent: { isComposing: boolean };
    currentTarget: { blur: () => void };
  },
  touch = window.matchMedia('(pointer: coarse)').matches
) {
  if (touch && event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur();
}
export function Search({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
}) {
  return (
    <label className="search small">
      <Mark name="find" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        value={value}
        onChange={e => change(e.target.value)}
        onKeyDown={e => closeKeyboard(e)}
      />
    </label>
  );
}
let chosen = '';
/** A menu whose options are pages. The next page has its own, which takes over the focus. */
export function PageMenu({
  label,
  value,
  options,
  query = '',
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  query?: string;
}) {
  const router = useRouter(),
    menu = useRef<HTMLSelectElement>(null),
    [from, leave] = useState(value),
    [shown, show] = useState(value);
  if (from !== value) {
    leave(value);
    show(value);
  }
  useLayoutEffect(() => {
    if (chosen === value && document.activeElement === document.body)
      menu.current?.focus({ preventScroll: true });
    chosen = '';
  }, [value]);
  // The page that was asked for never came, so the menu goes back to the one on screen.
  useEffect(() => {
    const stayed = () => show(value);
    window.addEventListener('pageshow', stayed);
    return () => window.removeEventListener('pageshow', stayed);
  }, [value]);
  return (
    <label className="sel">
      <span className="sr">{label}</span>
      <select
        ref={menu}
        value={shown}
        onChange={e => {
          chosen = e.target.value;
          show(chosen);
          router.push(chosen + query);
        }}
      >
        {options.map(([path, text]) => (
          <option key={path} value={path}>
            {text}
          </option>
        ))}
      </select>
      {shown !== value && <span className="going" hidden />}
    </label>
  );
}
export function Action({
  name,
  label,
  pressed,
  click,
}: {
  name: IconName;
  label: string;
  pressed?: boolean;
  click: () => void;
}) {
  return (
    <button
      type="button"
      className={pressed ? 'ib on' : 'ib'}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={click}
    >
      <Icon name={name} />
    </button>
  );
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
