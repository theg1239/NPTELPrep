const publicPage =
  /^\/(?:about|courses(?:\/\d{9}(?:\/(?:practice|flashcards|lectures|study-planner|week\/\d{1,9}))?)?|sitemap\.xml|robots\.txt)?$/;

/** The one parameter that picks a shared page: a subject in the course list, with one spelling. */
function subjectOnly(url: URL) {
  const values = url.searchParams.getAll('subject');
  return url.pathname === '/courses' && values.length === 1 && /^\d{3}$/.test(values[0] ?? '');
}

// What vinext varies an in-app page load on. The key carries them, so one page's answer can never
// serve another layout state.
const varying = [
  'x-vinext-rsc-state-fingerprint',
  'x-vinext-mounted-layouts',
  'x-vinext-mounted-slots',
  'x-vinext-interception-context',
  'x-vinext-interception-id',
  'x-vinext-rsc-render-mode',
  'next-url',
];

/** An in-app page load that is the same for every signed-out visitor, with its cache key. */
export function publicLoad(request: Request) {
  const url = new URL(request.url);
  const { headers: given } = request;
  if (request.method !== 'GET' || !publicPage.test(url.pathname) || given.get('rsc') !== '1')
    return null;
  const names = [...url.searchParams.keys()].filter(
    name => !(name === 'subject' && subjectOnly(url))
  );
  if (names.join() !== '_rsc') return null;
  if (
    [
      'authorization',
      'next-action',
      'next-router-prefetch',
      'next-router-segment-prefetch',
      'next-router-state-tree',
    ].some(key => given.has(key)) ||
    hasSessionCookie(given)
  )
    return null;
  const headers = new Headers(given);
  headers.delete('cookie');
  const key = new URL(url);
  for (const name of varying) key.searchParams.set(name, given.get(name) ?? '');
  return { key: key.href, request: new Request(url, { headers, signal: request.signal }) };
}

const tracking =
  /^(?:utm_.+|gclid|dclid|fbclid|msclkid|twclid|ttclid|gbraid|wbraid|mc_cid|mc_eid)$/i;

export function hasSessionCookie(headers: Headers) {
  return /(?:^|;\s*)(?:__Secure-)?next-auth\.session-token/i.test(headers.get('cookie') ?? '');
}

export function publicRequest(request: Request) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || !publicPage.test(url.pathname)) return null;
  const subject = subjectOnly(url) ? url.searchParams.get('subject') : null;
  for (const name of url.searchParams.keys())
    if (!tracking.test(name) && !(name === 'subject' && subject)) return null;
  url.search = subject ? '?subject=' + subject : '';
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
    /^(text\/html|text\/x-component|application\/xml|text\/xml|text\/plain)(?:;|$)/i.test(
      response.headers.get('content-type') ?? ''
    )
  );
}
