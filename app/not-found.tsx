import { Go } from '@/components/go';
import { Notice } from '@/components/shell';
import { clean, coursePath } from '@/lib/catalog';
import { lifetime } from '@/worker/lifetime';
export const metadata = { title: 'Page not found', robots: { index: false } };
export default function NotFound() {
  // Set when only the end of the address is wrong, as in /courses/106105166/week/33.
  const course = lifetime.getStore()?.course;
  if (course)
    return (
      <Notice
        icon="doc"
        title="There is no page here"
        text={'This link may be old or wrong, but the course is here: ' + clean(course.name) + '.'}
      >
        <Go className="btn" href={coursePath(course)}>
          Open the course
        </Go>
        <Go className="btn quiet" href="/#search">
          Find another
        </Go>
      </Notice>
    );
  return (
    <Notice icon="doc" title="There is no page here" text="This link may be old or wrong.">
      <Go className="btn" href="/#search">
        Find a course
      </Go>
      <Go className="btn quiet" href="/">
        Go home
      </Go>
    </Notice>
  );
}
