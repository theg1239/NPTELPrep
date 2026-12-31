import { env } from 'cloudflare:workers';
import { session } from '@/lib/auth';
import { database } from '@/lib/prisma';
import { readCourse } from '@/lib/course-store';
import { sameVersion } from '@/lib/question-version';
import { weekQuestions } from '@/lib/quiz';
import { count, isCourseCode } from '@/lib/validate';
import { lifetime } from '@/worker/lifetime';

export async function reportQuestion(
  courseCode: unknown,
  week: unknown,
  number: unknown,
  reason: unknown,
  version?: unknown
) {
  const invalid = { success: false, message: 'Invalid course, question or reason.' };
  if (
    !isCourseCode(courseCode) ||
    !count(week) ||
    !count(number) ||
    typeof reason !== 'string' ||
    reason.length > 1000 ||
    !reason.trim()
  )
    return invalid;

  const key = lifetime.getStore()?.clientIp ?? 'unknown';
  if (!(await env.REPORT_LIMIT.limit({ key })).success)
    return {
      success: false,
      message: 'Too many reports from this network. Try again in a minute.',
    };

  const reporter = (await session())?.user.email;
  if (process.env['NEXT_PUBLIC_REQUIRE_AUTH_FOR_REPORTING'] === 'true' && !reporter)
    return { success: false, message: 'Sign in to report a question.' };

  const course = await readCourse(courseCode);
  if (!course) return invalid;
  const questions = weekQuestions(course.assignments, week);
  const own = questions.find(q => q.number === number);
  // The page can be older than the course, and its question can have another number by now.
  const question =
    typeof version !== 'string' || sameVersion(version, own?.version)
      ? own
      : questions.find(q => sameVersion(version, q.version));
  if (!question)
    return typeof version === 'string'
      ? {
          success: false,
          message: 'This question has changed since you opened it. Reload the page.',
        }
      : invalid;

  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(week + '-' + question.number)
  );
  const result = await database().questionReport.createMany({
    data: [
      {
        courseCode,
        questionText: question.text,
        questionHash: Buffer.from(digest).toString('hex'),
        reason: reason.trim(),
        reportedBy: reporter ?? null,
      },
    ],
    skipDuplicates: true,
  });
  if (!result.count)
    return { success: false, duplicate: true, message: 'This question has already been reported.' };
  return { success: true };
}
