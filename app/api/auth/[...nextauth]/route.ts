import NextAuth from 'next-auth';
import type { NextRequest } from 'next/server';
import { lifetime } from '@/worker/lifetime';
import { authOptions, googleEnabled } from '@/lib/auth';

async function handler(request: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
  if (!googleEnabled()) {
    const path = (await context.params).nextauth.join('/');
    if (request.method === 'GET' && (path === 'session' || path === 'providers'))
      return Response.json({});
    return new Response(null, { status: 404 });
  }
  const response = await NextAuth(authOptions())(request, context);
  if (lifetime.getStore()?.sessionFailed)
    return Response.json({ message: 'Sign-in is temporarily unavailable.' }, { status: 503 });
  return response;
}

export { handler as GET, handler as POST };
