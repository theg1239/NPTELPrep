import { expect, test } from 'vitest';
import type { Listing } from '@/lib/catalog';
import { draw, inOrder, layOut } from '@/lib/dots';

test.each([1, 40, 2882, 5000])('gives each of %i courses its own dot inside the drawing', count => {
  const { places, columns, rows } = layOut(count);
  expect(places).toHaveLength(count);
  expect(new Set(places.map(p => p.column + ' ' + p.row)).size).toBe(count);
  expect(places.every(p => p.column < columns && p.row < rows)).toBe(true);
});
test('keeps a subject together, the largest first, and loses no course', () => {
  const codes = ['105105105', '999000001', '112112002', '105105101', '112112001', '112112003'];
  expect(inOrder(codes.map(code => ({ code }))).map(c => c.code)).toEqual([
    '112112001',
    '112112002',
    '112112003',
    '105105101',
    '105105105',
    '999000001',
  ]);
});

const course = (code: string, questionCount: number): Listing => ({
  code,
  name: code,
  professor: null,
  institute: null,
  questionCount,
  videoCount: 0,
  transcriptCount: 0,
  popularity: 0,
});
test('draws every course once, larger the more it has', () => {
  const courses = [0, 5, 50, 100, 100].map((n, i) => course('10610600' + i, n)),
    { places } = layOut(courses.length);
  const dots = (lines: ReturnType<typeof draw>) =>
    lines.reduce((n, { d }) => n + d.split('h0').length - 1, 0);
  const lines = draw(courses, places, 'questions');
  expect(dots(lines)).toBe(5);
  expect(lines.map(line => line.width)).toEqual(
    [...new Set(lines.map(line => line.width))].sort((a, b) => a - b)
  );
  expect(lines.map(line => line.none)).toEqual([true, false, false, false]);
  expect(draw(courses, places, 'courses')).toHaveLength(1);
});
