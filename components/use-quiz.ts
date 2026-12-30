import { useCallback, useEffect, useState } from 'react';
import type { QuestionView } from '@/lib/question-view';
import { grade, questionId, type Answer, type QuizType } from '@/lib/quiz';

export type QuizView = QuestionView & { week: number };
export interface QuizProps {
  quizType: QuizType;
  courseCode: string;
  questions: QuizView[];
  quizTime: number;
  totalWeeks: number;
}

function current<T>(items: T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error('Missing quiz item at index ' + index);
  return item;
}

function unanswered(): Answer {
  return { selectedOptions: [], text: '', correct: false, locked: false };
}

export function useQuiz({ quizType, questions, courseCode, quizTime, totalWeeks }: QuizProps) {
  const [currentQuestionIndex, setIndex] = useState(0);
  const [userAnswers, setAnswers] = useState(() => questions.map(unanswered));
  const [pendingAdvance, setPendingAdvance] = useState(false);
  const [quizEnded, end] = useState(false);
  const [timeLeft, setTime] = useState(quizTime * 60);
  const [lives, setLives] = useState(3);
  const [powerUpUsage, setUsage] = useState<string[]>([]);
  const [hiddenOptions, setHidden] = useState<number[]>([]);
  const [quizSettings, setSettings] = useState({
    showFeedback: true,
    enableLives: quizType !== 'practice',
    enablePowerUps: true,
  });
  const currentQuestion = current(questions, currentQuestionIndex);
  const answer = current(userAnswers, currentQuestionIndex);
  const score = userAnswers.filter(value => value.correct).length;
  const endQuiz = useCallback(() => end(true), []);

  useEffect(() => {
    if (!quizTime || quizEnded) return;
    if (timeLeft <= 0) {
      endQuiz();
      return;
    }
    const timer = setTimeout(() => setTime(t => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [timeLeft, quizEnded, quizTime, endQuiz]);

  useEffect(() => {
    if (!quizEnded) return;
    const progress = JSON.parse(localStorage.getItem('quizProgress') || '{}');
    progress[courseCode] = {
      missed: questions.filter((_, i) => !userAnswers[i]?.correct).map(questionId),
      score,
      total: questions.length,
    };
    localStorage.setItem('quizProgress', JSON.stringify(progress));
    const viewed = Object.keys(
      JSON.parse(localStorage.getItem('weekProgress_' + courseCode) || '{}')
    ).length;
    const courses = JSON.parse(localStorage.getItem('courseProgress') || '{}');
    courses[courseCode] = Math.round(
      (60 * score) / questions.length + 40 * Math.min(viewed / Math.max(1, totalWeeks), 1)
    );
    localStorage.setItem('courseProgress', JSON.stringify(courses));
  }, [quizEnded, courseCode, questions, score, userAnswers, totalWeeks]);

  const navigate = useCallback((index: number) => {
    setPendingAdvance(false);
    setHidden([]);
    setIndex(index);
  }, []);
  useEffect(() => {
    if (!pendingAdvance || quizEnded) return;
    const last = currentQuestionIndex === questions.length - 1;
    if (!last && !answer.correct && quizSettings.showFeedback) return;
    const timer = setTimeout(() => (last ? endQuiz() : navigate(currentQuestionIndex + 1)), 1500);
    return () => clearTimeout(timer);
  }, [
    answer,
    pendingAdvance,
    quizEnded,
    currentQuestionIndex,
    questions.length,
    quizSettings.showFeedback,
    endQuiz,
    navigate,
  ]);

  function update(patch: Partial<Answer>) {
    if (answer.locked) return;
    setAnswers(previous =>
      previous.map((item, i) => (i === currentQuestionIndex ? { ...item, ...patch } : item))
    );
  }

  function saveAnswers() {
    if (answer.locked) return;
    const correct = grade(currentQuestion, answer);
    update({ locked: true, correct });
    setPendingAdvance(true);
    if (!correct && quizType !== 'practice' && quizSettings.enableLives) {
      setLives(lives - 1);
      if (lives === 1) endQuiz();
    }
  }

  function activatePowerUp(type: string) {
    if (answer.locked || !quizSettings.enablePowerUps || powerUpUsage.includes(type)) return;
    if (type === 'fiftyFifty' && currentQuestion.kind === 'choice') {
      const hidden = currentQuestion.options
        .flatMap((o, i) => (currentQuestion.answers.includes(o.label) ? [] : [i]))
        .slice(0, 2);
      setHidden(hidden);
      update({ selectedOptions: answer.selectedOptions.filter(i => !hidden.includes(i)) });
    }
    if (type === 'shield') setLives(lives + 1);
    if (type === 'extraTime') setTime(timeLeft + 30);
    setUsage([...powerUpUsage, type]);
  }

  function restartQuiz() {
    if (quizType === 'quick' || quizType === 'timed') {
      window.location.reload();
      return;
    }
    navigate(0);
    setLives(3);
    setTime(quizTime * 60);
    setUsage([]);
    setAnswers(questions.map(unanswered));
    end(false);
  }

  return {
    quizEnded,
    userAnswers,
    currentQuestionIndex,
    currentQuestion,
    score,
    lives,
    timeLeft,
    quizSettings,
    answer,
    hiddenOptions,
    powerUpUsage,
    saveAnswers,
    activatePowerUp,
    restartQuiz,
    update,
    endQuiz,
    handleSettingsChange: (setting: keyof typeof quizSettings) =>
      setSettings(prev => ({ ...prev, [setting]: !prev[setting] })),
    goToPreviousQuestion: () => navigate(currentQuestionIndex - 1),
    goToNextQuestion: () => navigate(currentQuestionIndex + 1),
  };
}
