import { expect, it } from 'vitest';
import { paperFit, printedAddress } from '@/lib/print';

it('writes the address of a printed page without what an app added to it', () => {
  const site = 'https://nptelprep.in';
  expect(printedAddress(site + '/')).toBe('nptelprep.in');
  expect(printedAddress(site + '/courses/106106126/week/2/answers?fbclid=IwAR0&igsh=Mz#q4')).toBe(
    'nptelprep.in/courses/106106126/week/2/answers'
  );
  expect(printedAddress(site + '/courses/106106126/flashcards?week=2&utm_source=whatsapp')).toBe(
    'nptelprep.in/courses/106106126/flashcards?week=2'
  );
  expect(printedAddress(site + '/courses/106106126/quiz?weeks=1%2C2&count=10')).toBe(
    'nptelprep.in/courses/106106126/quiz?weeks=1,2&count=10'
  );
});

it('makes only a formula wider than the paper smaller', () => {
  expect(paperFit(500, 16)).toBe(1);
  expect(paperFit(1240, 16)).toBe(0.5);
  // The same formula on a screen with text at 200%.
  expect(paperFit(2480, 32)).toBe(0.5);
});
