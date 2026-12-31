import type { Listing } from './catalog';
import { subjectCounts, subjectOf, subjects } from './subjects';

/** The N of the logo, as in `Page`. */
const corners = [
  [0, 26],
  [7, 2],
  [14, 2],
  [21, 15],
  [25, 2],
  [33, 2],
  [26, 26],
  [19, 26],
  [12, 13],
  [8, 26],
] as const;
const left = 0,
  top = 2,
  width = 33,
  height = 24;

function inside(x: number, y: number) {
  let within = false,
    [a, b] = corners[corners.length - 1] ?? [0, 0];
  for (const [c, d] of corners) {
    if (d > y !== b > y && x < ((a - c) * (y - d)) / (b - d) + c) within = !within;
    [a, b] = [c, d];
  }
  return within;
}
type Place = { column: number; row: number };
function fill(step: number) {
  const places: Place[] = [];
  for (let column = 0; (column + 0.5) * step < width; column++)
    for (let row = 0; (row + 0.5) * step < height; row++)
      if (inside(left + (column + 0.5) * step, top + (row + 0.5) * step))
        places.push({ column, row });
  return places;
}

/** Places for `count` dots that together draw the N, from left to right. */
export function layOut(count: number) {
  let small = 0.1,
    large = 8;
  for (let i = 0; i < 18; i++) {
    const step = (small + large) / 2;
    if (fill(step).length >= count) small = step;
    else large = step;
  }
  return {
    places: fill(small).slice(0, count),
    columns: Math.ceil(width / small),
    rows: Math.ceil(height / small),
  };
}

/** Each subject's courses side by side, the largest subject first. */
export function inOrder<T extends { code: string }>(courses: T[]) {
  const order = new Map(subjectCounts(courses).map(([id], i) => [id, i]));
  const rank = (course: T) => {
    const id = subjectOf(course.code);
    return (id && order.get(id)) ?? order.size;
  };
  return [...courses].sort((a, b) => rank(a) - rank(b) || a.code.localeCompare(b.code));
}

export type Measure = 'courses' | 'questions' | 'videos' | 'transcripts';
export function amount(course: Listing, measure: Measure) {
  if (measure === 'courses') return 1;
  if (measure === 'questions') return course.questionCount;
  return measure === 'videos' ? course.videoCount : course.transcriptCount;
}

/** Line widths of the dots, from a course that has none to one that has plenty. */
const widths = [0.28, 0.4, 0.54, 0.68, 0.82, 0.96];

/** The dots as a few paths, each with one colour and size. The more a course has, the larger its dot. */
export function draw(courses: Listing[], places: Place[], measure: Measure) {
  const amounts = courses.map(course => amount(course, measure)),
    some = amounts.filter(n => n > 0).sort((a, b) => a - b),
    // Without this a few very long courses would leave every other dot small.
    plenty = some[Math.floor(some.length * 0.9)] ?? 1,
    lines = new Map<string, Place & { color: string; width: number; none: boolean; d: string }>();
  courses.forEach((course, i) => {
    const place = places[i],
      n = amounts[i] ?? 0,
      id = subjectOf(course.code),
      color = id ? subjects[id].color : 'h0';
    if (!place) return;
    const size = Math.ceil(5 * Math.sqrt(Math.min(1, n / plenty))),
      width = measure === 'courses' ? 0.78 : (widths[size] ?? 1),
      key = color + width,
      last = lines.get(key) ?? { column: 0, row: 0, d: '' },
      // Steps from the last dot repeat, so they compress far better than positions.
      step = `m${place.column - last.column} ${place.row - last.row}h0`;
    lines.set(key, { ...place, color, width, none: n === 0, d: last.d + step });
  });
  return [...lines.values()].map(({ color, width, none, d }) => ({ color, width, none, d }));
}
