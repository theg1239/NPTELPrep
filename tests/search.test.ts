import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  asksForAnswers,
  askedWeek,
  closeCourses,
  indexRow,
  namesNoCourse,
  parseIndex,
  searchCatalog,
  weekRow,
} from '@/lib/catalog';
import { askedFormula, findQuestions } from '@/lib/find-question';
import { INDEX_KEY, indexQuestions } from '@/lib/question-index';
import { parseFound } from '@/components/use-questions';
import { courses } from './fixtures';

const file = (name: string) => readFileSync(new URL('./data/' + name, import.meta.url), 'utf8');
// The courses most students take, and the ones that come close in these searches.
const listed = parseIndex(JSON.parse(file('courses.json')));
/** What a student types, and the courses that may come first, with the week it should open. */
const searches = file('searches.tsv')
  .trimEnd()
  .split('\n')
  .map(line => {
    const [query = '', wanted = ''] = line.split('\t');
    return [query, wanted.split(' ')] as const;
  });

function opens(query: string) {
  const [first] = searchCatalog(listed, query),
    week = askedWeek(query);
  if (!first) return '';
  return first.code + (week !== undefined && first.weeks?.includes(week) ? '#w' + week : '');
}

it.each(searches)('opens the right course for "%s"', (query, wanted) => {
  expect(wanted).toContain(opens(query));
});

it('reads the week only when one is asked for', () => {
  expect(askedWeek('java w7')).toBe(7);
  expect(askedWeek('week 03 iot')).toBe(3);
  expect(askedWeek('2nd assignment of dbms')).toBe(2);
  expect(askedWeek('iot week three')).toBe(3);
  expect(askedWeek('Third week of iot')).toBe(3);
  expect(askedWeek('assignment twelve dbms')).toBe(12);
  expect(askedWeek('one week management course')).toBeUndefined();
  expect(askedWeek('marketing management 2')).toBeUndefined();
  expect(askedWeek('5g')).toBeUndefined();
  expect(asksForAnswers('iot week 3 solution')).toBe(true);
  expect(asksForAnswers('iot week 3')).toBe(false);
});

it('finds the course when the week is written in words', () => {
  const byNumber = searchCatalog(listed, 'iot week 3').map(c => c.code);
  for (const query of ['iot week three', 'third week iot', 'iot week thr', 'week three iot'])
    expect(searchCatalog(listed, query).map(c => c.code)).toEqual(byNumber);
  expect(namesNoCourse('week three answers')).toBe(true);
});

it('carries the weeks in the index and still reads one without them', () => {
  const [course] = courses;
  expect(parseIndex([weekRow({ ...course, weeks: [0, 3, 12, 31] })])[0]?.weeks).toEqual([
    0, 3, 12, 31,
  ]);
  expect(parseIndex([indexRow(course)])[0]?.weeks).toEqual([]);
});

it('offers the closest courses when none holds every word', () => {
  expect(searchCatalog(listed, 'labor law')).toEqual([]);
  expect(closeCourses(listed, 'labor law')[0]?.name).toMatch(/labour/i);
  expect(closeCourses(listed, 'zzzzz')).toEqual([]);
  // "database" is written as two words in its name.
  expect(closeCourses(listed, 'dbms triggers cursors')[0]?.code).toBe('106105175');
});

it('finds courses whose title carries a different institute tag', () => {
  const sample = [
    {
      ...courses[0],
      code: '111106141',
      name: 'Complex Analysis - IITM',
      institute: 'Kerala School of Mathematics',
    },
    {
      ...courses[0],
      code: '128106007',
      name: 'ACM Summer School on Algorithmic Game Theory,2019 - IIT Gandhinagar',
      institute: 'IIT Madras',
    },
  ];
  expect(searchCatalog(sample, 'Complex Analysis - IITM')[0]?.code).toBe('111106141');
  expect(searchCatalog(sample, 'algorithmic game theory iit gandhinagar')[0]?.code).toBe(
    '128106007'
  );
});

it('matches courses with "&" when searched with "and"', () => {
  const sample = [
    { ...courses[0], code: '105106149', name: 'Project Planning & Control' },
    {
      ...courses[0],
      code: '110105100',
      name: 'Project Management: Planning, Execution, Evaluation and Control',
    },
  ];
  expect(searchCatalog(sample, 'Project Planning and Control')[0]?.code).toBe('105106149');
  expect(searchCatalog(sample, 'Project Planning & Control')[0]?.code).toBe('105106149');
});

it('matches mid-title Roman numerals when searched with digits without rewriting leading "I"', () => {
  const sample = [
    {
      ...courses[0],
      code: '105105185',
      name: 'Geotechnical Engineering II Foundation Engineering',
    },
    { ...courses[0], code: '111106163', name: 'Probability – II With Examples Using R' },
    {
      ...courses[0],
      code: '124107159',
      name: 'Engineering/Architectural Graphics - Part II - Isometric and Axonometric Drawings',
    },
    { ...courses[0], code: '202106343', name: 'I Think Biology' },
  ];
  expect(searchCatalog(sample, 'geotechnical engineering 2')[0]?.code).toBe('105105185');
  expect(searchCatalog(sample, 'probability 2 with examples using r')[0]?.code).toBe('111106163');
  expect(searchCatalog(sample, 'architectural graphics part 2')[0]?.code).toBe('124107159');
  expect(searchCatalog(sample, '1 think biology')).toEqual([]);
});

it('folds Latin diacritics and indexes Devanagari "हिंदी" for Latin searches', () => {
  const sample = [
    { ...courses[0], code: '109101189', name: 'Introduction to Pāṇinian grammar' },
    { ...courses[0], code: '109104197', name: 'प्रमुख हिंदी कहानियां और भारतीय समाज' },
  ];
  expect(searchCatalog(sample, 'panini')[0]?.code).toBe('109101189');
  expect(searchCatalog(sample, 'hindi')[0]?.code).toBe('109104197');
});

it('matches joined compound words in multi-term queries and ranks whole institute codes ahead of prefixes', () => {
  const sample = [
    {
      ...courses[0],
      code: '106105175',
      name: 'Data Base Management System',
      professor: 'Prof. Partha Pratim Das',
      institute: 'IIT Kharagpur',
      popularity: 47404,
      questionCount: 74,
    },
    {
      ...courses[0],
      code: '106106248',
      name: 'Cyber Security and Privacy',
      professor: 'Prof. Saji K Mathew',
      institute: 'IIT Madras',
      popularity: 52863,
      questionCount: 59,
    },
    {
      ...courses[0],
      code: '106105152',
      name: 'Introduction to Machine Learning - IITKGP',
      professor: 'Prof. Sudeshna Sarkar',
      institute: 'IIT Kharagpur',
      popularity: 31457,
      questionCount: 72,
    },
    {
      ...courses[0],
      code: '113104517',
      name: 'Artificial Intelligence and Machine Learning in Materials Engineering',
      professor: 'Prof. A. Rao',
      institute: 'IIT Kanpur',
      popularity: 7365,
      questionCount: 130,
    },
  ];
  expect(searchCatalog(sample, 'management database')[0]?.code).toBe('106105175');
  expect(searchCatalog(sample, 'database iitkgp')[0]?.code).toBe('106105175');
  expect(searchCatalog(sample, 'cybersecurity privacy')[0]?.code).toBe('106106248');
  expect(searchCatalog(sample, 'cybersecurity iit madras')[0]?.code).toBe('106106248');
  expect(searchCatalog(sample, 'iitk machine learning')[0]?.code).toBe('113104517');
});

it('matches institute aliases and short institute codes in both directions', () => {
  const sample = [
    {
      ...courses[0],
      code: '105105731',
      name: 'Environmental Nanotechnology and Applications',
      institute: 'IIT Bhubaneshwar',
    },
    {
      ...courses[0],
      code: '129106003',
      name: 'Constitutional Studies',
      institute: 'National Law School of India University',
    },
    {
      ...courses[0],
      code: '129106006',
      name: 'Advanced Contracts, Tendering and Public Procurement',
      institute: 'NLSIU',
    },
    {
      ...courses[0],
      code: '106106232',
      name: 'Introduction to Quantum Computing: Quantum Algorithms and Qiskit',
      institute: 'IBM and IITM',
    },
  ];
  expect(searchCatalog(sample, 'IIT Bhubaneswar')[0]?.code).toBe('105105731');
  expect(searchCatalog(sample, 'NLSIU').map(c => c.code)).toEqual(['129106003', '129106006']);
  expect(searchCatalog(sample, 'National Law School of India University').map(c => c.code)).toEqual(
    ['129106003', '129106006']
  );
  expect(searchCatalog(sample, 'quantum computing iit madras')[0]?.code).toBe('106106232');
});

it('handles short forms with typos, British/American spellings, honorifics and Devanagari subjects', () => {
  const sample = [
    {
      ...courses[0],
      code: '106105195',
      name: 'Introduction to Industry 4.0 and Industrial Internet of Things',
      popularity: 50977,
    },
    {
      ...courses[0],
      code: '106106182',
      name: 'The Joy of Computing using Python',
      popularity: 63337,
    },
    {
      ...courses[0],
      code: '106105191',
      name: 'Programming In Java',
      popularity: 91992,
    },
    {
      ...courses[0],
      code: '106105152',
      name: 'Introduction to Machine Learning - IITKGP',
      popularity: 31457,
    },
    {
      ...courses[0],
      code: '106105175',
      name: 'Data Base Management System',
      popularity: 47404,
    },
    {
      ...courses[0],
      code: '108101094',
      name: 'Analog Circuits',
      popularity: 6016,
    },
    {
      ...courses[0],
      code: '106103187',
      name: 'Randomized Algorithms',
      popularity: 1200,
    },
    {
      ...courses[0],
      code: '112105220',
      name: 'Laws Of Thermodynamics',
      popularity: 2268,
    },
    {
      ...courses[0],
      code: '109105190',
      name: 'Education for Sustainable Development',
      professor: 'Prof. Atasi Mohanty',
      popularity: 28929,
    },
    {
      ...courses[0],
      code: '111105489',
      name: 'Mathematics for Machine Learning',
      popularity: 1806,
    },
  ];
  expect(searchCatalog(sample, 'iiot')[0]?.code).toBe('106105195');
  expect(searchCatalog(sample, 'joc')[0]?.code).toBe('106106182');
  expect(searchCatalog(sample, 'rdbms')[0]?.code).toBe('106105175');
  expect(searchCatalog(sample, 'dbms mangement')[0]?.code).toBe('106105175');
  expect(searchCatalog(sample, 'best course for machin lerning')[0]?.code).toBe('106105152');
  expect(searchCatalog(sample, 'progrmming in jva')[0]?.code).toBe('106105191');
  expect(searchCatalog(sample, 'thermodynmacs')[0]?.code).toBe('112105220');
  expect(searchCatalog(sample, 'analogue circuits')[0]?.code).toBe('108101094');
  expect(searchCatalog(sample, 'randomised algorithms')[0]?.code).toBe('106103187');
  expect(searchCatalog(sample, 'Madam Atasi Mohanty')[0]?.code).toBe('109105190');
  expect(searchCatalog(sample, 'गणित')[0]?.code).toBe('111105489');
  expect(asksForAnswers('iot week 3 उत्तर')).toBe(true);
});

const files = indexQuestions(courses, () => 'v1');
const store = {
  read: async (key: string): Promise<unknown> => {
    const text = files.get(key);
    return text === undefined ? undefined : JSON.parse(text);
  },
  course: async (code: string) => courses.find(c => c.code === code) ?? null,
};

it('finds a question from a line of it, with its options or with a slip', async () => {
  const at = async (query: string) => {
    const [first] = parseFound(await findQuestions(query, store));
    return first && [first.code, first.week, first.number];
  };
  expect(await at('Which data structure uses first in, first out order?')).toEqual([
    '106106126',
    1,
    1,
  ]);
  expect(await at('Q1. data structure uses first in first out a) Stack b) Queue')).toEqual([
    '106106126',
    1,
    1,
  ]);
  expect(await at('which data structre uses first in first out order')).toEqual([
    '106106126',
    1,
    1,
  ]);
  // The index has the letters of $y_1 = \\beta_0 + \\beta_1 y_2$ one by one.
  const formula = Array.from({ length: 12 }, (_, i) => `β${i}y${i + 1}`).join(' + ');
  expect(await at('With y1 = ' + formula + ' data structure uses first in first out')).toEqual([
    '106106126',
    1,
    1,
  ]);
  expect(await at('y1 = ' + formula)).toBeUndefined();
  expect(await at('photosynthesis in green plants')).toBeUndefined();
  expect(await at('Which da\u00adta struc\u00adture uses first in, first out order?')).toEqual([
    '106106126',
    1,
    1,
  ]);
  expect(await at('Which da-\nta struc-\nture uses first in, first out order?')).toEqual([
    '106106126',
    1,
    1,
  ]);
});

it('finds no questions before the index is there', async () => {
  const empty = { ...store, read: async () => undefined };
  expect(files.has(INDEX_KEY)).toBe(true);
  expect(await findQuestions('first in first out', empty)).toEqual([]);
});

it('finds a question inside a forwarded message or a copied results page', async () => {
  const [course] = courses;
  const asked =
    'Regularization of a contractive autoencoder is imposed on which layer activations?';
  const others = Array.from({ length: 200 }, (_, i) => ({
    kind: 'choice' as const,
    multiple: false,
    number: i + 1,
    text: i ? 'Filler' + i + ' about topic' + i : asked,
    options: [
      { label: 'A', text: 'Weights' },
      { label: 'B', text: 'Hidden units' },
    ],
    answers: ['A'],
  }));
  const document = {
    ...course,
    weeks: [1],
    assignments: [{ week: 1, title: '', questions: others }],
  };
  const index = indexQuestions([document], () => 'v1');
  const at = (query: string) =>
    findQuestions(query, {
      read: async key => JSON.parse(index.get(key) ?? 'null'),
      course: async () => document,
    });
  const forwarded = `[30/12/26, 10:15:22 PM] Rahul Sharma: good evening everyone, assignment closes tonight
[30/12/26, 10:16:02 PM] Priya: *Q12.* ${asked}
• A. Weights
• B. Hidden units
please somebody tell the answer quickly before midnight, thanks friends`;
  expect(await at(forwarded)).toMatchObject([{ week: 1, number: 1 }]);
  expect(await at('Which optimizer imposed a penalty before midnight, friends?')).toEqual([]);
});

it('looks for the question and not for courses when a formula is typed', async () => {
  for (const query of ['P=NP', 'P ≠ NP', 'is P=NP', 'V=IR', 'a=b', 'x+y=2', 'O(n)', 'f(x)=x^2'])
    expect(searchCatalog(listed, query)).toEqual([]);
  expect(closeCourses(listed, 'x+y=2')).toEqual([]);
  expect(searchCatalog(listed, 'iot week=3')).toEqual(searchCatalog(listed, 'iot week 3'));
  expect(searchCatalog(listed, 'java (programming)')[0]?.code).toBe('106105191');

  const [course] = courses;
  const texts = [
    'Which language class is closed under complement if BPP = NP holds?',
    'Assume that $P = \\text{NP}$. What follows?',
    'The class NP holds which problems?',
    'For the following regression equation, $y_1 = \\beta_0 + \\beta_1 y_2 + u_1$, name $u_1$.',
    'Plot y1 and β0 on paper.',
    'The regression equation has which slope?',
    'Which sorting takes $O(n \\log n)$ steps at worst?',
    'Which sorting takes O(n²) steps, and not O(n * log(n))?',
    'Write the log of n.',
    ...Array.from({ length: 200 }, (_, i) => 'Filler' + i + ' about topic' + i),
  ];
  const document = {
    ...course,
    weeks: [1],
    assignments: [
      {
        week: 1,
        title: '',
        questions: texts.map((text, i) => ({
          kind: 'choice' as const,
          multiple: false,
          number: i + 1,
          text,
          options: [
            { label: 'A', text: 'Yes' },
            { label: 'B', text: 'No' },
          ],
          answers: ['A'],
        })),
      },
    ],
  };
  const index = indexQuestions([document], () => 'v1');
  const found = async (query: string) =>
    (
      await findQuestions(query, {
        read: async key => JSON.parse(index.get(key) ?? 'null'),
        course: async () => document,
      })
    ).map(({ number }) => number);
  expect(await found('P=NP')).toEqual([2]);
  expect(await found('is P = NP?')).toEqual([2]);
  expect(await found('For the following regression equation, y1 = β0 + β1y2')).toEqual([4]);
  expect((await found('O(n log n)')).sort()).toEqual([7, 8]);
  expect(await found('O(n^2)')).toEqual([8]);
  expect((await found('which sorting takes O(nlogn)')).sort()).toEqual([7, 8]);
  expect(await found('O(n)')).toEqual([]);
});

it('keeps the answers to a formula and to its letters apart', () => {
  expect(askedFormula('P = NP?')).toBe('p=np');
  expect(askedFormula('np')).toBe('');
  expect(askedFormula('Assume that P = NP and name the class')).toBe('');
});

it('corrects the spelling of a word when it offers the closest courses', () => {
  expect(searchCatalog(listed, 'databse triggers')).toEqual([]);
  expect(closeCourses(listed, 'databse triggers')[0]?.name).toMatch(/data ?base/i);
});

it('offers no hardware courses below the questions about NP-hard problems', () => {
  expect(closeCourses(listed, 'np hard', true)).toEqual([]);
  expect(closeCourses(listed, 'databse triggers', true)).not.toEqual([]);
});

it('ignores the months in the title of an answers page', () => {
  const [first] = searchCatalog(
    listed,
    'NPTEL Introduction To Internet Of Things Week 3 Assignment Answers 2025 (Jan-Apr)'
  );
  expect(first?.code).toBe('106105166');
});

it('reads a slip in a question, and puts the one with the same line first', async () => {
  const [course] = courses;
  const ask = (number: number, text: string) => ({
    kind: 'choice' as const,
    multiple: false,
    number,
    text,
    options: [
      { label: 'A', text: 'Yes' },
      { label: 'B', text: 'No' },
    ],
    answers: ['A'],
  });
  const document = {
    ...course,
    weeks: [1, 2],
    assignments: [
      {
        week: 1,
        title: '',
        questions: Array.from({ length: 220 }, (_, i) =>
          ask(i + 1, 'The manufacturing of part' + i + ' is which process?')
        ),
      },
      {
        week: 2,
        title: '',
        questions: [
          ask(1, 'Does hardness make high carbon steel brittle, as it has alloys?'),
          ask(2, 'Why is it that steel has high hardness after quenching in oil or water?'),
          ask(3, 'Which manufacturing route gives deformation of sheets?'),
        ],
      },
    ],
  };
  const index = indexQuestions([document], () => 'v1');
  const first = async (query: string) => {
    const [found] = await findQuestions(query, {
      read: async key => JSON.parse(index.get(key) ?? 'null'),
      course: async () => document,
    });
    return found && [found.week, found.number];
  };
  expect(await first('steel has high hardness')).toEqual([2, 2]);
  expect(await first('manufactuing route deformation')).toEqual([2, 3]);
  expect(await first('wihch manufacturing route')).toEqual([2, 3]);
});
