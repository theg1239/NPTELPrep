import type { DefaultSession, NextAuthOptions } from 'next-auth';
import { getServerSession } from 'next-auth/next';
import GoogleProvider from 'next-auth/providers/google';
import { PrismaAdapter } from '@next-auth/prisma-adapter';
import { database } from './prisma';

declare module 'next-auth' {
  interface Session {
    user: { id: string; isAdmin: boolean } & DefaultSession['user'];
  }
}

export function isAdmin(email?: string | null) {
  return Boolean(
    email?.trim() &&
    process.env['ADMIN_EMAILS']
      ?.split(',')
      .some(value => value.trim().toLowerCase() === email.trim().toLowerCase())
  );
}

export function authOptions(): NextAuthOptions {
  const clientId = process.env['GOOGLE_CLIENT_ID'];
  const clientSecret = process.env['GOOGLE_CLIENT_SECRET'];
  if (!clientId || !clientSecret) throw new Error('Google sign-in is disabled');
  return {
    adapter: PrismaAdapter(database()),
    providers: [GoogleProvider({ clientId, clientSecret })],
    callbacks: {
      session({ session, user }) {
        session.user.id = user.id;
        session.user.isAdmin = isAdmin(user.email);
        return session;
      },
    },
  };
}

export function googleEnabled() {
  return Boolean(process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET']);
}

export function session() {
  if (!googleEnabled()) return null;
  return getServerSession(authOptions());
}
