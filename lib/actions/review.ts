'use server';

import { getCourse } from '@/lib/course-store';
import { gradable, questionId } from '@/lib/quiz';

export async function reviewIndex(code: string) {
  const course = await getCourse(code);
  return course.assignments.flatMap(({ week, questions }) =>
    questions.filter(gradable).map(q => ({ id: questionId({ ...q, week }), text: q.text }))
  );
}
