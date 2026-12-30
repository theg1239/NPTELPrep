import { expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { presentQuestion } from '@/lib/question-view';
import { courses } from './fixtures';

vi.mock('@/lib/actions/reports', () => ({ reportQuestion: vi.fn() }));
vi.mock('@/lib/actions/review', () => ({ reviewIndex: vi.fn() }));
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

import { Listings } from '@/components/listings';
import { savingData } from '@/components/go';
import { Quiz } from '@/components/quiz';
import { Reader } from '@/components/reader';
import { Report } from '@/components/question';
import { Lectures } from '@/app/courses/[course_code]/lectures/lectures';
import { Practice } from '@/app/courses/[course_code]/practice-grid';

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
      cards
      questions={week.questions.map(presentQuestion)}
    />
  );
  expect(html).toContain(`<h1><span class="sr">${course.name} </span>Flashcards</h1>`);
  expect(html).toContain('aria-pressed="false"');
});

it('gives answers pages a quiz link in the top toolbar', () => {
  const [course] = courses;
  const week = course.assignments[0];
  if (!week) throw Error('Missing week fixture');
  const html = renderToStaticMarkup(
    <Reader
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      week={week.week}
      cards={false}
      questions={week.questions.map(presentQuestion)}
    />
  );
  const toolbar = html.split('<ol class="wrongs">')[0] ?? '';
  expect(toolbar).toContain(`href="/courses/${course.code}/week/${week.week}"`);
  expect(toolbar).toContain('Take quiz');

  const serverRendered = renderToStaticMarkup(
    <Reader
      code={course.code}
      name={course.name}
      weeks={course.weeks}
      week={week.week}
      cards={false}
      speech={[{ number: 1, text: 'Sample question. Answer: Queue' }]}
    >
      <ol className="wrongs">
        <li id="q1">Server rendered answer</li>
      </ol>
    </Reader>
  );
  expect(serverRendered).toContain('Server rendered answer');
  expect(serverRendered).toContain('Listen');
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
});

it('opens lectures directly when a listed course has no practice weeks', () => {
  const html = renderToStaticMarkup(<Listings courses={courses} />);
  expect(html).toContain('href="/courses/106106126"');
  expect(html).toContain('href="/courses/106106127/lectures"');
});

it('keeps quiz answers unavailable while saved progress is loading', () => {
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
    expect(html).toMatch(/<(button|input)[^>]*class="(opt |typed )[^"]*"[^>]*disabled/);
  }
});

it('links to lectures with a visible button when a course has no questions', () => {
  const withLectures = renderToStaticMarkup(<Practice code="106106127" weeks={[]} hasLectures />);
  expect(withLectures).toContain('href="/courses/106106127/lectures"');
  expect(withLectures).toContain('Open lectures');
  expect(withLectures).not.toContain('class="mini"');

  const withoutLectures = renderToStaticMarkup(
    <Practice code="106106127" weeks={[]} hasLectures={false} />
  );
  expect(withoutLectures).toContain('No questions yet.');
  expect(withoutLectures).not.toContain('/lectures');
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
  expect(check({ saveData: false, effectiveType: '3g', downlink: 5, rtt: 50 })).toBe(true);
  expect(check({ saveData: false, effectiveType: '4g', downlink: 1.5, rtt: 50 })).toBe(true);
  expect(check({ saveData: false, effectiveType: '4g', downlink: 5, rtt: 150 })).toBe(true);
});
