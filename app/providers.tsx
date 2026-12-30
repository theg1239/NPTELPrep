'use client';

import { SessionProvider } from 'next-auth/react';
import { createContext, type ReactNode } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { ToastProvider } from '@/components/ui/toast-provider';

export const GoogleEnabled = createContext(false);
export function Providers({
  children,
  googleEnabled,
}: {
  children: ReactNode;
  googleEnabled: boolean;
}) {
  return (
    <GoogleEnabled.Provider value={googleEnabled}>
      <SessionProvider session={googleEnabled ? undefined : null}>
        <ToastProvider>
          {children}
          <Toaster />
        </ToastProvider>
      </SessionProvider>
    </GoogleEnabled.Provider>
  );
}
