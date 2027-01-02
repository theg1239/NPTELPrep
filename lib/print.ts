import type { Question } from './course-data';

/** What apps and mail add to a link to see who follows it. */
export const tracking =
  /^(?:utm_.+|gclid|dclid|fbclid|msclkid|twclid|ttclid|gbraid|wbraid|mc_cid|mc_eid|igsh(?:id)?|mibextid|srsltid)$/i;

/** The address to write on paper, which phones leave out. */
export function printedAddress(href: string) {
  const { host, pathname, searchParams } = new URL(href);
  // An attempt is saved on this device only.
  searchParams.delete('attempt');
  for (const name of [...searchParams.keys()]) if (tracking.test(name)) searchParams.delete(name);
  const query = decodeURIComponent(searchParams.toString());
  return host + (pathname === '/' ? '' : pathname) + (query && '?' + query);
}

/** How much smaller a formula must be on A4 or Letter paper, where the end of it cannot be scrolled to. */
export function paperFit(width: number) {
  // Text on paper is 87.5% of the size the browser is set to, and 106.25% on the screen.
  return Math.min(1, 620 / (width * (87.5 / 106.25)));
}

/** Whether a question is likely to be longer than a page, and has to go on to the next one. */
export function overPage(question: Question, printed: ReadonlySet<string>) {
  const options = question.kind === 'choice' ? question.options : [];
  let height = 50 + options.length * 14;
  for (const { text } of [question, ...options])
    for (const line of text.split('\n')) {
      const shown = line.replace(/\\[A-Za-z]+/g, '-').replace(/<\/?su[bp]>|[{}$^_]/g, '');
      height += line.startsWith('|') ? 36 : 22 * Math.max(1, Math.ceil(shown.length / 95));
    }
  for (const picture of [...(question.figures ?? []), ...options.flatMap(o => o.figure ?? [])])
    height += printed.has(picture.key)
      ? 110
      : Math.min(756, picture.height * Math.min(1, 718 / picture.width));
  return height > 1040;
}

/** What a printed page needs that only its script knows. */
export function preparePrint() {
  document.body.dataset['address'] = printedAddress(location.href);
  // The screen hides the list of flashcards, and what is hidden has no width.
  const cards = document.querySelector<HTMLElement>('.cards > .wrongs');
  cards?.style.setProperty('display', 'block');
  for (const formula of document.querySelectorAll<HTMLElement>('.math.wide')) {
    const fit = paperFit(formula.scrollWidth);
    if (fit < 1) formula.style.setProperty('--fit', fit.toFixed(3));
  }
  cards?.style.removeProperty('display');
}
