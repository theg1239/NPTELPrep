import { Page } from '@/components/site';
import { Data } from '@/components/data';
import { Go } from '@/components/go';
import { getCatalog } from '@/lib/course-store';
import { many } from '@/lib/catalog';
import { institutes } from '@/lib/directory';
import { graph, trail } from '@/lib/seo';
export { instituteIndex as metadata } from '@/lib/seo';

export default async function Institutes() {
  const groups = institutes((await getCatalog()).courses);
  return (
    <Page>
      <Data json={graph(trail(['Institutes', '/institutes']))} />
      <h1 className="solo">NPTEL courses by institute</h1>
      <ul className="rows list">
        {[...groups.values()]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(({ name, path, courses }) => (
            <li key={path}>
              <Go href={path}>
                <b className="t">{name}</b>
                <small>{many(courses.length, 'course')}</small>
              </Go>
            </li>
          ))}
      </ul>
    </Page>
  );
}
