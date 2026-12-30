import NextAuth from 'next-auth';
import type { NextRequest } from 'next/server';
import { authOptions, googleEnabled } from '@/lib/auth';

async function handler(request: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
  if (!googleEnabled()) {
    const path = (await context.params).nextauth.join('/');
    if (request.method === 'GET' && (path === 'session' || path === 'providers'))
      return Response.json({});
    return new Response(null, { status: 404 });
  }
  return NextAuth(authOptions())(request, context);
}

export { handler as GET, handler as POST };
