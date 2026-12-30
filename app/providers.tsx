'use client';

import { SessionProvider, useSession } from 'next-auth/react';
import { createContext, useEffect, useState, type ReactNode } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { ToastProvider } from '@/components/ui/toast-provider';

export const GoogleEnabled = createContext(false);
function SessionNotice() {
  const { status } = useSession();
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (status !== 'unauthenticated') return;
    // NextAuth returns null for both an expired session and a failed lookup.
    const controller = new AbortController();
    fetch('/api/auth/session', { signal: controller.signal, cache: 'no-store' })
      .then(response => setUnavailable(!response.ok))
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      });
    return () => controller.abort();
  }, [status]);
  if (status !== 'unauthenticated' || !unavailable) return null;
  return <p role="status">Sign-in is temporarily unavailable. Please try again later.</p>;
}

export function Providers({
  children,
  googleEnabled,
  hadSession,
}: {
  children: ReactNode;
  googleEnabled: boolean;
  hadSession: boolean;
}) {
  return (
    <GoogleEnabled.Provider value={googleEnabled}>
      <SessionProvider {...(googleEnabled ? {} : { session: null })}>
        {hadSession && <SessionNotice />}
        <ToastProvider>
          {children}
          <Toaster />
        </ToastProvider>
      </SessionProvider>
    </GoogleEnabled.Provider>
  );
}
