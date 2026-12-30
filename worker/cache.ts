const publicPage =
  /^\/(?:about|courses(?:\/\d{9}(?:\/(?:practice|materials(?:\/[\w-]+)?|videos|study-planner|quiz\/(?:progress|practice|weekly)))?)?|sitemap\.xml|robots\.txt)?$/;

const tracking =
  /^(?:utm_.+|gclid|dclid|fbclid|msclkid|twclid|ttclid|gbraid|wbraid|mc_cid|mc_eid)$/i;

export function hasSessionCookie(headers: Headers) {
  return /(?:^|;\s*)(?:__Secure-)?next-auth\.session-token/i.test(headers.get('cookie') ?? '');
}

export function publicRequest(request: Request) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || !publicPage.test(url.pathname)) return null;
  for (const name of url.searchParams.keys()) if (!tracking.test(name)) return null;
  url.search = '';
  const headers = new Headers(request.headers);
  if (['purpose', 'sec-purpose'].some(name => /\bprefetch\b/i.test(headers.get(name) ?? '')))
    return null;
  if (
    [
      'next-router-segment-prefetch',
      'authorization',
      'rsc',
      'next-router-state-tree',
      'next-action',
      'next-router-prefetch',
    ].some(key => headers.has(key))
  )
    return null;
  if (hasSessionCookie(headers)) return null;
  // A shared render must remain anonymous even if a future component reads cookies.
  headers.delete('cookie');
  return new Request(url, { headers, signal: request.signal });
}

export function canStore(response: Response) {
  return (
    response.status === 200 &&
    !response.headers.has('set-cookie') &&
    /^(text\/html|application\/xml|text\/xml|text\/plain)(?:;|$)/i.test(
      response.headers.get('content-type') ?? ''
    )
  );
}
