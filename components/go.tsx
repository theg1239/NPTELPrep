'use client';
import Link, { useLinkStatus } from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, type ComponentProps } from 'react';

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="going" hidden /> : null;
}

/** Data saver or a 2G connection, which TypeScript's DOM types leave out. */
export function savingData() {
  const link: unknown = 'connection' in navigator ? navigator.connection : null;
  if (typeof link !== 'object' || link === null) return false;
  return (
    ('saveData' in link && link.saveData === true) ||
    ('effectiveType' in link && String(link.effectiveType).endsWith('2g'))
  );
}

/** The router never uses a page fetched ahead when only the query differs from the open one. */
export function worthFetching(href: string, here: string) {
  return new URL(href, here).pathname !== new URL(here).pathname;
}

/** A link that has its page ready before the click. */
export function Go({
  href,
  soon = false,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, 'href' | 'prefetch' | 'ref'> & {
  href: string;
  /**
   * Fetch once the link has been on screen for a moment, not only on hover or touch.
   * `later` waits until the page's own downloads are done. The router fetches four pages at a time,
   * and one that is tapped goes first.
   */
  soon?: boolean | 'later';
}) {
  const router = useRouter(),
    link = useRef<HTMLAnchorElement>(null);
  const warm = useCallback(() => {
    if (navigator.onLine && worthFetching(href, location.href))
      router.prefetch(href, { kind: 'full' });
  }, [href, router]);
  useEffect(() => {
    if (!soon || !link.current || savingData()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (!entry?.isIntersecting) return;
      timer = setTimeout(
        () => {
          seen.disconnect();
          if (!document.querySelector('.going')) warm();
        },
        soon === 'later' ? 500 : 100
      );
    });
    seen.observe(link.current);
    return () => {
      clearTimeout(timer);
      seen.disconnect();
    };
  }, [soon, warm]);
  return (
    <Link
      {...props}
      ref={link}
      href={href}
      prefetch={false}
      onPointerEnter={warm}
      onTouchStart={warm}
      onFocus={e => {
        // Show more moves the focus by itself, which says nothing about where the reader goes next.
        if (e.currentTarget.matches(':focus-visible')) warm();
      }}
    >
      {children}
      <Pending />
    </Link>
  );
}
