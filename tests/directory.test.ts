import { expect, it } from 'vitest';
import { people } from '@/lib/catalog';
import {
  bySubject,
  courseLinks,
  institutes,
  professors,
  relatedCourses,
  sameLists,
} from '@/lib/directory';
import { subjectOf } from '@/lib/subjects';
import { courses } from './fixtures';

it('merges known institute spellings, counts by subject and skips short lists', () => {
  const groups = institutes([
    { ...courses[0], institute: 'IIT(BHU) Varanasi' },
    { ...courses[1], institute: 'IIT (BHU) Varanasi' },
    { ...courses[0], code: '111123456', institute: 'IIT (BHU) Varanasi' },
    ...taught('Prof. A Rao', 'IIT Hyderabad'),
    ...taught('Prof. A Rao', 'IIIT Hyderabad', 2),
    ...taught('Prof. A Rao', 'IIT Madras & Google'),
  ]);
  expect([...groups.keys()]).toEqual(['iit-bhu-varanasi', 'iit-hyderabad']);
  const group = groups.get('iit-bhu-varanasi');
  expect(group?.name).toBe('IIT (BHU) Varanasi');
  expect(
    bySubject(group?.courses ?? [], c => subjectOf(c.code)).map(({ title, rows }) => [
      title,
      rows.length,
    ])
  ).toEqual([
    ['Computer Science', 2],
    ['Mathematics', 1],
  ]);
  expect(people({ ...courses[0], professor: 'Prof. A Rao', institute: 'IIT Bhubaneshwar' })).toBe(
    'Prof. A Rao, IIT Bhubaneswar'
  );
  expect(people({ ...courses[0], professor: 'Prof. A Rao', institute: 'IIITB' })).toBe(
    'Prof. A Rao, IIIT Bangalore'
  );
});

it('does not guess which institute owns a colliding address', () => {
  expect(
    institutes(['A-B', 'A B', 'A B', 'A B'].map(institute => ({ ...courses[0], institute }))).size
  ).toBe(0);
});

function taught(professor: string, institute = 'IIT Madras', count = 3) {
  return Array.from({ length: count }, (_, i) => ({
    ...courses[0],
    code: String(106106126 + i),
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
    'Multifaculty',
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

it('includes apostrophe and mononymous titled teachers in profiles', () => {
  const groups = institutes([
    ...taught('Prof. Shalabh', 'IIT Kanpur', 3),
    ...taught("Prof. Meenakshi D'souza", 'IIIT Bangalore', 3).map((c, i) => ({
      ...c,
      code: String(106101160 + i),
    })),
  ]);
  const pages = professors(groups);
  expect(pages.get('shalabh-iit-kanpur')?.name).toBe('Shalabh');
  expect(pages.get('meenakshi-d-souza-iiit-bangalore')?.name).toBe("Meenakshi D'Souza");
});

it('links only profiles that list this particular course', () => {
  const rows = taught('Prof. A Rao, Prof. B Kumar');
  const links = courseLinks(courses[0], [
    ...rows,
    ...taught('Prof. C Jain', 'IIT Delhi').map(c => ({ ...c, code: '111' + c.code.slice(3) })),
  ]);
  expect(links.teachers.map(t => t.path)).toEqual([
    '/professors/a-rao-iit-madras',
    '/professors/b-kumar-iit-madras',
  ]);
  expect(links.institute?.path).toBe('/institutes/iit-madras');
});

it('finds the pages that repeat the list of another, and keeps the first teacher', () => {
  const copies = (credits: string[]) => [
    ...sameLists(
      institutes(
        credits.map((professor, i) => ({
          ...courses[0],
          code: String(106106126 + i),
          professor,
          institute: 'IIT Madras',
        }))
      )
    ),
  ];
  const both = 'Prof. A Rao, Prof. B Kumar',
    first = '/professors/a-rao-iit-madras';
  expect(copies([both, both, both])).toEqual([
    ['/professors/b-kumar-iit-madras', first],
    ['/institutes/iit-madras', first],
  ]);
  expect(copies([both, both, both, 'Prof. B Kumar'])).toEqual([
    ['/institutes/iit-madras', '/professors/b-kumar-iit-madras'],
  ]);
  expect(copies([both, both, both, 'Prof. B Kumar', 'Prof. C Jain'])).toEqual([]);
});

it('ranks shared title words within the subject, ignoring repeated words and the current course', () => {
  const course = courses[0];
  const rows = [
    course,
    { ...course, code: '111106001' },
    { ...course, code: '106106001', name: 'Data and data', popularity: 100 },
    { ...course, code: '106106002', name: 'Data structures' },
    { ...course, code: '106106003', name: 'Graphs and trees' },
    { ...course, code: '106106004', name: 'Programming' },
  ];
  expect(relatedCourses(course, rows, []).map(c => c.code)).toEqual([
    '106106002',
    '106106001',
    '106106004',
  ]);
});

it('leads to every course of the same name, also in another subject, those with questions first', () => {
  const course = courses[0],
    other = (code: string, questionCount: number, popularity = 0) => ({
      ...course,
      code,
      questionCount,
      popularity,
    });
  const same = [other('111106001', 0, 9), other('111106002', 5), other('117106001', 0)],
    close = { ...course, code: '106106002', name: 'Data structures' };
  const codes = (namesakes: typeof same) =>
    relatedCourses(course, [course, close, ...same], namesakes).map(c => c.code);
  expect(codes(same)).toEqual(['111106002', '111106001', '117106001']);
  expect(codes(same.slice(0, 1))).toEqual(['111106001', '106106002']);
});

it('capitalizes lowercase surnames without changing initials or surname particles', () => {
  const rows = taught('Prof. A. sarkar, Prof. B van Meer');
  expect(courseLinks(courses[0], rows).teachers.map(t => t.name)).toEqual([
    'A Sarkar',
    'B van Meer',
  ]);
});

it('lists courses with questions first and by popularity on institute and professor pages', () => {
  const rows = [
    {
      ...courses[1],
      code: '106106001',
      professor: 'Prof. A Rao',
      institute: 'IIT Kanpur',
      popularity: 50,
      questionCount: 0,
    },
    {
      ...courses[0],
      code: '106106002',
      professor: 'Prof. A Rao',
      institute: 'IIT Kanpur',
      popularity: 5,
      questionCount: 10,
    },
    {
      ...courses[0],
      code: '106106003',
      professor: 'Prof. A Rao',
      institute: 'IIT Kanpur',
      popularity: 20,
      questionCount: 10,
    },
  ];
  const groups = institutes(rows);
  expect(groups.get('iit-kanpur')?.courses.map(c => c.code)).toEqual([
    '106106003',
    '106106002',
    '106106001',
  ]);
  expect(
    professors(groups)
      .get('a-rao-iit-kanpur')
      ?.courses.map(c => c.code)
  ).toEqual(['106106003', '106106002', '106106001']);
});

it('puts one teacher on one page however their name is written', () => {
  const pages = (...credits: string[]) =>
    [
      ...professors(
        institutes(
          credits.map((professor, i) => ({
            ...courses[0],
            code: String(106106126 + i),
            professor,
            institute: 'IIT Kanpur',
          }))
        )
      ).values(),
    ].map(p => [p.name, p.courses.length]);
  expect(
    pages('Prof. Aditya K. Jagannatham', 'Prof. Aditya Jagannatham', 'Prof. Aditya K Jagannatham')
  ).toEqual([['Aditya K Jagannatham', 3]]);
  expect(pages('Prof. G. K. Rao', 'Prof. GK Rao', 'Prof. Rao G K')).toEqual([['G K Rao', 3]]);
  // Two people, and no way to tell whose the last course is.
  expect(pages('Prof. Anil K Sharma', 'Prof. Anil R Sharma', 'Prof. Anil Sharma')).toEqual([]);
});
