'use client';
import Link, { useLinkStatus } from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ComponentProps } from 'react';

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="going" hidden /> : null;
}

/** What the browser knows of the connection, which TypeScript's DOM types leave out. */
function connection() {
  const link: unknown = 'connection' in navigator ? navigator.connection : null;
  if (typeof link !== 'object' || link === null) return { saver: false, type: '' };
  return {
    saver: 'saveData' in link && link.saveData === true,
    type: 'effectiveType' in link ? String(link.effectiveType) : '',
  };
}
/** Data saver or a 2G connection. */
export function savingData() {
  const { saver, type } = connection();
  return saver || type.endsWith('2g');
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
   * `later` waits until the page's own downloads are done, and does nothing on a 3G connection.
   */
  soon?: boolean | 'later';
}) {
  const router = useRouter(),
    link = useRef<HTMLAnchorElement>(null);
  const warm = () => {
    if (navigator.onLine) router.prefetch(href, { kind: 'full' });
  };
  useEffect(() => {
    if (!soon || !link.current || savingData()) return;
    if (soon === 'later' && connection().type === '3g') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (!entry?.isIntersecting) return;
      timer = setTimeout(
        () => {
          seen.disconnect();
          if (document.querySelector('.going') || !navigator.onLine) return;
          router.prefetch(href, { kind: 'full' });
        },
        soon === 'later' ? 2000 : 100
      );
    });
    seen.observe(link.current);
    return () => {
      clearTimeout(timer);
      seen.disconnect();
    };
  }, [soon, href, router]);
  return (
    <Link
      {...props}
      ref={link}
      href={href}
      prefetch={false}
      onPointerEnter={warm}
      onTouchStart={warm}
      onFocus={warm}
    >
      {children}
      <Pending />
    </Link>
  );
}
