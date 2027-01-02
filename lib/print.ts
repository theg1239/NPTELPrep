/** What apps and mail add to a link to see who follows it. */
export const tracking =
  /^(?:utm_.+|gclid|dclid|fbclid|msclkid|twclid|ttclid|gbraid|wbraid|mc_cid|mc_eid|igsh(?:id)?|mibextid|srsltid)$/i;

/** The address to write on paper, which phones leave out. */
export function printedAddress(href: string) {
  const { host, pathname, searchParams } = new URL(href);
  for (const name of [...searchParams.keys()]) if (tracking.test(name)) searchParams.delete(name);
  const query = decodeURIComponent(searchParams.toString());
  return host + (pathname === '/' ? '' : pathname) + (query && '?' + query);
}

/** How much smaller a formula must be on A4 or Letter paper, where the end of it cannot be scrolled to. */
export function paperFit(width: number, rootSize: number) {
  return Math.min(1, 620 / ((width * 16) / rootSize));
}

/** What a printed page needs that only its script knows. */
export function preparePrint() {
  document.body.dataset['address'] = printedAddress(location.href);
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
  // The screen hides the list of flashcards, and what is hidden has no width.
  const cards = document.querySelector<HTMLElement>('.cards > .wrongs');
  cards?.style.setProperty('display', 'block');
  for (const formula of document.querySelectorAll<HTMLElement>('.math.wide')) {
    const fit = paperFit(formula.scrollWidth, root);
    if (fit < 1) formula.style.setProperty('--fit', fit.toFixed(3));
  }
  cards?.style.removeProperty('display');
}
