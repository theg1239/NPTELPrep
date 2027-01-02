import type { Listing } from '@/lib/catalog';
import { getCatalog, getNamesakes } from '@/lib/course-store';
import { courseLinks, relatedCourses } from '@/lib/directory';
import { Go } from './go';
import { Listings } from './listings';

export async function MoreCourses({ course }: { course: Listing }) {
  // These links are extra. Without the catalog the course itself still opens.
  const catalog = await getCatalog().catch((error: unknown) => {
    console.error('Related courses unavailable', error);
  });
  if (!catalog) return null;
  const { courses } = catalog;
  const { institute, teachers } = courseLinks(course, courses);
  const related = relatedCourses(course, courses, (await getNamesakes(course)).others);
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
