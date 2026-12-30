import type { Listing } from '@/lib/catalog';
import { getCatalog } from '@/lib/course-store';
import { courseLinks, relatedCourses } from '@/lib/directory';
import { Go } from './go';
import { Listings } from './listings';

export async function MoreCourses({ course }: { course: Listing }) {
  const { courses } = await getCatalog();
  const { institute, teachers } = courseLinks(course, courses);
  const related = relatedCourses(course, courses);
  if (!institute && !related.length) return null;
  return (
    <section>
      <h2>More courses</h2>
      {institute && (
        <p className="byweek">
          <Go href={institute.path}>From {institute.name}</Go>
          {teachers.map(({ name, path }) => (
            <Go key={path} href={path}>
              By {name}
            </Go>
          ))}
        </p>
      )}
      {related.length > 0 && <Listings courses={related} plain />}
    </section>
  );
}
