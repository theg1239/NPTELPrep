import { getCatalog } from '@/lib/course-store';
import { subjectCounts, subjectPath, subjects } from '@/lib/subjects';
import { filterCourses, many } from '@/lib/catalog';
import { graph, page, site } from '@/lib/seo';
import { Data } from '@/components/data';
import { Listings } from '@/components/listings';
import { Page } from '@/components/site';
import { Go } from '@/components/go';
import { Tile } from '@/components/icon';
import { Search, More } from '@/components/home';
export const metadata = page(
  '/',
  'NPTELPrep: NPTEL assignment answers, quizzes and lectures',
  'Practise past NPTEL assignments week by week. Take each week as a quiz, read the questions with answers, and find lecture videos and transcripts. Free.'
);
export default async function Home() {
  const { courses } = await getCatalog(),
    counts = subjectCounts(courses),
    popular = filterCourses(
      courses.filter(c => c.questionCount >= 50),
      '',
      'popular'
    ).slice(0, 12);
  return (
    <Page home>
      <Data
        json={graph(
          { '@type': 'WebSite', name: 'NPTELPrep', url: site },
          { '@type': 'Organization', name: 'NPTELPrep', url: site, logo: site + '/icon-512.png' }
        )}
      />
      <Search>
        <h2>Subjects</h2>
        <ul className="subs">
          {counts.map(([id, n]) => (
            <li key={id}>
              <Go soon href={subjectPath(id)}>
                <Tile id={id} />
                <span className="t">
                  <b>{subjects[id].name}</b>
                  <small>{many(n, 'course')}</small>
                </span>
              </Go>
            </li>
          ))}
        </ul>
        <div className="acts">
          {counts.length > 12 && <More count={counts.length} />}
          <Go soon className="btn quiet" href="/courses">
            All courses
          </Go>
        </div>
        <h2>Popular courses</h2>
        <Listings courses={popular} plain />
      </Search>
    </Page>
  );
}
