'use server';

import { getCourse } from '@/lib/course-store';
import { markable, questionId, weekQuestions } from '@/lib/quiz';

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
  return course.weeks.flatMap(week =>
    weekQuestions(course.assignments, week).map(({ number, text, version }) => ({
      id: week + '-' + number,
      text,
      version,
    }))
  );
}
