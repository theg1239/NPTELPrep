import type { Viewport } from 'next';
import { getCatalog } from '@/lib/course-store';
import { subjectCounts, subjectOf, subjectPath, subjects } from '@/lib/subjects';
import { clean, many, sortCourses } from '@/lib/catalog';
import { graph, page, site } from '@/lib/seo';
import { Data } from '@/components/data';
import { Page } from '@/components/site';
import { Go } from '@/components/go';
import { Tile } from '@/components/icon';
import { Search } from '@/components/home';
export const metadata = page(
  '/',
  'NPTELPrep: NPTEL assignment answers, quizzes and lectures',
  'Practise past NPTEL assignments week by week. Take each week as a quiz, read the questions with answers, and find lecture videos and transcripts. Free.'
);
// The keyboard goes over the page. Were the page made shorter, the search box would move on a tap.
export const viewport: Viewport = { interactiveWidget: 'resizes-visual' };
export default async function Home() {
  const { courses } = await getCatalog(),
    counts = subjectCounts(courses);
  // Enough questions to be worth starting with.
  const full = sortCourses(
    courses.filter(c => c.questionCount >= 60),
    'popular'
  );
  return (
    <Page home>
      <Data
        json={graph(
          { '@type': 'WebSite', name: 'NPTELPrep', url: site },
          { '@type': 'Organization', name: 'NPTELPrep', url: site, logo: site + '/icon-512.png' }
        )}
      />
      <Search
        side={
          <nav className="subjects" aria-label="Subjects">
            <h2>Subjects</h2>
            <ul>
              {counts.map(([id, n]) => (
                <li key={id}>
                  <Go soon="later" href={subjectPath(id)}>
                    <Tile id={id} />
                    <b>{subjects[id].name}</b>
                    <small>
                      {n}
                      <span className="sr"> courses</span>
                    </small>
                  </Go>
                </li>
              ))}
            </ul>
          </nav>
        }
      >
        <div className="shelves">
          {counts.slice(0, 6).map(([id, n]) => (
            <section key={id}>
              <h2>
                <Go href={subjectPath(id)}>{subjects[id].name}</Go>
              </h2>
              <ul>
                {full
                  .filter(c => subjectOf(c.code) === id)
                  .slice(0, 5)
                  .map(c => (
                    <li key={c.code}>
                      <Go href={'/courses/' + c.code}>
                        <span>{clean(c.name)}</span>
                        <small>{many(c.questionCount, 'question')}</small>
                      </Go>
                    </li>
                  ))}
              </ul>
              <Go className="all" href={subjectPath(id)}>
                All {many(n, 'course')}
              </Go>
            </section>
          ))}
        </div>
        <Go soon className="btn quiet" href="/courses">
          Browse all {many(courses.length, 'course')}
        </Go>
      </Search>
    </Page>
  );
}
