import { expect, it } from 'vitest';
import { bySubject, institutes } from '@/lib/directory';
import { courses } from './fixtures';

it('merges known institute spellings and counts lecture-only courses in their subject', () => {
  const groups = institutes([
    { ...courses[0], institute: 'IIT(BHU) Varanasi' },
    { ...courses[1], institute: 'IIT (BHU) Varanasi' },
    { ...courses[0], code: '111123456', institute: 'IIT (BHU) Varanasi' },
    { ...courses[0], institute: 'IIT Hyderabad' },
    { ...courses[1], institute: 'IIIT Hyderabad' },
    { ...courses[0], institute: 'IIT Madras & Google' },
    courses[1],
  ]);
  expect([...groups.keys()]).toEqual(['iit-bhu-varanasi', 'iit-hyderabad', 'iiit-hyderabad']);
  const group = groups.get('iit-bhu-varanasi');
  expect(group?.name).toBe('IIT (BHU) Varanasi');
  expect(bySubject(group?.courses ?? []).map(({ title, rows }) => [title, rows.length])).toEqual([
    ['Computer Science', 2],
    ['Mathematics', 1],
  ]);
});

it('does not guess which institute owns a colliding address', () => {
  expect(
    institutes(['A-B', 'A B', 'A B'].map(institute => ({ ...courses[0], institute }))).size
  ).toBe(0);
});
