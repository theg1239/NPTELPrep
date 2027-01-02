import { expect, it } from 'vitest';
import type { Listing } from '@/lib/catalog';
import { apart, namesakes, sharedNames } from '@/lib/namesakes';

const course = (
  code: string,
  professor: string,
  institute = 'IIT Delhi',
  videoCount = 40,
  name = 'Computer Architecture'
): Listing => ({
  code,
  name,
  professor,
  institute,
  videoCount,
  questionCount: 10,
  transcriptCount: 0,
  popularity: 0,
});
/** What tells each of these courses from the rest. */
function told(...courses: Listing[]) {
  return courses.map(c => {
    const { who, again } = apart(c, namesakes(c, courses));
    return [who, again].filter(Boolean).join(', ');
  });
}

it('finds the courses whose names students read as the same', () => {
  const names = [
    'NOC:Mechanics of solids',
    'Solid Mechanics',
    'Advanced Solid Mechanics',
    'Computer Organisation & Architecture',
    'Computer Organization and Architecture',
    'Real Analysis - I',
    'Real Analysis - II',
    'Mathematical Methods in Physics 1',
    'Mathematical Methods In Physics -I',
  ];
  const rows = names.map((name, i) => course(String(106106001 + i), '', '', 0, name));
  const shared = sharedNames(rows).map(c => c.name);
  expect(new Set(shared)).toEqual(
    new Set([names[0], names[1], names[3], names[4], names[7], names[8]])
  );
});

it('tells courses apart by institute, as students do, and by teacher within one institute', () => {
  expect(
    told(course('1', 'Prof. Madhu Mutyam', 'IIT Madras'), course('2', 'Prof. Anshul Kumar'))
  ).toEqual(['IIT Madras', 'IIT Delhi']);
  expect(
    told(
      course('1', 'Prof. Madhu Mutyam', 'IIT Madras'),
      course('2', 'Prof. Anshul Kumar'),
      course('3', 'Prof. Smruti Ranjan Sarangi')
    )
  ).toEqual(['IIT Madras', 'Prof. Kumar', 'Prof. Sarangi']);
});

it('writes a teacher the way the credit allows', () => {
  const beside = (professor: string, other = 'Prof. Anshul Kumar') =>
    told(course('1', professor), course('2', other))[0];
  expect(beside('Dr. V. Shankar')).toBe('Dr. Shankar');
  expect(beside('Prof. Anand T. N. C.')).toBe('Prof. Anand');
  expect(beside('Prof. S. C. Dutta Roy')).toBe('Prof. Dutta Roy');
  // Only the one who does not teach the other course tells them apart.
  expect(beside('Prof. Anshul Kumar, Prof. P. A. Ramakrishna')).toBe('Prof. Ramakrishna');
  expect(beside('Prof. Sourav Mukhopadhyay', 'Dr. Debdeep Mukhopadhyay')).toBe(
    'Prof. Sourav Mukhopadhyay'
  );
  // The same initials do not make them one person.
  expect(beside('Prof. Shouribrata Chatterjee', 'Prof. S. C. Dutta Roy')).toBe('Prof. Chatterjee');
});

it('uses the teacher where the institute is too long for a title', () => {
  const school = 'Chennai Mathematical Institute';
  expect(
    told(course('1', 'Prof. Madhavan Mukund', school), course('2', 'Prof. Anshul Kumar'))
  ).toEqual(['Prof. Mukund', 'IIT Delhi']);
});

it('counts the lectures of a course its teacher recorded twice, however the name is written', () => {
  for (const [one, two] of [
    ['Prof. T V Prabhakar', 'Prof. Prabhakar T V'],
    ['Dr J Maiti', 'Prof. Jhareswar Maiti'],
    ['Prof. Dharmaraja', 'Dr. S. Dharmaraja'],
  ] as const)
    expect(told(course('1', one, 'IIT Delhi', 31), course('2', two, 'IIT Delhi', 52))).toEqual([
      '31 lectures',
      '52 lectures',
    ]);
  expect(
    told(
      course('1', 'Prof. S. Chakraborty', 'IIT Kharagpur', 43),
      course('2', 'Prof. Suman Chakraborty', 'IIT Kharagpur', 60),
      course('3', 'Dr. K. M. Singh', 'IIT Roorkee', 43)
    )
  ).toEqual(['IIT Kharagpur, 43 lectures', 'IIT Kharagpur, 60 lectures', 'IIT Roorkee']);
});

it('claims no difference that the catalogue does not show', () => {
  expect(told(course('1', 'Prof. A Rao'), course('2', 'Prof. A Rao'))).toEqual(['', '']);
  expect(told(course('1', ''), course('2', ''))).toEqual(['', '']);
});
