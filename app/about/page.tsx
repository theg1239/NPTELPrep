import { Go } from '@/components/go';
import { Page, github } from '@/components/site';
import { getSemester } from '@/lib/course-store';
import { page, semesterPath } from '@/lib/seo';
export const metadata = page(
  '/about',
  'About NPTELPrep: free practice for NPTEL courses',
  'NPTELPrep is a free, open source site with past NPTEL assignment questions and answers, quizzes, lecture videos and transcripts. It is not run by NPTEL.'
);
export default async function About() {
  const semester = await getSemester();
  return (
    <Page>
      <h1 className="solo">About NPTELPrep</h1>
      <div className="prose">
        <p>
          NPTELPrep helps students practise for NPTEL courses with past assignment questions,
          lecture videos, transcripts and discussions. It is free, for non-commercial use.
        </p>
        <p>
          It is open source. You can report a problem, suggest a feature or send code on{' '}
          <a href={github} target="_blank" rel="noopener">
            GitHub
          </a>
          .
        </p>
        <p>It is not run by NPTEL.</p>
        {semester && (
          <p>
            NPTEL’s <Go href={semesterPath}>{semester.name} courses</Go> are listed here with their
            exam dates.
          </p>
        )}
        <p>
          Icons are from{' '}
          <a href="https://www.streamlinehq.com" target="_blank" rel="noopener">
            Streamline
          </a>
          , under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
        </p>
      </div>
    </Page>
  );
}
