import { getSemester } from '@/lib/course-store';
import { shortDay } from '@/lib/days';
import { currentRun } from '@/lib/semester';

/** Says when NPTEL runs the course this semester. */
export async function RunLine({ code }: { code: string }) {
  const run = currentRun(await getSemester(), code);
  if (!run) return null;
  return (
    <p>
      Runs in {run.semester} as {run.id}, exam {shortDay(run.exam)}.
      {run.enrolling && (
        <>
          {' '}
          <a href={run.url}>Enrol on NPTEL</a> by {shortDay(run.enrolBy)}.
        </>
      )}
    </p>
  );
}
