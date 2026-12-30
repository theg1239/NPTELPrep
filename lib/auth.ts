import type { DefaultSession, NextAuthOptions } from 'next-auth';
import { getServerSession } from 'next-auth/next';
import GoogleProvider from 'next-auth/providers/google';
import { PrismaAdapter } from '@next-auth/prisma-adapter';
import { lifetime } from '@/worker/lifetime';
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
    logger: {
      error(code) {
        const request = lifetime.getStore();
        if (request && code === 'SESSION_ERROR') request.sessionFailed = true;
        console.error('Authentication failed', code);
      },
    },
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

export async function session() {
  if (!googleEnabled()) return null;
  const result = await getServerSession(authOptions());
  if (lifetime.getStore()?.sessionFailed) throw new Error('Sign-in is temporarily unavailable.');
  return result;
}
