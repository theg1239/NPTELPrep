import { Icon } from '@/components/icon';
import { Page, github } from '@/components/site';
import { getCatalog } from '@/lib/course-store';
import { amount, draw, inOrder, layOut, type Measure } from '@/lib/dots';
import { page } from '@/lib/seo';
import { Dots } from './dots';
import './about.css';

export const metadata = page(
  '/about',
  'About NPTELPrep: free practice for NPTEL courses',
  'Free practice with past NPTEL assignment questions. How wrong answers are corrected and how to report a mistake. Open source, and not run by NPTEL.'
);

export default async function About() {
  const { courses, totals } = await getCatalog(),
    { places, columns, rows } = layOut(courses.length);
  const sum = (measure: Measure) => courses.reduce((n, course) => n + amount(course, measure), 0);
  return (
    <Page>
      <div className="made">
        <h1 className="solo">About NPTELPrep</h1>
        <Dots
          totals={[
            { measure: 'courses', total: courses.length },
            { measure: 'questions', total: totals.questions },
            { measure: 'videos', total: sum('videos') },
            { measure: 'transcripts', total: sum('transcripts') },
          ]}
          first={draw(inOrder(courses), places, 'courses')}
          columns={columns}
          rows={rows}
        />
        <div>
          <ul>
            <li>
              <Icon name="edit" color="h1" />
              When NPTEL marks the wrong answer, we give the right one and tell you.
            </li>
            <li>
              <Icon name="flag" color="h5" />
              Found a mistake? Press the flag next to the question.
            </li>
            <li>
              <Icon name="bookmark" color="h4" />
              It’s free, with no account. Your progress is saved in this browser.
            </li>
          </ul>
          <p className="made-credit">
            The code is on{' '}
            <a href={github} target="_blank" rel="noopener">
              GitHub
            </a>
            . Icons from{' '}
            <a href="https://www.streamlinehq.com" target="_blank" rel="noopener">
              Streamline
            </a>{' '}
            (
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">
              CC BY 4.0
            </a>
            ).
          </p>
        </div>
      </div>
    </Page>
  );
}
