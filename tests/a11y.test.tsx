import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { prerender } from 'react-dom/static';
import { start } from '@/lib/attempt';
import { presentQuestion, spoken } from '@/lib/question-view';
import { courses, semester } from './fixtures';

vi.mock('@/lib/actions/review', () => ({ reviewIndex: vi.fn() }));
vi.mock('@/lib/actions/discussions', () => ({
  createPost: vi.fn(),
  createReply: vi.fn(),
  togglePostLike: vi.fn(),
  toggleReplyLike: vi.fn(),
  deletePost: vi.fn(),
  deleteReply: vi.fn(),
  updatePost: vi.fn(),
}));
const shared = vi.hoisted(() => ({ found: vi.fn() }));
vi.mock('@/lib/course-store', () => ({
  getNamesakes: async () => shared.found() ?? { others: [], apart: null },
  getWeek: async () => ({
    course: courses[0],
    week: 1,
    questions: courses[0].assignments[0]?.questions ?? [],
  }),
  getSemester: async () => semester,
  getCatalog: async () => ({
    generatedAt: '2026-12-01T00:00:00Z',
    playableWeeks: true,
    totals: { courses: 3, assignments: 0, questions: 0, materials: 1 },
    courses: [
      { ...courses[0], code: '106106126', questionCount: 4 },
      { ...courses[1], code: '106106127', questionCount: 0, videoCount: 12 },
      {
        ...courses[1],
        code: '116102001',
        name: 'Textile Fibres',
        questionCount: 0,
        videoCount: 20,
      },
    ],
  }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    prefetch: _prefetch,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    prefetch?: boolean;
    className?: string;
  }) => {
    void _prefetch;
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
  useLinkStatus: () => ({ pending: false }),
}));

import { closeKeyboard, focusWithoutRing } from '@/components/controls';
import { Courses } from '@/components/courses';
import { Listings } from '@/components/listings';
import { savingData } from '@/components/go';
import { enterAdvances, Quiz, Strip } from '@/components/quiz';
import { Reader } from '@/components/reader';
import { Report } from '@/components/question';
import {
  firstRows,
  keepOffset,
  keepsPlace,
  Lectures,
  narrowed,
  revealOffset,
  Unplayable,
} from '@/app/courses/[course_code]/lectures/lectures';
import { Forum } from '@/app/courses/[course_code]/discussions/forum';
import { Practice } from '@/app/courses/[course_code]/practice-grid';
import Answers from '@/app/courses/[course_code]/week/[n]/answers/page';
import { CoursePage } from '@/components/site';
import { homeHashQuery, isHomeResetLink, isSwayamRunCode } from '@/components/home';
import { taskHref, TaskSheet } from '@/components/tasks';

it('gives flashcards an h1 heading and pressed state on the card button', () => {
  const [course] = courses;
  const week = course.assignments[0];
  if (!week) throw Error('Missing week fixture');
  const html = renderToStaticMarkup(
    <Reader
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      week={week.week}
      speech={week.questions.map(spoken)}
      cards={week.questions.map(q => presentQuestion(q))}
    />
  );
  expect(html).toContain(`<h1><span class="sr">${course.name} </span>Week\u00a01 flashcards</h1>`);

  const oneWeek = renderToStaticMarkup(
    <Reader
      code={course.code}
      name={course.name}
      weeks={[4]}
      week={4}
      speech={week.questions.map(spoken)}
      cards={week.questions.map(q => presentQuestion(q))}
    />
  );
  expect(oneWeek).toContain('</span>Week\u00a04 flashcards</h1>');
});

it('gives answers pages a quiz link in the top toolbar and avoids repeated controls on short weeks', () => {
  const [course] = courses;
  const week = course.assignments[0];
  if (!week) throw Error('Missing week fixture');
  const shortHtml = renderToStaticMarkup(
    <Reader
      code={course.code}
      name={course.name}
      weeks={[week.week]}
      week={week.week}
      speech={week.questions.map(spoken)}
      lecturesLabel="Lectures"
    >
      <ol className="wrongs">
        <li id="q1">Server rendered answer</li>
      </ol>
    </Reader>
  );
  expect(shortHtml).toContain('Server rendered answer');
  const [toolbar = '', rest = ''] = shortHtml.split('<ol class="wrongs">');
  expect(toolbar).toContain(`href="/courses/${course.code}/week/${week.week}"`);
  expect(toolbar).toContain('Take quiz');
  expect(toolbar).not.toContain('<select');
  expect(rest).not.toContain('Take week 1 as a quiz');
  expect(rest).toContain(`href="/courses/${course.code}/lectures"`);
  expect(rest).toContain('>Lectures<');
  expect(rest).toContain('>Print or save as PDF</button>');

  const longSpeech = [...week.questions, ...week.questions].map(spoken);
  const longHtml = renderToStaticMarkup(
    <Reader
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      week={week.week}
      speech={longSpeech}
    >
      <ol className="wrongs">
        <li id="q1">Server rendered answer</li>
      </ol>
    </Reader>
  );
  expect(longHtml).toContain('<select');
  expect(longHtml).toContain('Take week 1 as a quiz');
});

it('says on answers pages, which have no logo, what the site is and where the other courses are', async () => {
  const { Foot } = await import('@/components/shell');
  const html = renderToStaticMarkup(<Foot answers />);
  expect(html).toContain('<a href="/#search">Find a course</a>');
  expect(html).toContain('Past NPTEL assignments, free on NPTELPrep. Not run by NPTEL.');
  const foot = renderToStaticMarkup(<Foot />);
  expect(foot).not.toContain('Find a course');
  expect(foot).toContain('<a href="/guides">Guides</a>');
  // On a phone the home page is one screen.
  expect(renderToStaticMarkup(<Foot home />)).not.toContain('Guides');
});

it('says on the page whose course it is when another has the name, and leads to the same week of it', async () => {
  const params = Promise.resolve({ course_code: '106106126', n: '1' });
  const [course] = courses,
    other = { ...course, code: '111106001', institute: 'IIT Delhi', professor: 'Prof. B Kumar' };
  const answers = async () =>
    (await new Response((await prerender(await Answers({ params }))).prelude).text()).replace(
      /<!-- -->/g,
      ''
    );
  const practice = async () =>
    new Response(
      (
        await prerender(
          <CoursePage course={course} section="">
            <div />
          </CoursePage>
        )
      ).prelude
    ).text();
  expect(await answers()).not.toContain('Not your course?');
  try {
    shared.found.mockReturnValue({
      others: [other, { ...other, code: '111106002', weeks: [7] }],
      apart: { who: 'IIT Madras', again: '' },
    });
    const html = await answers();
    expect(html).toContain('<span class="apart">(IIT Madras)</span>');
    expect(html).toContain('Programming and Data Structures (IIT Madras) </span>Week\u00a01 ');
    expect(html).toContain('href="/courses/111106001/week/1/answers"');
    expect(html).toContain('Week 1 · Prof. B Kumar, IIT Delhi');
    expect(html).not.toContain('111106002');
    // The line with the teacher and the institute says it already.
    expect(await practice()).toContain('<p>IIT Madras</p>');
    shared.found.mockReturnValue({ others: [other], apart: { who: '', again: '60 lectures' } });
    expect(await practice()).toContain('<p>IIT Madras · 60\u00a0lectures</p>');
  } finally {
    shared.found.mockReset();
  }
});

it('gives repeated report and lecture action buttons distinct accessible names', () => {
  const reportHtml = renderToStaticMarkup(<Report code="106106126" week={1} number={3} />);
  expect(reportHtml).toContain('aria-label="Report question 3"');

  const [course] = courses;
  const lecturesHtml = renderToStaticMarkup(
    <Lectures code={course.code} weeks={course.weeks} materials={course.materials} target="" />
  );
  expect(lecturesHtml).toContain('aria-label="Add Introduction to programming to planner"');
  expect(lecturesHtml).toContain('aria-label="Save Introduction to programming"');
  expect(lecturesHtml).toContain('>Transcripts<');
  // A phone would turn “samas” into “Sanaa”, which finds nothing.
  expect(lecturesHtml).toMatch(/<input type="search"[^>]* autoCorrect="off" spellCheck="false"/);
});

it('opens lectures directly when a listed course has no practice weeks', () => {
  const html = renderToStaticMarkup(<Listings courses={courses} />);
  expect(html).toContain('href="/courses/106106126"');
  expect(html).toContain('href="/courses/106106127/lectures"');
  expect(html).toContain('Course notes');
});

it('shows course codes when two listed courses share the same name and credit', () => {
  const first = { ...courses[0], code: '105104167', professor: 'Prof. Javed N. Malik' };
  const second = { ...first, code: '105104177' };
  const lecturesOnly = { ...courses[1], code: '108106083', videoCount: 40 };
  const html = renderToStaticMarkup(<Listings courses={[first, second, lecturesOnly]} />);
  expect(html).toContain('Prof. Javed N. Malik, IIT Madras · 105104167');
  expect(html).toContain('Prof. Javed N. Malik, IIT Madras · 105104177');
  expect(html).toContain('Lectures only');
  expect(html).not.toContain('108106083</small>');
});

it('says when a course that is found has no questions for the week asked for', () => {
  const html = renderToStaticMarkup(<Listings courses={courses} week={7} />);
  expect(html).toContain('No week 7');
  expect(html).toContain('href="/courses/106106126"');
  expect(renderToStaticMarkup(<Listings courses={courses} week={1} />)).not.toContain('No week');
});

it('waits for saved progress before the quiz moves on, while an option can be tapped early', () => {
  const [course] = courses;
  for (const { questions, week } of course.assignments) {
    const html = renderToStaticMarkup(
      <Quiz
        code={course.code}
        name={course.name}
        mode="week"
        weeks={course.weeks}
        questions={questions.map(q => ({ ...presentQuestion(q), week }))}
      />
    );
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Loading');
    const answers = '/courses/' + course.code + '/week/' + week + '/answers';
    expect(html).toMatch(new RegExp('<noscript>.*href="' + answers + '".*</noscript>'));
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Skip/);
    expect(html).not.toMatch(/<input(?![^>]*disabled)/);
    expect(html).not.toMatch(/<button[^>]*class="opt [^>]*disabled/);
  }
});

/** For pages with parts that wait for data. */
async function renderPage(page: ReactNode) {
  const { prelude } = await prerender(page);
  return new Response(prelude).text();
}

it('says when a course runs, with a link to enrol while that is possible', async () => {
  const page = (code: string) =>
    renderPage(
      <CoursePage course={{ ...courses[0], code }} section="">
        <div />
      </CoursePage>
    );
  const text = (html: string) => html.replace(/<!-- -->/g, '');
  try {
    vi.useFakeTimers({ now: new Date('2027-01-20T12:00:00+05:30'), toFake: ['Date'] });
    const open = text(await page('106106126'));
    expect(open).toContain('Runs in January 2027, exam 24 April.');
    expect(open).toContain(
      '<a href="https://onlinecourses.nptel.ac.in/e-learning/preview/noc27_cs01">Enrol in noc27-cs01</a> by 25 January.'
    );
    expect(await page('106106128')).not.toContain('Runs in');
    vi.setSystemTime(new Date('2027-02-20T12:00:00+05:30'));
    const closed = text(await page('106106126'));
    expect(closed).toContain('Runs in January 2027, exam 24 April.');
    expect(closed).toContain('SWAYAM code noc27-cs01.');
    expect(closed).not.toContain('Enrol');
    vi.setSystemTime(new Date('2027-05-01T12:00:00+05:30'));
    expect(await page('106106126')).not.toContain('Runs in');
  } finally {
    vi.useRealTimers();
  }
});

it('leads from a course that runs now to what its exam needs', async () => {
  const { ExamLinks } = await import('@/components/run-line');
  try {
    vi.useFakeTimers({ now: new Date('2027-01-20T12:00:00+05:30'), toFake: ['Date'] });
    const html = await renderPage(<ExamLinks code="106106126" />);
    expect(html).toContain('January 2027 exam');
    for (const path of [
      '/semester/exam-dates',
      '/score-calculator',
      '/guides/hall-ticket',
      '/guides/previous-year-question-papers',
    ])
      expect(html).toContain(`href="${path}"`);
    expect(await renderPage(<ExamLinks code="106106128" />)).toBe('');
    vi.setSystemTime(new Date('2027-05-01T12:00:00+05:30'));
    expect(await renderPage(<ExamLinks code="106106126" />)).toBe('');
  } finally {
    vi.useRealTimers();
  }
});

it('says in the heading of each part of a course which part it is', async () => {
  const heading = async (section: '' | 'lectures' | 'study-planner', course = courses[0]) =>
    /<h1>(.*?)<\/h1>/
      .exec(
        await renderPage(
          <CoursePage course={course} section={section}>
            <div />
          </CoursePage>
        )
      )?.[1]
      ?.replace(/<[^>]+>/g, '');
  const { name } = courses[0];
  expect(await heading('')).toBe(name + ' assignments');
  expect(await heading('lectures')).toBe(name + ' lectures');
  expect(await heading('study-planner')).toBe(name + ' planner');
  const book = courses[1].materials.filter(m => m.type === 'book');
  expect(await heading('lectures', { ...courses[1], materials: book })).toBe(
    courses[1].name + ' course book'
  );
});

it('says what each course of a teacher holds and when it runs', async () => {
  const { Taught } = await import('@/components/taught');
  const list = [
    { ...courses[0], professor: 'Prof. A Rao', videoCount: 30 },
    { ...courses[0], code: '106106130', professor: 'Prof. A Rao, Prof. B Kumar' },
    { ...courses[1], code: '106106131', transcriptCount: 12 },
    { ...courses[1], code: '106106132', name: 'Networks' },
  ];
  try {
    vi.useFakeTimers({ now: new Date('2027-01-20T12:00:00+05:30'), toFake: ['Date'] });
    const rows = (teacher: boolean) =>
      renderToStaticMarkup(<Taught courses={list} semester={semester} teacher={teacher} />)
        .split('<li>')
        .slice(1)
        .map(row =>
          [...row.matchAll(/<small>(.*?)<\/small>/g)].map(([, text]) =>
            text?.replaceAll('\u00a0', ' ')
          )
        );
    expect(rows(true)).toEqual([
      [
        '106106126',
        '4 questions from 2 weeks · 30 lectures',
        'Runs in January 2027, exam 24 April',
      ],
      ['Prof. A Rao, Prof. B Kumar · 106106130', '4 questions from 2 weeks · 1 lecture'],
      ['12 transcripts'],
      ['Course notes'],
    ]);
    expect(rows(false)[0]?.[0]).toBe('Prof. A Rao · 106106126');
  } finally {
    vi.useRealTimers();
  }
});

it('lists the semester whole, by length and by exam day, each with what its heading leaves out', async () => {
  const { SemesterPage } = await import('@/components/semester-page');
  const all = await renderPage(<SemesterPage />),
    twelve = await renderPage(<SemesterPage list="12-week-courses" />),
    exams = await renderPage(<SemesterPage list="exam-dates" />);
  expect(all).toContain('<h1 class="solo">NPTEL courses in January 2027</h1>');
  expect(all).toContain('noc27-cs01 · 12 weeks · Exam 24 April');
  expect(all).toContain('href="/semester/12-week-courses"');
  expect(all).toContain('href="/semester/exam-dates"');
  expect(all).not.toContain('href="/semester"');
  expect(twelve).toContain('<h1 class="solo">NPTEL 12-week courses in January 2027</h1>');
  expect(twelve).toContain('noc27-cs01 · Exam 24 April');
  expect(twelve).toContain('<dt>Exams</dt><dd>24 April</dd>');
  expect(exams).toContain('<h1 class="solo">NPTEL exam dates for January 2027 courses</h1>');
  expect(exams).toMatch(/<h2 id="2027-04-24">Saturday, 24 April/);
  expect(exams).toContain('noc27-cs01 · 12 weeks');
  expect(exams).not.toContain('Exam 24 April');
  // A course that is not on this site is listed too, without a link to a page here.
  expect(exams).toContain('<div><b>A New Course</b>');
});

it('links to lectures with a visible button when a course has no questions', async () => {
  const withLectures = renderToStaticMarkup(<Practice code="106106127" weeks={[]} hasLectures />);
  expect(withLectures).toContain('href="/courses/106106127/lectures"');
  expect(withLectures).toContain('Open lectures');
  expect(withLectures).not.toContain('class="mini"');

  const withBookOnly = renderToStaticMarkup(
    <Practice code="106106127" weeks={[]} hasLectures bookOnly />
  );
  expect(withBookOnly).toContain('href="/courses/106106127/lectures"');
  expect(withBookOnly).toContain('Open course book');

  const withoutLectures = renderToStaticMarkup(
    <Practice code="106106127" weeks={[]} hasLectures={false} />
  );
  expect(withoutLectures).toContain('No questions yet.');
  expect(withoutLectures).not.toContain('/lectures');

  const emptyLectures = renderToStaticMarkup(
    <Lectures code="106106126" weeks={[1, 2]} materials={[]} target="" />
  );
  expect(emptyLectures).toContain('No lectures yet.');
  expect(emptyLectures).toContain('href="/courses/106106126"');
  expect(emptyLectures).toContain('Open practice');

  const noLectNav = await renderPage(
    <CoursePage course={{ ...courses[0], materials: [] }} section="">
      <div />
    </CoursePage>
  );
  expect(noLectNav).not.toContain('/lectures');
  const noQNav = await renderPage(
    <CoursePage course={courses[1]} section="lectures">
      <div />
    </CoursePage>
  );
  expect(noQNav).not.toContain('>Practice<');
});

it('shows question progress and End exam during timed exams', () => {
  const [course] = courses;
  const items = course.assignments.flatMap(a =>
    a.questions.map(q => ({ ...presentQuestion(q), week: a.week }))
  );
  const html = renderToStaticMarkup(
    <Quiz
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      mode="exam"
      questions={items}
    />
  );
  expect(html).toContain('role="timer"');
  expect(html).toContain('Question 1 of 4');
  expect(html).toContain('End exam');
});

it('keeps the question apart from its number, so a translator follows it to the next one', () => {
  const [course] = courses;
  const [question] = course.assignments.flatMap(a =>
    a.questions.map(q => ({ ...presentQuestion(q), week: a.week }))
  );
  if (!question) throw Error('Missing question fixture');
  const html = renderToStaticMarkup(
    <Quiz
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      mode="practice"
      questions={[{ ...question, content: 'Which one is FIFO?' }]}
    />
  );
  expect(html).toContain('</span><span>Which one is FIFO?</span></h1>');
});

it('lists every question of a long exam by number, and only the blank ones before it ends', () => {
  const [course] = courses;
  const [question] = course.assignments.flatMap(a =>
    a.questions
      .filter(q => q.kind === 'choice' && !q.multiple)
      .map(q => ({ ...presentQuestion(q), week: a.week }))
  );
  if (!question) throw Error('Missing question fixture');
  const questions = Array.from({ length: 25 }, (_, i) => ({ ...question, number: i + 1 }));
  const long = renderToStaticMarkup(
    <Quiz
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      mode="exam"
      questions={questions}
    />
  );
  expect(long).toMatch(/<button class="jump" aria-haspopup="dialog"[^>]*><span>Question 1 of 25</);
  expect(long).not.toContain('class="strip');

  const state = start(questions, 'exam', 0);
  for (const { week, number } of questions)
    if (number !== 5 && number !== 18)
      state.answers[week + '-' + number] = { selectedOptions: [0], text: '' };
  const names = (sheet: 'list' | 'end') =>
    [
      ...renderToStaticMarkup(<Strip sheet={sheet} state={state} send={() => {}} />).matchAll(
        /<button type="button"[^>]*aria-label="([^"]+)"/g
      ),
    ].map(match => match[1]);
  expect(names('end')).toEqual(['Question 5, not answered', 'Question 18, not answered']);
  expect(names('list')).toHaveLength(25);
  expect(names('list')[0]).toBe('Question 1, answered');
});

it('keeps the week apart from the link beside it when the page is translated', () => {
  const [course] = courses;
  const [question] = course.assignments.flatMap(({ week, questions }) =>
    questions.map(q => ({ ...presentQuestion(q), week }))
  );
  if (!question) throw Error('Missing question fixture');
  const html = renderToStaticMarkup(
    <Quiz
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      mode="week"
      questions={[question]}
    />
  );
  expect(html).toMatch(
    /<b>(Week \d+)<\/b> <a [^>]*class="also"[^>]*><span class="sr">\1<\/span> Answers/
  );
});

it('treats data saver and slow connections as saving data', () => {
  const check = (connection: Record<string, unknown> | undefined) => {
    vi.stubGlobal('navigator', connection ? { connection } : {});
    try {
      return savingData();
    } finally {
      vi.unstubAllGlobals();
    }
  };
  expect(check(undefined)).toBe(false);
  expect(check({ saveData: false, effectiveType: '4g', downlink: 10, rtt: 50 })).toBe(false);
  expect(check({ saveData: true, effectiveType: '4g', downlink: 10, rtt: 50 })).toBe(true);
  expect(check({ saveData: false, effectiveType: '2g' })).toBe(true);
  // Most phones on mobile data look like this, and tabs must still open at once.
  expect(check({ saveData: false, effectiveType: '3g', downlink: 1.5, rtt: 300 })).toBe(false);
});

it('shows lectures-only courses and zero-question subjects across subject pages', async () => {
  const textile = renderToStaticMarkup(await Courses({ id: '116', query: {} }));
  expect(textile).toContain('<h1>Textile Engineering</h1>');
  expect(textile).toContain('1 course');
  expect(textile).toContain('Textile Fibres');
  expect(textile).toContain('value="/subjects/textile-engineering" selected=""');
  expect(textile).not.toContain('Most questions');

  const cs = renderToStaticMarkup(await Courses({ id: '106', query: {} }));
  expect(cs).toContain('2 courses');
  expect(cs).toContain('Programming and Data Structures');
  expect(cs).toContain('Introduction to Algorithms');
  expect(cs).toContain('value="/subjects/textile-engineering"');
  expect(cs).toContain('Most questions');
});

it('shows non-English single-file languages, cleans multi-language labels and marks deep-linked files', () => {
  const html = renderToStaticMarkup(
    <Lectures
      code="106106126"
      weeks={[]}
      target="course-book"
      materials={[
        {
          id: 'course-book',
          type: 'book',
          title: 'Course Book',
          links: [{ language: 'Punjabi', url: 'https://example.org/book-pa.pdf' }],
        },
        {
          id: 'lecture-1',
          type: 'video',
          title: 'Lecture 1: Basics',
          url: 'https://example.org/lec1.mp4',
        },
        {
          id: 'transcript-1',
          type: 'transcript',
          title: 'Lecture 1: Basics',
          links: [{ language: 'Tamil', url: 'https://example.org/lec1-ta.pdf' }],
        },
        {
          id: 'lecture-2',
          type: 'video',
          title: 'Lecture 2: More',
          url: 'https://example.org/lec2.mp4',
        },
        {
          id: 'transcript-2',
          type: 'transcript',
          title: 'Lecture 2: More',
          links: [
            { language: 'english-Verified', url: 'https://example.org/lec2-en.pdf' },
            { language: 'Hindi', url: 'https://example.org/lec2-hi.pdf' },
          ],
        },
      ]}
    />
  );
  expect(html).toContain('data-active="true"');
  expect(html).toContain('All transcripts in one file · Punjabi');
  expect(html).toContain('>Transcript (Tamil)<');
  expect(html).toContain('class="mini" aria-expanded="false">Transcript<');

  const openMulti = renderToStaticMarkup(
    <Lectures
      code="106106126"
      weeks={[]}
      target="lecture-2"
      materials={[
        {
          id: 'lecture-2',
          type: 'video',
          title: 'Lecture 2: More',
          url: 'https://example.org/lec2.mp4',
        },
        {
          id: 'transcript-2',
          type: 'transcript',
          title: 'Lecture 2: More',
          links: [
            { language: 'english-Verified', url: 'https://example.org/lec2-en.pdf' },
            { language: 'Hindi', url: 'https://example.org/lec2-hi.pdf' },
          ],
        },
      ]}
    />
  );
  expect(openMulti).toContain('>English<');
  expect(openMulti).not.toContain('english-Verified');
  expect(openMulti).toContain('<video aria-label="More" controls="" playsInline=""');
});

it('lists the written lectures of an old course, each of which opens its page', () => {
  const html = renderToStaticMarkup(
    <Lectures
      code="116102016"
      weeks={[]}
      target=""
      materials={[
        {
          id: 'notes-1',
          type: 'notes',
          title: 'Singeing',
          links: [{ language: 'English', url: 'https://example.org/singeing.htm' }],
        },
      ]}
    />
  );
  expect(html).toContain('<a href="https://example.org/singeing.htm" target="_blank"');
  expect(html).toContain('<b>Singeing</b><small>Lecture 1 notes</small>');
});

it('tells a screen reader which question it is on and how many answers it takes', () => {
  const [course] = courses;
  const questions = course.assignments.flatMap(a =>
    a.questions.map(q => ({ ...presentQuestion(q), week: a.week }))
  );
  const multiple = questions
    .filter(q => q.kind === 'choice' && q.multiple)
    .map(q => ({ ...q, text: 'Which are prime?' }));
  expect(multiple.length).toBeGreaterThan(0);
  const html = renderToStaticMarkup(
    <Quiz
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      mode="week"
      questions={multiple}
    />
  );
  expect(html).toContain('Question 1 of ' + multiple.length + '.');
  expect(html).toContain('aria-describedby="hint"');
  expect(html).toContain('id="hint">Pick every right answer.');
});

it('keeps room for the right answer before a typed answer is checked, but not in an exam', () => {
  const [course] = courses;
  const typed = presentQuestion({
    kind: 'text',
    number: 1,
    text: 'Find the probability.',
    answers: [{ type: 'range', min: 0.399, max: 0.401 }],
  });
  const page = (mode: 'practice' | 'exam') =>
    renderToStaticMarkup(
      <Quiz
        code={course.code}
        name={course.name}
        weeks={course.weeks}
        mode={mode}
        questions={[{ ...typed, week: 1 }]}
      />
    );
  expect(page('practice')).toContain(
    '<p class="typed-room later" aria-hidden="true">Wrong, it’s any number from 0.399 to 0.401</p>'
  );
  expect(page('exam')).not.toContain('0.399');
});

it('offers a retry button and offline message when a lecture video fails to load', () => {
  const offline = renderToStaticMarkup(<Unplayable code="106106126" offline onRetry={() => {}} />);
  expect(offline).toContain('role="status"');
  expect(offline).toContain('You’re offline.');
  expect(offline).toContain('>Try again<');
  expect(offline).toContain('href="https://nptel.ac.in/courses/106106126"');

  const broken = renderToStaticMarkup(
    <Unplayable
      code="106106126"
      offline={false}
      watchUrl="https://www.youtube.com/watch?v=8mAITcNt710"
      onRetry={() => {}}
    />
  );
  expect(broken).toContain('This video didn’t load.');
  expect(broken).toContain('>Try again<');
  expect(broken).toContain('href="https://www.youtube.com/watch?v=8mAITcNt710"');
  expect(broken).toContain('>Open on YouTube<');

  const ytEmbed = renderToStaticMarkup(
    <Lectures code="106106126" weeks={[1]} materials={courses[0].materials} target="lecture-1" />
  );
  expect(ytEmbed).toContain('src="https://www.youtube.com/embed/8mAITcNt710"');
  expect(ytEmbed).toContain('referrerPolicy="strict-origin-when-cross-origin"');
  expect(ytEmbed).toContain('allowFullScreen=""');
});

it.each([true, false])(
  'draws no ring where the focus is moved after typing (ringed: %s)',
  ringed => {
    let leave = () => {};
    const el = {
      focus: vi.fn(),
      matches: () => ringed,
      toggleAttribute: vi.fn(),
      addEventListener: (_: string, left: () => void) => {
        leave = left;
      },
    };
    focusWithoutRing(el);
    expect(el.focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
    leave();
    expect(el.toggleAttribute.mock.calls).toEqual(
      ringed ? [true, false].map(on => ['data-unringed', on]) : []
    );
  }
);
it('closes the keyboard of a phone when Enter is pressed in a search box', () => {
  const press = (key: string, touch: boolean, isComposing = false) => {
    const blur = vi.fn();
    closeKeyboard({ key, nativeEvent: { isComposing }, currentTarget: { blur } }, touch);
    return blur.mock.calls.length;
  };
  expect(press('Enter', true)).toBe(1);
  expect(press('a', true)).toBe(0);
  // Enter also picks a word while Hindi or Tamil is typed in Latin letters.
  expect(press('Enter', true, true)).toBe(0);
  expect(press('Enter', false)).toBe(0);
});

it('lets Enter submit after a mouse click on an option without breaking Tab + Enter', () => {
  const match =
    (...selectors: string[]) =>
    (s: string) =>
      selectors.includes(s);
  expect(enterAdvances(null)).toBe(true);
  expect(enterAdvances({ closest: match('input') })).toBe(true);
  expect(enterAdvances({ closest: match('button,a') }, true)).toBe(true);
  expect(enterAdvances({ closest: match('button,a') }, false)).toBe(false);
});

it('scrolls an opened lecture player into view without pushing its title off the top', () => {
  expect(revealOffset(200, 650, 720)).toBe(0);
  expect(revealOffset(240, 800, 720)).toBe(96);
  expect(revealOffset(589, 1149, 720)).toBe(445);
  expect(revealOffset(120, 900, 720)).toBe(104);
  expect(revealOffset(10, 800, 720)).toBe(0);
  // Above a fixed phone bottom navigation bar (top at 779px on an 844px screen).
  expect(revealOffset(539, 828, 779)).toBe(65);
  // Rotation moves an open player below or above the landscape screen.
  expect(keepOffset(484, 810, 390)).toBe(436);
  expect(keepOffset(-120, 200, 390)).toBe(-136);
  expect(keepOffset(40, 350, 390)).toBe(0);
});

it('goes to the open lecture from a link, but stays at the old place after a reload', () => {
  expect(keepsPlace({ type: 'navigate' })).toBe(false);
  expect(keepsPlace({ type: 'reload' })).toBe(true);
  expect(keepsPlace({ type: 'back_forward' })).toBe(true);
  expect(keepsPlace(undefined)).toBe(false);
});

it('starts a list with the row of the open lecture, so that its video plays on', () => {
  expect(firstRows(-1)).toBe(24);
  expect(firstRows(3)).toBe(24);
  expect(firstRows(90)).toBe(91);
});

it('brings back the search and filter of a lecture list after Back', () => {
  const left = { lectureList: '106106183', lectureSearch: 'catalan', lectureFilter: 'docs' };
  expect(narrowed(left, '106106183')).toEqual({ query: 'catalan', filter: 'docs' });
  const whole = { query: '', filter: 'all' };
  expect(narrowed(left, '106106182')).toEqual(whole);
  for (const other of [undefined, null, 'x', {}, { ...left, lectureSearch: 5, lectureFilter: 1 }])
    expect(narrowed(other, '106106183')).toEqual(whole);
});

it('hides discussion search and filters when there are no posts or no weeks', () => {
  const emptyReadOnly = renderToStaticMarkup(
    <Forum code="106106126" weeks={[1, 2]} posts={[]} signed={false} enabled={false} />
  );
  expect(emptyReadOnly).toContain('No posts yet.');
  expect(emptyReadOnly).toContain('New posts are off for now.');
  expect(emptyReadOnly).not.toContain('Search posts');
  expect(emptyReadOnly).not.toContain('<select');

  const emptySignedIn = renderToStaticMarkup(
    <Forum code="106106126" weeks={[1, 2]} posts={[]} signed enabled />
  );
  expect(emptySignedIn).toContain('New post');
  expect(emptySignedIn).not.toContain('off for now');
  expect(emptySignedIn).not.toContain('Search posts');
  expect(emptySignedIn).not.toContain('<select');

  const withPostNoWeeks = renderToStaticMarkup(
    <Forum
      code="106106127"
      weeks={[]}
      posts={[
        {
          id: 'p1',
          by: 'Student',
          own: false,
          edit: false,
          when: 'yesterday',
          title: 'Book link',
          content: 'Where is the PDF?',
          tags: [],
          week: null,
          likes: 0,
          liked: false,
          replies: [],
        },
      ]}
      signed={false}
      enabled={false}
    />
  );
  expect(withPostNoWeeks).toContain('Search posts');
  expect(withPostNoWeeks).toContain('Newest');
  expect(withPostNoWeeks).not.toContain('Every week');
});

it('hides Previous and Next on single-question flashcards and gives empty quizzes a heading', () => {
  const [course] = courses;
  const one = course.assignments[1];
  if (!one) throw Error('Missing week fixture');
  const single = one.questions.slice(0, 1);
  const cardsHtml = renderToStaticMarkup(
    <Reader
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      week={one.week}
      speech={single.map(spoken)}
      cards={single.map(q => presentQuestion(q))}
    />
  );
  expect(cardsHtml).toContain('1 of 1');
  expect(cardsHtml).not.toContain('>Previous<');
  expect(cardsHtml).not.toContain('>Next<');

  const emptyQuiz = renderToStaticMarkup(
    <Quiz
      code={course.code}
      name={course.name}
      weeks={[]}
      mode="practice"
      backHref={'/courses/' + course.code + '/lectures'}
      fallbackLabel="Open lectures"
      questions={[]}
    />
  );
  expect(emptyQuiz).toContain(`<h1><span class="sr">${course.name} </span>Quiz</h1>`);
  expect(emptyQuiz).toContain('No questions here.');
  expect(emptyQuiz).toContain(`href="/courses/${course.code}/lectures"`);
  expect(emptyQuiz).toContain('Open lectures');

  const filteredEmpty = renderToStaticMarkup(
    <Quiz code={course.code} name={course.name} weeks={[1, 2]} mode="practice" questions={[]} />
  );
  expect(filteredEmpty).toContain(`href="/courses/${course.code}"`);
  expect(filteredEmpty).toContain('Open practice');
});

it('opens the task sheet with the chosen lecture before the rest of a long menu', () => {
  const items = Array.from({ length: 500 }, (_, i) => ({ id: 'l' + i, title: 'Lecture ' + i }));
  const html = renderToStaticMarkup(
    <TaskSheet code="106106126" items={items} source="l300" close={vi.fn()} saved={vi.fn()} />
  );
  expect(html).toContain('<option value="l300" selected="">Lecture 300</option>');
  expect(html.match(/<option/g)).toHaveLength(2);
});

it('links planner tasks to their lecture or week when that item exists in the course', () => {
  const sources = [
    { id: 'week-2', title: 'Week 2 questions' },
    { id: 'lecture-11', title: 'Graphs' },
    { id: 'lecture-12', title: 'Trees' },
    { id: 'lecture-13', title: 'Lecture 13: Revision' },
    { id: 'lecture-14', title: 'Lecture 14: Revision' },
    { id: 'course-book', title: 'Course book' },
  ];
  const href = (materialId: string, title: string) =>
    taskHref('106105191', { materialId, title }, sources)?.replace('/courses/106105191', '');
  expect(href('week-2', 'Week 2 questions')).toBe('/week/2');
  expect(href('week-2', 'Finish this')).toBe('/week/2');
  expect(href('lecture-12', 'Trees')).toBe('/lectures?material=lecture-12');
  expect(href('course-book', 'Course book')).toBe('/lectures?material=course-book');
  expect(href('', 'Trees')).toBeUndefined();
  expect(href('lecture-99', 'Sorting')).toBeUndefined();
  // The list has been numbered again since the task was added.
  expect(href('lecture-12', 'Graphs')).toBe('/lectures?material=lecture-11');
  expect(href('lecture-99', 'Lecture 10 : Graphs')).toBe('/lectures?material=lecture-11');
  // The student's own title, and one that two lectures have.
  expect(href('lecture-12', 'Watch again')).toBe('/lectures?material=lecture-12');
  expect(href('lecture-12', 'Revision')).toBe('/lectures?material=lecture-12');
});

it('renders every lecture on the server so search engines and deep links see the whole list', () => {
  const materials = Array.from({ length: 60 }, (_, i) => ({
    id: 'lecture-' + (i + 1),
    type: 'video' as const,
    title: 'Lecture ' + (i + 1) + ': Topic ' + (i + 1),
    url: 'https://example.org/lec' + (i + 1) + '.mp4',
  }));
  const html = renderToStaticMarkup(
    <Lectures code="106106183" weeks={[]} materials={materials} target="" />
  );
  expect(html.match(/<li\b/g)).toHaveLength(60);
  expect(html).toContain('Topic 60');
});

it('clears home search on bare home links and empty hashes while keeping #search focus', () => {
  expect(homeHashQuery('#q=aircraft+design')).toEqual({ query: 'aircraft design' });
  expect(homeHashQuery('')).toEqual({ query: '' });
  expect(homeHashQuery('#search')).toEqual({ focus: true });
  expect(isHomeResetLink('http://127.0.0.1:4183/', 'http://127.0.0.1:4183/#q=aircraft')).toBe(true);
  expect(
    isHomeResetLink('http://127.0.0.1:4183/#search', 'http://127.0.0.1:4183/#q=aircraft')
  ).toBe(false);
  expect(
    isHomeResetLink('http://127.0.0.1:4183/courses', 'http://127.0.0.1:4183/#q=aircraft')
  ).toBe(false);
  expect(isHomeResetLink('https://example.org/', 'http://127.0.0.1:4183/#q=aircraft')).toBe(false);
  expect(isSwayamRunCode('noc24-cs43')).toBe(true);
  expect(isSwayamRunCode('https://onlinecourses.nptel.ac.in/noc24_cs43/preview')).toBe(true);
  expect(isSwayamRunCode('machine learning')).toBe(false);
});
