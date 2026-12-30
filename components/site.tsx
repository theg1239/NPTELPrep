import { Go } from './go';
import type { ReactNode } from 'react';
import { Icon, Tile } from './icon';
import { Page } from './shell';
import { clean, people, type Listing } from '@/lib/catalog';
import { subjectOf, subjectPath, subjects } from '@/lib/subjects';
import { getCourse } from '@/lib/course-store';
export { Page, github } from './shell';
const tabs = [
  ['', 'Practice', 'list'],
  ['lectures', 'Lectures', 'play'],
  ['study-planner', 'Planner', 'weeks'],
  ['discussions', 'Discussion', 'chat'],
] as const;
type Section = (typeof tabs)[number][0];
export type CourseParams = { params: Promise<{ course_code: string }> };
export type Query = Promise<Record<string, string | string[] | undefined>>;
/** For the pages that are tools, not something to land on from a search. */
export function courseMetadata(title: string) {
  return async ({ params }: CourseParams) => {
    const course = await getCourse((await params).course_code);
    return { title: clean(course.name) + ' ' + title, robots: { index: false, follow: true } };
  };
}
export function CoursePage({
  course,
  section,
  children,
}: {
  course: Listing;
  section: Section;
  children: ReactNode;
}) {
  const path = '/courses/' + course.code,
    subject = subjectOf(course.code);
  return (
    <Page course>
      <div className="about">
        <div className="title">
          {subject && course.questionCount ? (
            <Go href={subjectPath(subject)}>
              <Tile id={subject} />
              <span className="sr">More {subjects[subject].title} courses</span>
            </Go>
          ) : (
            <Tile id={subject} />
          )}
          <div>
            <h1>{clean(course.name)}</h1>
            {people(course) && <p>{people(course)}</p>}
          </div>
        </div>
        <nav className="tabs" aria-label="Course">
          {tabs.map(([slug, label, icon]) => (
            <Go
              key={slug}
              soon={section !== slug && (slug === '' || slug === 'lectures' || 'later')}
              href={path + (slug ? '/' + slug : '')}
              aria-current={section === slug ? 'page' : undefined}
            >
              <Icon name={icon} />
              {label}
            </Go>
          ))}
        </nav>
      </div>
      <div className="part">{children}</div>
    </Page>
  );
}
