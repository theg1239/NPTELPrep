import { afterEach, expect, it, vi } from 'vitest';
import type { Metadata } from 'next';
import type { CourseDocument, Question } from '@/lib/course-data';
import type { Apart } from '@/lib/namesakes';
import {
  answersPage,
  courseList,
  courseNode,
  coursePage,
  courseTrail,
  examDatesPage,
  graph,
  guideIndex,
  instituteIndex,
  institutePage,
  lecturesPage,
  lengthPage,
  professorPage,
  semesterPage,
  subjectPage,
  toolPage,
  weekQuizPage,
  answersNode,
} from '@/lib/seo';
import { currentRun } from '@/lib/semester';
import { subjectCounts, subjectFrom, subjectPath, subjects } from '@/lib/subjects';
import { semester } from './fixtures';

const course: CourseDocument = {
  code: '106106126',
  name: 'NOC:Data Structures',
  professor: 'Prof. A Rao',
  institute: 'IIT Madras',
  weeks: [1, 2],
  questionCount: 12,
  videoCount: 0,
  transcriptCount: 0,
  popularity: 1,
  assignments: [],
  materials: [],
};
const choice = (number: number, text: string): Question => ({
  kind: 'choice',
  number,
  text,
  multiple: false,
  options: [
    { label: 'A', text: 'Queue' },
    { label: 'B', text: 'Stack' },
  ],
  answers: ['A'],
});

it('names the course and week, and points to one address', () => {
  const about = answersPage(course, 2, [choice(1, 'Find $x$'), choice(2, 'Which one is FIFO?')]);
  expect(about.title).toEqual({
    absolute: 'Data Structures Week 2 answers: NPTEL assignment (106106126)',
  });
  expect(about.description).toContain('Which one is FIFO?');
  expect(about.alternates?.canonical).toBe('/courses/106106126/week/2/answers');
});

it('keeps the week and the word answers in the part of a title that a result shows', () => {
  const shown = ({ title }: Metadata) =>
    title && typeof title === 'object' && 'absolute' in title ? title.absolute.slice(0, 60) : '';
  const long = {
    ...course,
    videoCount: 3,
    name: 'Legal and Regulatory Compliance for Small and Medium Enterprises',
  };
  expect(shown(answersPage(long, 12, []))).toMatch(/^Week 12 answers: Legal and Regulatory/);
  expect(shown(coursePage(long))).toMatch(/^NPTEL answers: Legal and Regulatory/);
  expect(shown(lecturesPage(long))).toMatch(/^NPTEL lectures: Legal and Regulatory/);
  // Results cut a title by its width, and an "M" is as wide as four of "i".
  const first = (name: string) => shown(answersPage({ ...course, name }, 3, []));
  expect(first('i'.repeat(45))).toBe('i'.repeat(45) + ' Week 3 answers');
  expect(first('M'.repeat(27))).toMatch(/^Week 3 answers: M/);
  expect(first('Matlab Programming for Numerical Computation')).toMatch(/^Week 3 answers: Matlab/);
});

it('says in the title whose course it is when another has the name, and never at the cost of the week', () => {
  const title = (name: string, apart: Apart, page = 'answers') => {
    const named = { ...course, name, videoCount: 60 };
    return (
      page === 'answers'
        ? answersPage(named, 12, [], apart)
        : page === 'course'
          ? coursePage(named, null, apart)
          : lecturesPage(named, null, apart)
    ).title;
  };
  const delhi = { who: 'IIT Delhi', again: '' },
    filmed = { who: 'IIT Kharagpur', again: '60 lectures' };
  expect(title('Computer Architecture', delhi)).toEqual({
    absolute: 'Computer Architecture (IIT Delhi) Week 12 answers: NPTEL assignment (106106126)',
  });
  expect(title('Computer Architecture', delhi, 'course')).toEqual({
    absolute: 'Computer Architecture (IIT Delhi): NPTEL assignment answers and quizzes (106106126)',
  });
  expect(title('Computer Architecture', delhi, 'lectures')).toEqual({
    absolute: 'Computer Architecture (IIT Delhi): NPTEL lecture videos (106106126)',
  });
  expect(title('Theory of Computation', delhi)).toEqual({
    absolute:
      'Theory of Computation (TOC, IIT Delhi) Week 12 answers: NPTEL assignment (106106126)',
  });
  // What does not fit goes, the lectures first.
  expect(title('Theory of Computation', filmed)).toEqual({
    absolute:
      'Theory of Computation (TOC, IIT Kharagpur) Week 12 answers: NPTEL assignment (106106126)',
  });
  expect(title('Computational Fluid Dynamics', filmed)).toEqual({
    absolute:
      'Week 12 answers, IIT Kharagpur: Computational Fluid Dynamics, NPTEL assignment (106106126)',
  });
  expect(
    title('Commodity Derivatives And Risk Management', { who: '', again: '60 lectures' })
  ).toEqual({
    absolute:
      'Week 12 answers, 60 lectures: Commodity Derivatives And Risk Management, NPTEL assignment (106106126)',
  });
});

it('names the teacher on the answers page of a course only when another has the name', () => {
  const about = (apart: Apart | null) => answersPage(course, 2, [], apart).description;
  expect(about(null)).not.toContain('A Rao');
  expect(about({ who: 'IIT Madras', again: '' })).toMatch(
    /^Week 2 assignment of NPTEL Data Structures \(106106126\) by Prof\. A Rao, IIT Madras: /
  );
  expect(about({ who: '', again: '60 lectures' })).toContain(
    'by Prof. A Rao, IIT Madras, 60 lectures: '
  );
});

it('puts a usual short name beside the full one', () => {
  const dbms = { ...course, name: 'Data Base Management System' };
  expect(answersPage(dbms, 5, []).title).toEqual({
    absolute: 'Data Base Management System (DBMS) Week 5 answers: NPTEL assignment (106106126)',
  });
  expect(coursePage(dbms).description).toContain('Data Base Management System (DBMS, 106106126)');
});

it('shows the end of a course name that tells it from the next part', () => {
  const part = (name: string) => coursePage({ ...course, name }).title;
  expect(part('Principles of Communication Systems - II')).toEqual({
    absolute:
      'Principles of Communication Systems - II: NPTEL answers, assignments and quizzes (106106126)',
  });
  expect(part('Data Structures')).toEqual({
    absolute: 'Data Structures: NPTEL assignment answers and quizzes (106106126)',
  });
});

it('puts the week, and a question only that week has, where a result still shows them', () => {
  const name = 'Design and Analysis of Pharmaceutical Devices',
    about = answersPage({ ...course, name }, 3, [choice(1, 'Which one is FIFO?')]).description;
  expect(about).toMatch(/^Week 3 assignment of NPTEL Design and Analysis/);
  expect(about?.slice(0, 155)).toContain('Which one is FIFO? Free');
  expect(answersPage(course, 3, [choice(1, 'Pick the queue')]).description).toContain(
    'Pick the queue. Free'
  );
});

it('says in the description of a teacher or an institute what its courses hold', () => {
  const files = { ...semester, courses: semester.courses.slice(0, 1) },
    lectures = { ...course, questionCount: 0, weeks: [], videoCount: 20 },
    courses = [course, { ...lectures, code: '106106127' }, { ...lectures, code: '106106128' }],
    institute = { name: 'IIT Madras', path: '/institutes/iit-madras', courses },
    teacher = { name: 'A Rao', path: '/professors/a-rao-iit-madras', institute, courses };
  vi.useFakeTimers({ now: new Date('2027-01-20T12:00:00+05:30'), toFake: ['Date'] });
  expect(professorPage(teacher, files)).toMatchObject({
    title: { absolute: 'NPTEL courses by A Rao, IIT Madras' },
    description:
      'Data Structures and 2 more NPTEL courses by A Rao, IIT Madras, with 12 past assignment questions and answers. 1 runs in January 2027.',
    alternates: { canonical: '/professors/a-rao-iit-madras' },
  });
  expect(institutePage(institute, files).description).toBe(
    '3 NPTEL courses from IIT Madras, 1 with past assignment questions and answers. 1 runs in January 2027.'
  );
  const watched = { ...teacher, courses: courses.slice(1) };
  expect(professorPage(watched, null).description).toBe(
    'Data Structures and 1 more NPTEL course by A Rao, IIT Madras, with 40 lecture videos.'
  );
});

it('keeps a subject with one or two courses out of search results', () => {
  const subject = (n: number) =>
    subjectPage(
      '106',
      Array.from({ length: n }, (_, i) => ({ ...course, code: String(106106126 + i) }))
    ).robots;
  expect(subject(2)).toEqual({ index: false, follow: true });
  expect(subject(3)).toBeUndefined();
});

it('sends search engines to the lectures when a course has no questions', () => {
  const empty = { ...course, weeks: [], questionCount: 0, videoCount: 3 };
  expect(coursePage(empty).alternates?.canonical).toBe('/courses/106106126/lectures');
});

it('leaves formulas out of structured data and cannot end its script tag', () => {
  expect(answersNode(course, 1, [choice(1, 'Find $x$')])).toEqual([]);
  const json = graph(...answersNode(course, 1, [choice(1, 'What does </script> do?')]));
  expect(json).not.toContain('</script>');
  expect(json).toContain('"text":"Queue"');
  expect(json).not.toContain('Flashcard');
});

it('gives every subject its own address', () => {
  const paths = Object.values(subjects).map(s => s.title);
  expect(new Set(paths).size).toBe(paths.length);
  expect(subjectPath('106')).toBe('/subjects/computer-science');
  expect(subjectFrom('computer-science')).toBe('106');
  expect(subjectFrom('no-such-subject')).toBeUndefined();
  expect(subjectCounts([course, { ...course, code: '116102001', questionCount: 0 }])).toEqual([
    ['106', 1],
    ['116', 1],
  ]);
  expect(courseTrail({ ...course, questionCount: 0 })).toMatchObject({
    itemListElement: [
      { position: 1, name: 'NPTELPrep' },
      {
        position: 2,
        name: 'Computer Science',
        item: 'https://nptelprep.in/subjects/computer-science',
      },
      { position: 3, name: 'Data Structures' },
    ],
  });
});

it('credits each teacher separately', () => {
  expect(courseNode({ ...course, professor: 'Prof. A Rao, Dr. B Kumar' })).toMatchObject({
    hasCourseInstance: {
      '@type': 'CourseInstance',
      instructor: [
        { '@type': 'Person', name: 'A Rao' },
        { '@type': 'Person', name: 'B Kumar' },
      ],
    },
  });
  expect(courseNode({ ...course, professor: 'Prof. Mausam' })).toMatchObject({
    hasCourseInstance: {
      '@type': 'CourseInstance',
      instructor: [{ '@type': 'Person', name: 'Mausam' }],
    },
  });
  expect(courseNode({ ...course, professor: "Prof. Meenakshi D'souza" })).toMatchObject({
    hasCourseInstance: {
      '@type': 'CourseInstance',
      instructor: [{ '@type': 'Person', name: "Meenakshi D'Souza" }],
    },
  });
});

it('distinguishes different courses with identical names and credits in search results', () => {
  const other = { ...course, code: '106106127' };
  const week = (c: CourseDocument) => answersPage(c, 1, [choice(1, 'Which one is FIFO?')]);
  for (const metadata of [coursePage, lecturesPage, week]) {
    expect(metadata(course).title).not.toEqual(metadata(other).title);
    expect(metadata(course).description).not.toEqual(metadata(other).description);
  }
});

it('calls a lectures page a course book only when there is one', () => {
  const links = [{ language: '', url: 'https://example.org/book.pdf' }];
  const book: CourseDocument = { ...course, transcriptCount: 0, materials: [] };
  const empty = lecturesPage(book);
  expect(empty.title).toMatchObject({ absolute: expect.stringMatching(/lectures/) });
  expect(empty.robots).toEqual({ index: false, follow: true });
  expect(empty.description).toMatch(/No lectures/i);
  book.materials = [{ id: 'book-1', type: 'book', title: 'Book', links }];
  const withBook = lecturesPage(book);
  expect(withBook.title).toMatchObject({ absolute: expect.stringMatching(/book/) });
  expect(withBook.description).toContain('NPTEL course book');
  expect(withBook.robots).toBeUndefined();
});

it('offers search engines only pages that answer a search', () => {
  const unlisted = { index: false, follow: true },
    few = [1, 2, 3, 4].map(n => choice(n, 'Which one is FIFO?')),
    institute = { name: 'IIT Madras', path: '/institutes/iit-madras', courses: [course] };
  expect(answersPage(course, 2, few).robots).toEqual(unlisted);
  expect(answersPage(course, 2, [...few, choice(5, 'Which one is LIFO?')]).robots).toBeUndefined();
  expect(weekQuizPage(course, 2, 4).robots).toEqual(unlisted);
  expect(weekQuizPage(course, 2, 5).robots).toBeUndefined();
  expect(
    professorPage({ name: 'A Rao', path: '/professors/a-rao', institute, courses: [course] }, null)
      .robots
  ).toEqual(unlisted);
  expect(institutePage(institute, null).robots).toBeUndefined();
  const links = [{ language: '', url: 'https://example.org/book.pdf' }],
    lectures: CourseDocument = {
      ...course,
      materials: [{ id: 'book-1', type: 'book', title: 'Book', links }],
    };
  expect(lecturesPage(lectures, null, null, true).robots).toEqual(unlisted);
  expect(lecturesPage(lectures).robots).toBeUndefined();
});

it('calls the written lectures of an old course notes', () => {
  const links = [{ language: 'English', url: 'https://example.org/singeing.htm' }],
    written: CourseDocument = {
      ...course,
      videoCount: 0,
      transcriptCount: 0,
      materials: [{ id: 'notes-1', type: 'notes', title: 'Singeing', links }],
    },
    metadata = lecturesPage(written);
  expect(JSON.stringify(metadata.title)).toContain('NPTEL lecture notes');
  expect(metadata.description).toContain(': 1 written lecture in one list.');
});

it('only promises study materials that a course or institute offers', () => {
  const empty = { ...course, weeks: [], questionCount: 0, videoCount: 3 };
  expect(courseNode(empty)).toMatchObject({
    url: 'https://nptelprep.in/courses/106106126/lectures',
  });
  expect(courseNode(empty)['description']).not.toMatch(/assignment|transcript/i);
  expect(courseNode(course)['description']).not.toMatch(/lecture|transcript/i);
  expect(
    institutePage({ name: 'IIT Madras', path: '/institutes/iit-madras', courses: [empty] }, null)
      .description
  ).not.toMatch(/assignment/i);
});

it('lists visible course destinations in order when there are at least three', () => {
  const other = { ...course, code: '106106127', questionCount: 0 };
  expect(courseList([course, other])).toEqual([]);
  expect(courseList([course, other, { ...course, code: '106106128' }])).toMatchObject([
    {
      '@type': 'ItemList',
      itemListElement: [
        { position: 1, url: 'https://nptelprep.in/courses/106106126' },
        { position: 2, url: 'https://nptelprep.in/courses/106106127/lectures' },
        { position: 3, url: 'https://nptelprep.in/courses/106106128' },
      ],
    },
  ]);
});

it('describes subject pages accurately when some or no courses have questions', () => {
  const lecturesOnly = {
    ...course,
    code: '116102001',
    weeks: [],
    questionCount: 0,
    videoCount: 20,
    transcriptCount: 10,
  };
  const textile = subjectPage('116', [lecturesOnly]);
  expect(textile.title).toEqual({
    absolute: 'NPTEL Textile Engineering courses: lecture videos and transcripts',
  });
  expect(textile.description).not.toMatch(/assignment|quiz/i);
  expect(textile.description).toContain('1 NPTEL Textile Engineering course');

  const mixed = subjectPage('106', [course, { ...lecturesOnly, code: '106106127' }]);
  expect(mixed.title).toEqual({
    absolute: 'NPTEL Computer Science courses: assignment answers and quizzes',
  });
  expect(mixed.description).toContain('2 NPTEL Computer Science courses');
  expect(mixed.description).toContain('1 course with past assignment answers and quizzes');
});

it('skips tables and fenced code in descriptions, tidies structured data and uses singular wording', () => {
  const table = choice(1, 'Match the following\n| A | B |\n| --- | --- |\n| 1 | 2 |');
  const code = choice(2, 'What does this print?\n```cpp\nint main() {}\n```');
  const messy: Question = {
    kind: 'choice',
    number: 3,
    text: 'Which **structure** uses `FIFO`, not ~~LIFO~~?',
    multiple: false,
    options: [
      { label: 'A', text: 'a) **Queue**' },
      { label: 'B', text: 'b) Stack' },
    ],
    answers: ['A'],
  };
  const about = answersPage(course, 1, [table, code, messy]);
  expect(about.description).toContain('Which structure uses FIFO, not LIFO?');
  expect(about.description).not.toMatch(/\||\*\*|```/);

  const structured = answersNode(course, 1, [table, code, messy]);
  expect(structured).toMatchObject([
    {
      '@type': 'LearningResource',
      hasPart: [
        {
          '@type': 'Question',
          text: 'Which structure uses FIFO, not LIFO?',
          acceptedAnswer: { '@type': 'Answer', text: 'Queue' },
        },
      ],
    },
  ]);

  const single = { ...course, weeks: [4], questionCount: 1 };
  expect(coursePage(single).description).toContain(
    '1 previous year NPTEL assignment question with its answer'
  );
  expect(coursePage(single).description).toContain('Take it as a quiz or read the answer, free.');
  expect(answersPage(single, 4, [messy]).description).toContain('1 question with its answer');
});

it('only writes a week range when the course has every week in between', () => {
  expect(coursePage({ ...course, weeks: [1, 2, 3, 4] }).description).toContain('Weeks 1 to 4.');
  expect(coursePage({ ...course, weeks: [0, 10] }).description).toContain('Weeks 0 and 10.');
  expect(coursePage({ ...course, weeks: [2, 3, 12] }).description).toContain('Weeks 2, 3 and 12.');
  expect(coursePage({ ...course, weeks: [2, 3, 7, 8, 9, 12] }).description).toContain('6 weeks.');
  expect(coursePage({ ...course, weeks: [2, 3, 7, 8, 9, 12] }).description).not.toContain(
    'Weeks 2 to 12'
  );
});

it('gives week quiz and tool pages link previews, course codes and accurate descriptions', () => {
  const quiz = weekQuizPage(course, 2, 10);
  expect(quiz.title).toEqual({ absolute: 'Data Structures Week 2 NPTEL quiz (106106126)' });
  expect(quiz.description).toContain('10 questions');
  expect(quiz.alternates?.canonical).toBe('/courses/106106126/week/2/answers');
  expect(quiz.openGraph).toMatchObject({
    url: '/courses/106106126/week/2',
    title: 'Data Structures Week 2 NPTEL quiz (106106126)',
    images: [{ url: '/share.png', width: 1200, height: 630, alt: 'NPTELPrep' }],
  });
  expect(quiz.twitter).toEqual({ card: 'summary_large_image' });
  expect(quiz.title).not.toEqual(weekQuizPage({ ...course, code: '106106127' }, 2, 10).title);

  const custom = toolPage(course, 'quiz');
  expect(custom.title).toEqual({ absolute: 'Data Structures Quiz (106106126)' });
  expect(custom.description).toContain('12 past NPTEL questions');
  expect(custom.robots).toEqual({ index: false, follow: true });
  expect(custom.openGraph).toMatchObject({ url: '/courses/106106126/quiz' });
  expect(custom.alternates).toBeUndefined();

  const empty = { ...course, weeks: [], questionCount: 0 };
  expect(toolPage(empty, 'quiz').description).toMatch(/No past assignment questions/i);
  expect(toolPage(empty, 'flashcards').title).toEqual({
    absolute: 'Data Structures Flashcards (106106126)',
  });
  expect(toolPage(empty, 'flashcards').description).toMatch(/No flashcards/i);
});

it('strips markdown italics and extra spaces, and skips unfenced programs in snippets and structured data', () => {
  const program = choice(
    1,
    'What does this print?\n#include <iostream>\nint main() {\n  return 0;\n}'
  );
  const italic = choice(2, 'Every prime ideal in a commutative ring  *B*  is maximal.');
  const about = answersPage(course, 3, [program, italic]);
  expect(about.description).toContain('Every prime ideal in a commutative ring B is maximal.');
  expect(about.description).not.toContain('*B*');
  expect(about.description).not.toContain('#include');

  expect(answersNode(course, 3, [program, italic])).toMatchObject([
    {
      '@type': 'LearningResource',
      hasPart: [
        {
          '@type': 'Question',
          text: 'Every prime ideal in a commutative ring B is maximal.',
        },
      ],
    },
  ]);
});

it('matches institute and guide index descriptions to what those pages show', () => {
  expect(instituteIndex.description).not.toMatch(/each subject/i);
  expect(guideIndex.description).not.toMatch(/check the sources/i);
  expect(guideIndex.description).toMatch(/exams|assignment/i);
});

it('strips <br> tags from answer snippets and matches planner descriptions to course contents', () => {
  const broken = choice(1, 'It can be shown that<br>x<sup>2</sup> holds for all x.');
  const about = answersPage(course, 2, [broken]);
  expect(about.description).toContain('It can be shown that x2 holds for all x.');
  expect(about.description).not.toContain('<br>');
  expect(answersNode(course, 2, [broken])).toMatchObject([
    { hasPart: [{ text: 'It can be shown that x2 holds for all x.' }] },
  ]);

  const video: CourseDocument['materials'] = [
    { id: 'lecture-1', type: 'video', title: 'Intro', url: 'https://example.org/v.mp4' },
  ];
  const book: CourseDocument['materials'] = [
    {
      id: 'book-1',
      type: 'book',
      title: 'Book',
      links: [{ language: 'English', url: 'https://example.org/b.pdf' }],
    },
  ];
  expect(toolPage({ ...course, materials: [] }, 'study-planner').description).toBe(
    'Plan your weeks for Data Structures (106106126).'
  );
  expect(toolPage({ ...course, weeks: [], materials: video }, 'study-planner').description).toBe(
    'Plan your lectures for Data Structures (106106126).'
  );
  expect(toolPage({ ...course, weeks: [], materials: book }, 'study-planner').description).toBe(
    'Plan your course book for Data Structures (106106126).'
  );
  expect(toolPage({ ...course, materials: video }, 'study-planner').description).toBe(
    'Plan your weeks and lectures for Data Structures (106106126).'
  );
});

afterEach(() => {
  vi.useRealTimers();
});

it('describes the run of this semester with its real days, and never dates the questions', () => {
  vi.useFakeTimers({ now: new Date('2027-01-20T12:00:00+05:30') });
  const run = currentRun(semester, course.code);
  expect(courseNode(course, run)['hasCourseInstance']).toEqual({
    '@type': 'CourseInstance',
    name: 'Programming and Data Structures, January 2027',
    courseMode: 'online',
    identifier: 'noc27-cs01',
    startDate: '2027-01-18',
    endDate: '2027-04-09',
    url: 'https://onlinecourses.nptel.ac.in/e-learning/preview/noc27_cs01',
    instructor: [
      { '@type': 'Person', name: 'A Rao' },
      { '@type': 'Person', name: 'B Kumar' },
    ],
  });
  expect(coursePage(course, run).description).toBe(
    '12 previous year NPTEL assignment questions with answers for Data Structures (106106126) by Prof. A Rao, IIT Madras. Weeks 1 to 2. The course runs in January 2027 as noc27-cs01, exam 24 April.'
  );
  expect(lecturesPage({ ...course, weeks: [], questionCount: 0 }, run).description).toMatch(
    /The course runs in January 2027 as noc27-cs01, exam 24 April\.$/
  );
  for (const metadata of [coursePage(course, run), answersPage(course, 2, [])])
    expect(JSON.stringify(metadata.title)).not.toMatch(/20\d\d/);
});

it('names the semester of the course list and counts what is in it', () => {
  const about = semesterPage(semester, 1);
  expect(about.alternates?.canonical).toBe('/semester');
  expect(about.title).toEqual({
    absolute: 'NPTEL January 2027 course list with codes and exam dates',
  });
  expect(about.description).toContain('3 NPTEL courses for January 2027');
  expect(about.description).toContain('1 has past assignment answers here.');
  expect(semesterPage(semester, 0).description).not.toContain('answers');
});

it('describes the lists by length and by exam day with the days they hold', () => {
  const [first, late] = semester.courses;
  const courses = [first, { ...late, starts: '2027-02-15', exam: '2027-04-25' }];
  const some = lengthPage(semester.name, 12, courses, [first]);
  expect(some.alternates?.canonical).toBe('/semester/12-week-courses');
  expect(some.title).toEqual({
    absolute: 'NPTEL 12-week courses in January 2027: list and exam dates',
  });
  expect(some.description).toContain('2 NPTEL courses of 12 weeks in January 2027');
  expect(some.description).toContain('Most exams: 24 April.');
  expect(lengthPage(semester.name, 12, courses, courses).description).toMatch(
    /Exams: 24[–-]25 April\.$/
  );
  const days = examDatesPage({ ...semester, courses });
  expect(days.alternates?.canonical).toBe('/semester/exam-dates');
  expect(days.description).toContain('tentative');
});
