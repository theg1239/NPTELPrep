import type { Assignment, Question } from './course-data';

export const quizTypes = ['practice', 'timed', 'quick', 'progress', 'weekly'] as const;
export type QuizType = (typeof quizTypes)[number];
export type QuizQuestion = Question & { week: number };
export type Answer = { selectedOptions: number[]; text: string; correct: boolean; locked: boolean };

export function grade(question: Question, answer: Pick<Answer, 'selectedOptions' | 'text'>) {
  if (question.kind === 'text')
    return (
      !!answer.text.trim() &&
      question.answers.some(
        value => value.trim().toLowerCase() === answer.text.trim().toLowerCase()
      )
    );
  const selected = new Set(answer.selectedOptions.map(i => question.options[i]?.label));
  return (
    selected.size === question.answers.length &&
    question.answers.every(label => selected.has(label))
  );
}

export function answerText(question: Question) {
  if (question.kind === 'text') return question.answers.join(' / ') || 'No answer supplied';
  return question.options
    .filter(option => question.answers.includes(option.label))
    .map(option => option.text || option.label)
    .join(', ');
}

export function gradable(question: Question) {
  return question.text.trim().length > 0 && question.answers.some(value => value.trim());
}

export function toggleOption(question: Question, selected: number[], index: number) {
  if (question.answers.length === 1) return [index];
  return selected.includes(index) ? selected.filter(i => i !== index) : [...selected, index];
}

export function questionId(question: QuizQuestion) {
  return question.week + '-' + question.number;
}

export function selectQuiz(
  assignments: Assignment[],
  type: QuizType,
  params: Record<string, string | string[] | undefined>
) {
  const weeks = typeof params.weeks === 'string' ? params.weeks.split(',').map(Number) : null;
  const questions = assignments
    .filter(a => type !== 'weekly' || !weeks || weeks.includes(a.week))
    .flatMap(a => a.questions.filter(gradable).map(q => ({ ...q, week: a.week })));
  if (type === 'progress') {
    const ids = new Set(typeof params.review === 'string' ? params.review.split(',') : []);
    const missed = questions.filter(q => ids.has(questionId(q)));
    return { questions: (missed.length ? missed : questions).slice(0, 20), minutes: 0 };
  }
  if (type === 'quick' || type === 'timed') {
    for (let i = questions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [questions[i], questions[j]] = [questions[j], questions[i]];
    }
    const count = type === 'quick' ? 10 : Math.max(1, Math.floor(Number(params.count) || 50));
    return {
      questions: questions.slice(0, count),
      minutes:
        type === 'quick' ? 5 : Math.min(180, Math.max(1, Math.floor(Number(params.minutes) || 30))),
    };
  }
  return { questions, minutes: type === 'weekly' ? questions.length : 0 };
}
