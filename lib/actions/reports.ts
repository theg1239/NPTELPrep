'use server';

import { session } from '@/lib/auth';
import { database } from '@/lib/prisma';
import { isCourseCode } from '@/lib/course-store';

export async function reportQuestion(courseCode: string, questionText: string, reason: string) {
  if (
    !isCourseCode(courseCode) ||
    typeof questionText !== 'string' ||
    !questionText.trim() ||
    typeof reason !== 'string' ||
    !reason.trim()
  ) {
    return { success: false, message: 'Invalid course, question or reason.' };
  }

  const reporter = (await session())?.user.email;
  if (process.env['NEXT_PUBLIC_REQUIRE_AUTH_FOR_REPORTING'] === 'true' && !reporter) {
    return { success: false, message: 'Please sign in to report a question.' };
  }

  const text = questionText.trim();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const { count } = await database().questionReport.createMany({
    data: [
      {
        courseCode,
        questionText: text.slice(0, 2000),
        questionHash: Buffer.from(digest).toString('hex'),
        reason: reason.trim().slice(0, 1000),
        reportedBy: reporter ?? 'anonymous',
      },
    ],
    skipDuplicates: true,
  });
  if (!count)
    return {
      success: false,
      duplicate: true,
      message: 'You have already reported this question for this course.',
    };
  return { success: true };
}
