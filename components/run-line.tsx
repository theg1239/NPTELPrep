import { getSemester } from '@/lib/course-store';
import { shortDay } from '@/lib/days';
import { currentRun } from '@/lib/semester';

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
