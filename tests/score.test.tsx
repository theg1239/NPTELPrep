import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Calculator } from '@/app/score-calculator/calculator';
import { blank, loadEntry, readMark, standing, type Length } from '@/lib/score';

vi.mock('next/navigation', () => ({ useRouter: () => ({}) }));
afterEach(() => {
  vi.unstubAllGlobals();
});

function score(length: Length, weeks: (number | string)[], exam: number | string = '') {
  const marks = blank.marks.map((_, i) => String(weeks[i] ?? ''));
  return standing({ length, marks, exam: String(exam) });
}
const all = (length: Length, mark: number | string, exam?: number | string) =>
  score(length, Array<number | string>(Number(length)).fill(mark), exam).now;

it('reads marks from 0 to 100 with decimals, and tells an empty box from a wrong one', () => {
  expect(['0', '100', '87.5', ' 7,25 ', '.5', '80.', '100.00'].map(readMark)).toEqual([
    0, 100_000, 87_500, 7_250, 500, 80_000, 100_000,
  ]);
  expect(['', ' ', '.'].map(readMark)).toEqual([undefined, undefined, undefined]);
  for (const wrong of ['101', '100.0001', '-5', '8/10', '80%', 'ab', '1.2.3', '1e2'])
    expect(readMark(wrong), wrong).toBeNull();
});

it('counts the best 3, 6 or 8 weeks', () => {
  expect(score('4', [100, 100, 100, 0]).now.assignments).toBe(25);
  expect(score('4', [0, 90, 60, 30]).now.assignments).toBe(15);
  expect(score('8', [0, 0, 80, 80, 80, 80, 80, 80]).now.assignments).toBe(20);
  expect(score('12', [0, 0, 0, 0, 80, 80, 80, 80, 80, 80, 80, 80]).now.assignments).toBe(20);
  // Marks left from a longer course are not part of a shorter one.
  expect(score('4', [40, 40, 40, 40, 100, 100, 100]).now.assignments).toBe(10);
});

it('works out the examples in the guides', () => {
  expect(all('12', 84, 68)).toMatchObject({ assignments: 21, final: 72, certificate: 'Elite' });
  const low = all('12', 32, 76);
  expect(low).toMatchObject({ assignments: 8, final: 65 });
  expect([low.certificate, low.needs]).toEqual([undefined, undefined]);
  expect(all('12', 100, 36)).toMatchObject({ assignments: 25, final: 52, certificate: undefined });
  // 21.875 and 9.375, which the guide rounds to 21.88 and 9.38.
  expect(score('12', Array<number>(7).fill(100)).now.assignments).toBe(21.8);
  expect(score('12', [100, 100, 100]).now.assignments).toBe(9.3);
  // The table of exam marks, in whole marks.
  for (const [half, elite, silver] of [
    [10, 67, 87],
    [15, 60, 80],
    [20, 54, 74],
    [24, 48, 68],
  ] as const) {
    const needs = all('12', half * 4).needs ?? [];
    expect(needs.slice(0, 3).map(Math.ceil), half + ' / 25').toEqual([40, elite, silver]);
  }
});

it('needs 40 in both halves, whatever the total', () => {
  for (const length of ['4', '8', '12'] as const) {
    expect(all(length, 40, 40)).toMatchObject({ final: 40, certificate: 'Pass' });
    expect(all(length, 39.9, 100).certificate).toBeUndefined();
    expect(all(length, 39.9).assignments).toBe(9.9);
    expect(all(length, 39.999, 100)).toMatchObject({ assignments: 9.9, needs: undefined });
    expect(all(length, 100, 39.9).certificate).toBeUndefined();
    expect(all(length, 100, 39.999).certificate).toBeUndefined();
  }
});

it('gives a certificate from exactly 60, 75 and 90, and no sooner', () => {
  for (const [exam, final, certificate] of [
    [60, 60, 'Elite'],
    [59.9, 59.9, 'Pass'],
    [80, 75, 'Elite + Silver'],
    [79.99, 74.9, 'Elite'],
    [100, 90, 'Elite + Gold'],
    [99.999, 89.9, 'Elite + Silver'],
  ] as const)
    expect(all('12', 60, exam), String(exam)).toMatchObject({ final, certificate });
});

it('names an exam mark that is enough for each certificate, while a tenth less is not', () => {
  const order = ['Pass', 'Elite', 'Elite + Silver', 'Elite + Gold'];
  for (const length of ['4', '8', '12'] as const)
    for (let mark = 40; mark <= 100; mark += 0.7) {
      const week = mark.toFixed(1);
      all(length, week).needs?.forEach((need, i) => {
        if (need > 100) {
          expect(order.indexOf(all(length, week, 100).certificate ?? '')).toBeLessThan(i);
          return;
        }
        const got = (exam: number) =>
          order.indexOf(all(length, week, exam.toFixed(1)).certificate ?? '');
        expect(got(need), `${length} weeks of ${week}, ${need}`).toBeGreaterThanOrEqual(i);
        expect(got(need - 0.1), `${length} weeks of ${week}, under ${need}`).toBeLessThan(i);
      });
    }
});

it('puts Gold out of reach below 15 of 25', () => {
  expect(all('12', 60).needs?.[3]).toBe(100);
  expect(all('12', 59.9).needs?.[3]).toBeGreaterThan(100);
});

it('counts weeks without a mark as nothing so far and as 100 at best', () => {
  const { now, best } = score('12', [80, 90, 70, 60, 0, 0], 68);
  expect(now).toMatchObject({ assignments: 9.3, certificate: undefined, needs: undefined });
  expect(best).toMatchObject({ assignments: 24, certificate: 'Elite + Silver' });
  // A mark that cannot be read is not done yet either.
  expect(score('12', [80, 90, 70, 60, '200'], 68)).toEqual(score('12', [80, 90, 70, 60], 68));
  // Without any week left that could add to it, both are the same.
  const done = score('12', [...Array<number>(8).fill(100)], 50);
  expect(done.best).toEqual(done.now);
});

it('restores what was typed, and starts empty with broken or refused storage', () => {
  const entry = { length: '8', marks: [...blank.marks].fill('87.5', 0, 3), exam: '8x' } as const;
  const saved = new Map([['scoreCalculator', JSON.stringify(entry)]]);
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved) });
  expect(loadEntry()).toEqual(entry);
  saved.set('scoreCalculator', '{"length":"5","marks":[90,"80"]}');
  expect(loadEntry()).toEqual({ ...blank, marks: ['', '80', ...blank.marks.slice(2)] });
  saved.set('scoreCalculator', '{"marks":"80"}');
  expect(loadEntry()).toBeUndefined();
  vi.stubGlobal('localStorage', {
    getItem() {
      throw new Error('refused');
    },
  });
  expect(loadEntry()).toBeUndefined();
});

it('is readable before its script runs, with a name on every box', () => {
  const html = renderToStaticMarkup(<Calculator />);
  const names = Array.from(html.matchAll(/<label>(.*?)<input/g), ([, label = '']) =>
    label.replace(/<[^>]+>/g, '')
  );
  expect(names).toEqual([...blank.marks.map((_, i) => 'Week ' + (i + 1)), 'Exam out of 100']);
  expect(html.match(/inputMode="decimal"/gi)).toHaveLength(13);
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  expect(text).toContain('You need 10 / 25 in assignments');
  expect(text).toContain('With 100 in the rest 40 46.7 66.7 86.7');
});
