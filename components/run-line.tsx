import { getSemester } from '@/lib/course-store';
import { shortDay } from '@/lib/days';
import { currentRun, examDatesPath } from '@/lib/semester';
import { Go } from './go';

/** Says when NPTEL runs the course this semester. */
export async function RunLine({ code }: { code: string }) {
  const run = currentRun(await getSemester(), code);
  if (!run) return null;
  return (
    <p className="run">
      <span>
        Runs in {run.semester}, exam {shortDay(run.exam)}.
      </span>{' '}
      <span>
        {run.enrolling ? (
          <>
            <a href={run.url}>Enrol in {run.id}</a> by {shortDay(run.enrolBy)}.
          </>
        ) : (
          <>SWAYAM code {run.id}.</>
        )}
      </span>
    </p>
  );
}

/** What a student of this semester's run needs for its exam. */
export async function ExamLinks({ code }: { code: string }) {
  const run = currentRun(await getSemester(), code);
  if (!run) return null;
  return (
    <section>
      <h2>{run.semester + ' exam'}</h2>
      <p className="byweek">
        <Go href={examDatesPath}>Exam dates</Go>
        <Go href="/score-calculator">Score calculator</Go>
        <Go href="/guides/hall-ticket">Hall ticket</Go>
        <Go href="/guides/previous-year-question-papers">About past papers</Go>
      </p>
    </section>
  );
}
