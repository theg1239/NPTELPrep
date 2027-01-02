import { clean, coursePath, many, people, type Listing } from '@/lib/catalog';
import type { Semester } from '@/lib/course-data';
import { shortDay } from '@/lib/days';
import { instructors } from '@/lib/directory';
import { currentRun } from '@/lib/semester';
import { subjectOf } from '@/lib/subjects';
import { Go } from './go';
import { Tile } from './icon';

/** A line may not end between a number and its word, or within a date. */
function together(text: string) {
  return text.replace(/(\d|exam) /g, '$1\u00a0');
}

/** Such as "80 questions from 8 weeks · 45 lectures". */
function contents({ questionCount, weeks = [], videoCount, transcriptCount }: Listing) {
  return (
    [
      questionCount &&
        many(questionCount, 'question') +
          (weeks.length ? ' from ' + many(weeks.length, 'week') : ''),
      videoCount && many(videoCount, 'lecture'),
      // Nearly always as many as the lectures, and the line has to fit a phone.
      !videoCount && transcriptCount && many(transcriptCount, 'transcript'),
    ]
      .filter(Boolean)
      .join(' · ') || 'Course notes'
  );
}

/** The courses of one teacher or a small institute, with what each holds and when it runs. */
export function Taught({
  courses,
  semester,
  teacher = false,
}: {
  courses: Listing[];
  semester: Semester | null;
  /** The page is about a teacher, so only those who teach with others are named. */
  teacher?: boolean;
}) {
  const names = courses.map(c => clean(c.name).toLowerCase());
  return (
    <ul className="rows list">
      {courses.map((course, i) => {
        const { code, name, professor } = course,
          run = currentRun(semester, code),
          twice = names.indexOf(names[i] ?? '') !== names.lastIndexOf(names[i] ?? ''),
          who = [
            (!teacher || instructors(professor).length > 1) &&
              people({ professor, institute: null }),
            twice && code,
          ]
            .filter(Boolean)
            .join(' · ');
        return (
          <li key={code}>
            <Go href={coursePath(course)}>
              <Tile id={subjectOf(code)} />
              <span className="t">
                <b>{clean(name)}</b>
                {who && <small>{who}</small>}
                <small>{together(contents(course))}</small>
                {run && (
                  <small>
                    {`Runs in ${run.semester}, ` + together('exam ' + shortDay(run.exam))}
                  </small>
                )}
              </span>
            </Go>
          </li>
        );
      })}
    </ul>
  );
}
