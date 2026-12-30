'use client';
import Link, { useLinkStatus } from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type ComponentProps } from 'react';

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="going" hidden /> : null;
}

/** Data saver or a slow connection, which TypeScript's DOM types leave out. */
export function savingData() {
  const link: unknown = 'connection' in navigator ? navigator.connection : null;
  if (typeof link !== 'object' || link === null) return false;
  if ('saveData' in link && link.saveData === true) return true;
  if (
    'effectiveType' in link &&
    typeof link.effectiveType === 'string' &&
    link.effectiveType !== '4g'
  )
    return true;
  if (
    'downlink' in link &&
    typeof link.downlink === 'number' &&
    link.downlink > 0 &&
    link.downlink < 2.5
  )
    return true;
  if ('rtt' in link && typeof link.rtt === 'number' && link.rtt >= 150) return true;
  return false;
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
   * `later` waits until the page's own downloads are done.
   */
  soon?: boolean | 'later';
}) {
  const router = useRouter(),
    link = useRef<HTMLAnchorElement>(null);
  const warm = () => router.prefetch(href, { kind: 'full' });
  useEffect(() => {
    if (!soon || !link.current || savingData()) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let seen: IntersectionObserver | undefined;
    const observe = () => {
      if (!link.current) return;
      seen = new IntersectionObserver(([entry]) => {
        clearTimeout(timer);
        if (!entry?.isIntersecting) return;
        timer = setTimeout(
          () => {
            seen?.disconnect();
            if (document.querySelector('.going')) return;
            router.prefetch(href, { kind: 'full' });
          },
          soon === 'later' ? 2000 : 100
        );
      });
      seen.observe(link.current);
    };
    if (document.readyState === 'complete') observe();
    else window.addEventListener('load', observe, { once: true });
    return () => {
      window.removeEventListener('load', observe);
      clearTimeout(timer);
      seen?.disconnect();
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
