'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="wrap">
      <h1 className="solo">This page could not load.</h1>
      <button className="btn" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
