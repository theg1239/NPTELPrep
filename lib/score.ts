// The calculator shares no module with the layout. The build would move that module to a file of its
// own, and every page would have one more file to load.
const counted = { 4: 3, 8: 6, 12: 8 };
export type Length = `${keyof typeof counted}`;
/** The boxes as they were typed. Weeks that a shorter course does not have stay in `marks`. */
export type Entry = { length: Length; marks: string[]; exam: string };

export const lengths = [
  ['4', '4 weeks'],
  ['8', '8 weeks'],
  ['12', '12 weeks'],
] as const;
export const blank: Entry = { length: '12', marks: Array<string>(12).fill(''), exam: '' };
const key = 'scoreCalculator';

const certificates = [
  ['Pass', 40],
  ['Elite', 60],
  ['Elite + Silver', 75],
  ['Elite + Gold', 90],
] as const;

/**
 * A mark in thousandths, as a sum of decimals can land just below a limit. It is undefined until
 * there is a digit, and null for anything that is not from 0 to 100.
 */
export function readMark(text: string) {
  const typed = /^(\d*)(?:[.,](\d*))?$/.exec(text.trim());
  if (!typed) return null;
  const [, whole = '', part = ''] = typed;
  if (!whole && !part) return undefined;
  if (Number(whole + '.' + part) > 100) return null;
  return Number(whole) * 1000 + Number(part.slice(0, 3).padEnd(3, '0'));
}

/** Scores go down to one decimal and marks still needed go up, so that neither promises too much. */
function down(amount: number, unit: number) {
  return Math.floor((amount * 10) / unit) / 10;
}
function up(amount: number, unit: number) {
  return Math.ceil((amount * 10) / unit) / 10;
}

function result({ length, marks, exam }: Entry, open: number) {
  const count = counted[length],
    written = readMark(exam) ?? undefined,
    // One point of the final score is worth this many thousandths of a mark in one week.
    point = 4000 * count;
  const weeks = marks
    .slice(0, Number(length))
    .map(mark => readMark(mark) ?? open)
    .sort((a, b) => b - a)
    .slice(0, count)
    .reduce((sum, mark) => sum + mark, 0);
  const enough = weeks >= 10 * point,
    total = weeks + 3 * count * (written ?? 0);
  return {
    /** Out of 25. */
    assignments: down(weeks, point),
    /** The exam mark for each certificate, unless the assignments rule them all out. Over 100 is out of reach. */
    needs: enough
      ? certificates.map(([, score]) =>
          up(Math.max(30 * point, score * point - weeks), 3000 * count)
        )
      : undefined,
    final: written === undefined ? undefined : down(total, point),
    certificate:
      enough && written !== undefined && written >= 40_000
        ? certificates.findLast(([, score]) => total >= score * point)?.[0]
        : undefined,
  };
}

/** The result if no other week is done, and if every week without a mark gets 100. */
export function standing(entry: Entry) {
  return { now: result(entry, 0), best: result(entry, 100_000) };
}

export function loadEntry(): Entry | undefined {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (typeof saved !== 'object' || !saved || !('marks' in saved)) return;
    const { marks } = saved;
    if (!Array.isArray(marks)) return;
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    return {
      length:
        lengths.find(([weeks]) => 'length' in saved && weeks === saved.length)?.[0] ?? blank.length,
      marks: blank.marks.map((_, i) => text(marks[i])),
      exam: text('exam' in saved && saved.exam),
    };
  } catch {
    return;
  }
}

export function saveEntry(entry: Entry) {
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {
    // The calculator works without storage, and only forgets the marks.
  }
}
