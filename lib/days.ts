/** ISO days, such as "2027-01-18", as the site writes them. */
const short = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const weekday = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});
const full = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });

export function shortDay(day: string) {
  return short.format(new Date(day));
}

export function fullDay(day: string) {
  return full.format(new Date(day));
}

/** "20–21 March 2027", or one day when both are the same. */
export function daySpan(first: string, last: string) {
  return full.formatRange(new Date(first), new Date(last));
}

/** "Saturday, 20 March". */
export function weekDay(day: string) {
  return weekday.format(new Date(day));
}

/** The day it is in India, whose midnight ends NPTEL's deadlines. */
export function today() {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
