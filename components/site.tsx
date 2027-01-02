import { Go } from './go';
import type { ReactNode } from 'react';
import { Icon, Tile } from './icon';
import { RunLine } from './run-line';
import { Page } from './shell';
import { clean, people } from '@/lib/catalog';
import type { CourseDocument } from '@/lib/course-data';
import { subjectOf, subjectPath, subjects } from '@/lib/subjects';
import { getCourse, getNamesakes } from '@/lib/course-store';
import { toolPage, type ToolSection } from '@/lib/seo';
export { Page, github } from './shell';
const tabs = [
  ['', 'Practice', 'list'],
  ['lectures', 'Lectures', 'play'],
  ['study-planner', 'Planner', 'weeks'],
  ['discussions', 'Discussion', 'chat'],
] as const;
type Section = (typeof tabs)[number][0];
/** What the heading calls each part of a course, after its name. */
const parts = {
  '': 'assignments',
  lectures: 'lectures',
  'study-planner': 'planner',
  discussions: 'discussion',
} satisfies Record<Section, string>;
export type CourseParams = { params: Promise<{ course_code: string }> };
export type Query = Promise<Record<string, string | string[] | undefined>>;
/** For the pages that are tools, not something to land on from a search. */
export function courseMetadata(section: ToolSection) {
  return async ({ params }: CourseParams) =>
    toolPage(await getCourse((await params).course_code), section);
}
export async function CoursePage({
  course,
  section,
  children,
}: {
  course: CourseDocument;
  section: Section;
  children: ReactNode;
}) {
  const { apart } = await getNamesakes(course),
    credit = [people(course), apart?.again.replace(' ', '\u00a0')].filter(Boolean).join(' · ');
  const path = '/courses/' + course.code,
    subject = subjectOf(course.code),
    bookOnly = course.materials.length > 0 && course.materials.every(m => m.type === 'book');
  const shown = tabs.filter(
    ([slug]) =>
      slug === section ||
      (slug === ''
        ? course.weeks.length > 0
        : slug === 'lectures'
          ? course.materials.length > 0
          : true)
  );
  return (
    <Page course>
      <div className="about">
        <div className="title">
          {subject ? (
            <Go href={subjectPath(subject)}>
              <Tile id={subject} />
              <span className="sr">More {subjects[subject].title} courses</span>
            </Go>
          ) : (
            <Tile id={subject} />
          )}
          <div>
            <h1>
              {clean(course.name)
                .split('/')
                .flatMap((part, i, all) =>
                  i < all.length - 1 ? [part + '/', <wbr key={i} />] : part
                )}{' '}
              <span className="what">
                {section === 'lectures' && bookOnly ? 'course book' : parts[section]}
              </span>
            </h1>
            {credit && <p>{credit}</p>}
            <RunLine code={course.code} />
          </div>
        </div>
        <nav className="tabs" aria-label="Course">
          {shown.map(([slug, label, icon]) => (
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
