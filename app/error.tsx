'use client';
import Link from 'next/link';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap">
      <h1 className="solo">This page could not load.</h1>
      <Link prefetch={false} className="btn" href="/">
        Go home
      </Link>{' '}
      <button className="btn" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
