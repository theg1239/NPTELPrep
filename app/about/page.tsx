import { Icon } from '@/components/icon';
import { Page, github } from '@/components/site';
import { getCatalog } from '@/lib/course-store';
import { inOrder, layOut } from '@/lib/dots';
import { page } from '@/lib/seo';
import { subjectOf, subjects } from '@/lib/subjects';
import { Dots } from './dots';
import './about.css';

export const metadata = page(
  '/about',
  'About NPTELPrep: free practice for NPTEL courses',
  'Free practice with past NPTEL assignment questions. How wrong answers are corrected and how to report a mistake. Open source, and not run by NPTEL.'
);

export default async function About() {
  const { courses, totals } = await getCatalog(),
    { places, columns, rows } = layOut(courses.length),
    lines = new Map<string, { d: string; column: number; row: number }>();
  inOrder(courses).forEach((course, i) => {
    const place = places[i],
      id = subjectOf(course.code);
    if (!place) return;
    const look = (id ? subjects[id].color : 'h0') + (course.questionCount ? '' : ' pale'),
      last = lines.get(look) ?? { d: '', column: 0, row: 0 },
      // Steps from the last dot repeat, so they compress far better than positions.
      step = `m${place.column - last.column} ${place.row - last.row}h0`;
    lines.set(look, { ...place, d: last.d + step });
  });
  return (
    <Page>
      <div className="about">
        <div>
          <h1 className="solo">About NPTELPrep</h1>
          <p>
            Every dot is an NPTEL course. The bright ones have past assignments to practise,{' '}
            {totals.questions.toLocaleString('en-IN')} questions in all.
          </p>
        </div>
        <Dots count={courses.length} columns={columns} rows={rows}>
          <g transform="translate(.5 .5)">
            {[...lines].map(([look, { d }]) => (
              <path key={look} className={look} d={d} />
            ))}
          </g>
        </Dots>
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
          <p className="credit">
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
