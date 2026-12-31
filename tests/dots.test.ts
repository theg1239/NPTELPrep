import { expect, test } from 'vitest';
import { inOrder, layOut } from '@/lib/dots';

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
