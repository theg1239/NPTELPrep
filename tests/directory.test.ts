import { expect, it } from 'vitest';
import { bySubject, institutes, professors } from '@/lib/directory';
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

function taught(professor: string, institute = 'IIT Madras', count = 3) {
  return Array.from({ length: count }, (_, i) => ({
    ...courses[0],
    code: String(106106000 + i),
    professor,
    institute,
  }));
}

it('separates namesakes and counts distinct courses including clearly credited co-teachers', () => {
  const groups = institutes([
    ...taught('Prof. A. Rao, Dr. B Kumar'),
    ...taught('Dr. A Rao', 'IIT Bombay'),
    ...taught('Prof. A Rao', 'IIT Delhi', 2),
  ]);
  const pages = professors(groups);
  expect([...pages.keys()]).toEqual(['a-rao-iit-madras', 'b-kumar-iit-madras', 'a-rao-iit-bombay']);
  expect(pages.get('a-rao-iit-madras')?.courses).toHaveLength(3);
});

it('skips collective, repeated and ambiguous names and missing affiliations', () => {
  for (const credit of [
    'Multi Faculty',
    'Prof. A Rao and B Kumar',
    'Prof. A Rao, Prof. A. Rao',
    'Prof. R',
    'Team NPTEL',
    'Prof. A Rao, others',
  ]) {
    expect(professors(institutes(taught(credit))).size).toBe(0);
  }
  expect(professors(institutes(taught('Prof. A Rao', ''))).size).toBe(0);
});
