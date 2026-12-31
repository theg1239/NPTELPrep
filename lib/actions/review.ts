'use server';

import { getCourse } from '@/lib/course-store';
import { gradable, markable, questionId, weekQuestions } from '@/lib/quiz';

export async function weekIndex(code: string) {
  const course = await getCourse(code);
  return course.weeks
    .map(week => {
      const questions = weekQuestions(course.assignments, week).map(q => markable(q, week));
      return { week, ids: questions.map(questionId), questions };
    })
    .filter(w => w.ids.length);
}

export async function reviewIndex(code: string) {
  const course = await getCourse(code);
  return course.assignments.flatMap(({ week, questions }) =>
    questions.filter(gradable).map(q => ({ id: questionId({ ...q, week }), text: q.text }))
  );
}
