'use client';
import { useEffect, useRef } from 'react';
import { Go } from './go';
/** Adds courses to the list above. Focus then goes to the first new one, not past them all. */
export function ShowMore({ shown, href }: { shown: number; href: string | undefined }) {
  const before = useRef(0);
  useEffect(() => {
    if (before.current && before.current < shown)
      document
        .querySelectorAll<HTMLElement>('.list a')
        [before.current]?.focus({ preventScroll: true });
    before.current = 0;
  }, [shown]);
  return href ? (
    <Go
      scroll={false}
      href={href}
      className="btn quiet"
      onClick={() => {
        before.current = shown;
      }}
    >
      Show more
    </Go>
  ) : null;
}
