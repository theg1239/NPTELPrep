const publicPage =
  /^\/(?:about|courses(?:\/\d{9}(?:\/(?:practice|materials(?:\/[\w-]+)?|videos|study-planner|quiz\/(?:progress|practice|weekly)))?)?|sitemap\.xml|robots\.txt)?$/;

export function publicRequest(request: Request) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.search || !publicPage.test(url.pathname)) return null;
  const headers = new Headers(request.headers);
  if (
    ['authorization', 'rsc', 'next-router-state-tree', 'next-action', 'next-router-prefetch'].some(
      key => headers.has(key)
    )
  )
    return null;
  if (/(?:^|;\s*)(?:__Secure-)?next-auth\.session-token/i.test(headers.get('cookie') ?? ''))
    return null;
  // A shared render must remain anonymous even if a future component reads cookies.
  headers.delete('cookie');
  return new Request(request, { headers });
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
