'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-screen place-content-center gap-6 bg-gradient-to-br from-gray-900 via-blue-900 to-purple-900 p-4 text-gray-100">
      <h1 className="text-2xl">This page is temporarily unavailable.</h1>
      <button onClick={reset} className="rounded-lg bg-blue-600 px-4 py-2">
        Try again
      </button>
    </main>
  );
}
