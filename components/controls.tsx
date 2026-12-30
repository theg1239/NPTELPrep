import type { ReactNode } from 'react';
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
        value={value}
        onChange={e => change(e.target.value)}
      />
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
