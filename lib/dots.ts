import { subjectCounts, subjectOf } from './subjects';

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
function fill(step: number) {
  const places: { column: number; row: number }[] = [];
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
