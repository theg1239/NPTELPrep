'use client';
import { useEffect, useState } from 'react';
import { Go } from '@/components/go';
import { Notice } from '@/components/shell';

const key = 'reloaded';
/** A tab from before an update, or a dropped request, is fixed by loading the page afresh. */
function retry() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(key)) < 30_000) return false;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return false;
  }
  location.reload();
  return true;
}

export default function ErrorPage() {
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!retry()) fail(true);
    // Without a connection the reload is called off, and this page is shown again.
    const shown = () => fail(true);
    window.addEventListener('pageshow', shown);
    return () => window.removeEventListener('pageshow', shown);
  }, []);
  if (!failed) return null;
  return (
    <Notice icon="redo" title="This page didn’t load" text="Check your connection, then try again.">
      <button className="btn" onClick={() => location.reload()}>
        Try again
      </button>
      <Go className="btn quiet" href="/">
        Go home
      </Go>
    </Notice>
  );
}
