'use client';
import Link, { useLinkStatus } from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, type ComponentProps } from 'react';

function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="going" hidden /> : null;
}

/** A link that fetches its page on hover or touch, so the click itself has nothing to wait for. */
export function Go({
  href,
  soon = false,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, 'href' | 'prefetch'> & {
  href: string;
  /** Fetch once this page has settled, for the places a student goes next. */
  soon?: boolean;
}) {
  const router = useRouter();
  const warm = () => router.prefetch(href, { kind: 'full' });
  useEffect(() => {
    if (!soon) return;
    const id = setTimeout(() => router.prefetch(href, { kind: 'full' }), 300);
    return () => clearTimeout(id);
  }, [soon, href, router]);
  return (
    <Link
      {...props}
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
