import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="wrap">
      <h1 className="solo">Page not found</h1>
      <Link prefetch={false} className="btn" href="/">
        Go home
      </Link>
    </main>
  );
}
