const sheets = new Map<string, Promise<string | null>>();

/** A style's name carries its hash, so one reading of it is good for as long as the Worker runs. */
function readStyle(path: string, assets: Fetcher) {
  let sheet = sheets.get(path);
  if (!sheet) {
    sheet = assets
      .fetch('https://nptelprep.in' + path)
      .then(response => (response.ok ? response.text() : null))
      .catch(() => null)
      .then(css => {
        if (css === null) sheets.delete(path);
        return css;
      });
    sheets.set(path, sheet);
  }
  return sheet;
}

export async function inlineStyle(
  link: Pick<Element, 'getAttribute' | 'setAttribute' | 'before'>,
  assets: Fetcher
) {
  const path = link.getAttribute('href');
  if (!path?.startsWith('/_next/static/css/')) return;
  const css = await readStyle(path, assets);
  if (css === null || /<\/style/i.test(css)) return;
  link.before(`<style data-precedence="inline">${css}</style>`, { html: true });
  // React looks for this link and asks for the file if it is gone. A disabled one is not downloaded.
  link.setAttribute('disabled', '');
}

/** The preloads a page asks for, without its styles. */
export function withoutStyles(link: string) {
  return link
    .split(/,\s*(?=<)/)
    .filter(part => !/;\s*as="?style"?/i.test(part))
    .join(', ');
}

/**
 * Sends a page's styles inside it. Nothing shows before they arrive, and on a slow connection
 * asking for them separately takes seconds.
 */
export function inlineStyles(response: Response, assets: Fetcher) {
  if (!response.body || !response.headers.get('content-type')?.startsWith('text/html'))
    return response;
  const page = new HTMLRewriter()
    .on('link[rel="stylesheet"][data-precedence]', {
      element: link => inlineStyle(link, assets),
    })
    .transform(response);
  const headers = new Headers(page.headers),
    link = withoutStyles(headers.get('link') ?? '');
  if (link) headers.set('link', link);
  else headers.delete('link');
  return new Response(page.body, { status: page.status, statusText: page.statusText, headers });
}
