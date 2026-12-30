'use client';

import { reviewIndex } from '@/lib/actions/review';
import { reviewIds } from '@/lib/storage';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Heart,
  Zap,
  Clock,
  Shield,
  Award,
  ArrowLeft,
  CheckCircle,
  XCircle,
  ChevronLeft,
  Settings,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { questionId, toggleOption, type Answer } from '@/lib/quiz';
import { useQuiz, type QuizProps, type QuizView } from './use-quiz';
import ReportQuestion from '@/components/report-question';
const PowerUp = ({
  icon: Icon,
  name,
  active,
  onClick,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  name: string;
  active: boolean;
  onClick: () => void;
}) => (
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={onClick}
          className={`rounded-full p-2 transition-all duration-300 ${
            active
              ? 'bg-blue-600 shadow-lg shadow-blue-500/50 hover:bg-blue-700'
              : 'cursor-not-allowed bg-gray-700 opacity-50'
          }`}
          disabled={!active}
          aria-label={`Use ${name} power-up`}
          type="button"
        >
          <Icon className={`h-6 w-6 ${active ? 'text-white' : 'text-gray-400'}`} />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">
        <p>
          {name} {!active && '(Used)'}
        </p>
      </TooltipContent>
    </Tooltip>
  </TooltipProvider>
);

const QuizTimer = ({ time, maxTime }: { time: number; maxTime: number }) => {
  const minutes = Math.floor(time / 60);
  const seconds = time % 60;
  const percentage = (time / maxTime) * 100;

  return (
    <div className="w-full space-y-1">
      <div className="flex items-center justify-between text-xs sm:text-sm">
        <span className="text-gray-300">Time Left:</span>
        <span className="font-medium text-blue-300">
          {minutes}m{seconds.toString().padStart(2, '0')}s
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-gray-700">
        <div
          className="h-2 rounded-full bg-blue-600 transition-all duration-1000 ease-linear"
          style={{ width: `${Math.max(0, percentage)}%` }}
          role="progressbar"
          aria-valuenow={time}
          aria-valuemin={0}
          aria-valuemax={maxTime}
        />
      </div>
    </div>
  );
};

const QuizSettings = ({
  allowLives,
  quizSettings,
  onSettingChange,
}: {
  allowLives: boolean;
  quizSettings: {
    showFeedback: boolean;
    enablePowerUps: boolean;
    enableLives: boolean;
  };
  onSettingChange: (setting: 'showFeedback' | 'enablePowerUps' | 'enableLives') => void;
}) => (
  <Popover>
    <PopoverTrigger asChild>
      <Button
        variant="outline"
        size="icon"
        className="h-9 w-9 shrink-0 border-gray-700 hover:border-gray-600 hover:bg-gray-700"
        aria-label="Quiz Settings"
      >
        <Settings className="h-5 w-5" />
      </Button>
    </PopoverTrigger>

    <PopoverContent
      className="animate-in fade-in-0 zoom-in-95 w-64 space-y-2 rounded-lg border border-blue-500 p-2 shadow-lg"
      style={{
        backgroundColor: 'rgba(17, 24, 39, 0.95)',
        backdropFilter: 'blur(8px)',
        zIndex: 50,
      }}
      sideOffset={5}
    >
      <div className="space-y-2">
        <Button
          onClick={() => onSettingChange('showFeedback')}
          variant={quizSettings.showFeedback ? 'default' : 'secondary'}
          size="sm"
          className={`w-full justify-start ${
            quizSettings.showFeedback
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-gray-700 text-gray-200 hover:bg-gray-600'
          }`}
        >
          {quizSettings.showFeedback ? 'Hide' : 'Show'} Feedback
        </Button>

        <Button
          onClick={() => onSettingChange('enablePowerUps')}
          variant={quizSettings.enablePowerUps ? 'default' : 'secondary'}
          size="sm"
          className={`w-full justify-start ${
            quizSettings.enablePowerUps
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-gray-700 text-gray-200 hover:bg-gray-600'
          }`}
        >
          {quizSettings.enablePowerUps ? 'Disable' : 'Enable'} Power‑ups
        </Button>

        {allowLives && (
          <Button
            onClick={() => onSettingChange('enableLives')}
            variant={quizSettings.enableLives ? 'default' : 'secondary'}
            size="sm"
            className={`w-full justify-start ${
              quizSettings.enableLives
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-gray-700 text-gray-200 hover:bg-gray-600'
            }`}
          >
            {quizSettings.enableLives ? 'Disable' : 'Enable'} Lives
          </Button>
        )}
      </div>
    </PopoverContent>
  </Popover>
);

const QuizContent = ({
  state,
  courseCode,
  quizType,
  quizTime,
  questions,
}: { state: ReturnType<typeof useQuiz> } & QuizProps) => {
  const {
    currentQuestionIndex,
    currentQuestion,
    answer,
    update,
    hiddenOptions,
    lives,
    quizSettings,
    powerUpUsage,
    activatePowerUp: onUsePowerUp,
    timeLeft,
    score: currentScore,
  } = state;
  const totalQuestions = questions.length;
  const maxTime = quizTime * 60;
  const { selectedOptions, locked: isAnswerLocked } = answer;
  const feedback = quizSettings.showFeedback && answer.locked ? answer : null;
  const cleanedQuestion = currentQuestion.text;
  const weekName = quizType === 'weekly' ? 'Week ' + currentQuestion.week : null;
  const multiple = currentQuestion.kind === 'choice' && currentQuestion.multiple;
  const powerUps = [
    { type: 'fiftyFifty', icon: Zap, name: '50/50' },
    { type: 'extraTime', icon: Clock, name: 'Extra Time' },
    { type: 'shield', icon: Shield, name: 'Shield' },
  ]
    .filter(item => quizType !== 'practice' || item.type === 'fiftyFifty')
    .map(item => ({ ...item, active: !powerUpUsage.includes(item.type) }));
  const questionTextClass =
    cleanedQuestion.length > 100
      ? 'text-lg sm:text-xl'
      : cleanedQuestion.length > 50
        ? 'text-xl sm:text-2xl'
        : 'text-2xl sm:text-3xl';

  return (
    <ScrollArea className="custom-scrollbar mb-4 w-full flex-1 overflow-y-auto">
      <div className="p-1 md:p-2">
        <Card className="bg-opacity-50 flex h-full flex-col border-2 border-blue-500 bg-gray-800 shadow-lg backdrop-blur-sm">
          <CardHeader className="flex-shrink-0 px-4 py-3">
            {weekName && (
              <div className="mb-2">
                <span className="text-sm font-medium text-blue-400">{weekName}</span>
              </div>
            )}

            <div className="mb-2 flex items-center justify-between gap-2">
              <CardTitle
                className={`${questionTextClass} relative flex-1 font-bold break-words text-blue-300`}
              >
                {currentQuestionIndex + 1}. {currentQuestion.content}
                <ReportQuestion
                  courseCode={courseCode}
                  week={currentQuestion.week}
                  questionNumber={currentQuestion.number}
                  questionText={currentQuestion.content}
                  variant="quiz"
                />
              </CardTitle>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="text-sm font-semibold text-blue-300 sm:text-base">
                  Score: {currentScore} / {totalQuestions}
                </div>
              </div>

              {(quizType === 'timed' || quizType === 'quick' || quizType === 'weekly') && (
                <div className="w-32 sm:w-40">
                  <QuizTimer time={timeLeft} maxTime={maxTime} />
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="no-scrollbar flex-1 overflow-y-auto px-4 py-2">
            {currentQuestion.kind === 'text' ? (
              <input
                aria-label="Your answer"
                placeholder="Your answer"
                className="w-full rounded-lg border border-gray-600 bg-gray-700 p-4"
                disabled={isAnswerLocked}
                value={answer.text}
                onChange={event => update({ text: event.target.value })}
              />
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  {quizSettings?.enablePowerUps && (
                    <div className="flex flex-wrap gap-2">
                      {powerUps.map((powerUp, index) => (
                        <PowerUp
                          key={index}
                          icon={powerUp.icon}
                          name={powerUp.name}
                          active={powerUp.active}
                          onClick={() => onUsePowerUp(powerUp.type)}
                        />
                      ))}
                    </div>
                  )}

                  {quizSettings.enableLives &&
                    (quizType === 'timed' || quizType === 'quick' || quizType === 'progress') && (
                      <div className="flex gap-1">
                        {[...Array(3)].map((_, i) => (
                          <Heart
                            key={i}
                            className={`h-4 w-4 sm:h-6 sm:w-6 ${
                              i < lives ? 'fill-red-500 text-red-500' : 'text-red-500/50'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                </div>

                <div
                  className="grid min-h-[50vh] gap-2 sm:min-h-[40vh] sm:gap-3"
                  role={multiple ? 'group' : 'radiogroup'}
                  aria-label="Quiz options"
                >
                  {currentQuestion.options.map((option, index) => {
                    if (hiddenOptions.includes(index)) return null;
                    const isSelected = selectedOptions.includes(index);
                    const isCorrect = currentQuestion.answers.includes(option.label);
                    const showCorrect =
                      (feedback && quizType === 'practice' && isCorrect) ||
                      (feedback && !feedback.correct && isCorrect);
                    const cleanedOptionText = option.text || option.figure?.alt || '';
                    const optionTextClass =
                      cleanedOptionText.length > 80 ? 'text-xs sm:text-sm' : 'text-sm sm:text-base';
                    const optionId = `option-${currentQuestionIndex}-${index}`;

                    return (
                      <div key={index} className="relative">
                        <input
                          type={multiple ? 'checkbox' : 'radio'}
                          id={optionId}
                          name={`question-${currentQuestionIndex}`}
                          checked={isSelected}
                          onChange={() =>
                            update({
                              selectedOptions: toggleOption(
                                currentQuestion,
                                selectedOptions,
                                index
                              ),
                            })
                          }
                          disabled={isAnswerLocked}
                          className="peer sr-only"
                          aria-label={`Option ${option.label}: ${cleanedOptionText}`}
                        />

                        <label
                          htmlFor={optionId}
                          className={`block w-full cursor-pointer rounded-lg p-2.5 text-left transition-all duration-200 select-none sm:p-4 ${
                            isAnswerLocked
                              ? isSelected
                                ? isCorrect
                                  ? 'bg-opacity-20 border-2 border-green-500 bg-green-600 text-green-300'
                                  : 'bg-opacity-20 border-2 border-red-500 bg-red-600 text-red-300'
                                : showCorrect
                                  ? 'bg-opacity-20 border-2 border-green-500 bg-green-600 text-green-300'
                                  : 'bg-opacity-50 border-2 border-gray-600 bg-gray-700 text-gray-400'
                              : 'bg-opacity-50 peer-checked:bg-opacity-20 border-2 border-gray-600 bg-gray-700 text-gray-300 peer-checked:border-blue-500 peer-checked:bg-blue-600 peer-checked:text-blue-300 hover:border-gray-500 hover:bg-gray-600'
                          }`}
                        >
                          <div className="flex items-start sm:items-center">
                            <span className="mr-2 min-w-[1.5rem] flex-shrink-0 text-base font-semibold sm:text-lg">
                              {option.label}.
                            </span>
                            <span className={`${optionTextClass} flex-grow break-words`}>
                              {currentQuestion.choices[index]}
                            </span>
                            {isAnswerLocked && (
                              <span className="ml-2 flex-shrink-0">
                                {isSelected && isCorrect && (
                                  <CheckCircle className="h-5 w-5 text-green-500" />
                                )}
                                {isSelected && !isCorrect && (
                                  <XCircle className="h-5 w-5 text-red-500" />
                                )}
                                {!isSelected && showCorrect && (
                                  <CheckCircle className="h-5 w-5 text-green-500" />
                                )}
                              </span>
                            )}
                          </div>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ScrollArea>
  );
};

function Quiz(props: QuizProps) {
  const router = useRouter();
  const { courseCode, questions } = props;
  const state = useQuiz(props);
  const {
    quizEnded,
    userAnswers,
    currentQuestionIndex,
    currentQuestion,
    score,
    lives,
    quizSettings,
    answer,
    saveAnswers,
    restartQuiz,
    endQuiz,
    handleSettingsChange,
    goToPreviousQuestion,
    goToNextQuestion,
  } = state;
  const feedback = quizSettings.showFeedback && answer.locked ? answer : null;
  const handleExit = () => router.push('/courses/' + courseCode);
  if (quizEnded) {
    return (
      <ResultScreen
        score={score}
        totalQuestions={questions.length}
        onRestart={restartQuiz}
        courseCode={courseCode}
        questions={questions}
        userAnswers={userAnswers}
      />
    );
  }
  const confirmQuitQuiz = () => {
    if (
      window.confirm(
        'Are you sure you want to end the quiz? Your progress will be saved in the results.'
      )
    ) {
      endQuiz();
    }
  };

  return (
    <div className="relative flex h-[calc(100vh-5rem)] w-full max-w-4xl flex-col overflow-hidden">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            onClick={handleExit}
            variant="ghost"
            className="flex items-center text-blue-300 transition-colors duration-300 hover:bg-blue-900"
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> Exit
          </Button>

          <QuizSettings
            allowLives={props.quizType !== 'practice'}
            quizSettings={quizSettings}
            onSettingChange={handleSettingsChange}
          />
        </div>

        <div className="flex items-center gap-4">
          {quizSettings.enableLives && (
            <div className="mr-4 flex gap-1">
              {[...Array(3)].map((_, i) => (
                <Heart
                  key={i}
                  className={`h-5 w-5 ${i < lives ? 'fill-red-500 text-red-500' : 'text-gray-600'}`}
                />
              ))}
            </div>
          )}

          <Button
            onClick={confirmQuitQuiz}
            variant="destructive"
            size="sm"
            className="whitespace-nowrap"
          >
            End Quiz
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        {currentQuestion && (
          <motion.div
            key={currentQuestionIndex}
            initial={{ opacity: 0, x: 100 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -100 }}
            transition={{ duration: 0.3, ease: [0.42, 0, 0.58, 1] }}
            className="flex h-full flex-col"
          >
            <QuizContent state={state} {...props} />
          </motion.div>
        )}
      </div>

      <div className="bg-opacity-90 sticky right-0 bottom-0 left-0 mt-4 border-t border-gray-800 p-4 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl justify-between gap-2">
          <Button
            onClick={goToPreviousQuestion}
            disabled={currentQuestionIndex === 0}
            className="bg-gray-600 transition-colors duration-300 hover:bg-gray-700"
          >
            Previous
          </Button>

          <Button
            onClick={saveAnswers}
            disabled={
              answer.locked ||
              (currentQuestion.kind === 'choice'
                ? !answer.selectedOptions.length
                : !answer.text.trim())
            }
            className="flex-1 bg-blue-600 transition-colors duration-300 hover:bg-blue-700"
          >
            Save Answers
          </Button>

          <Button
            onClick={goToNextQuestion}
            disabled={currentQuestionIndex === questions.length - 1}
            className="bg-gray-600 transition-colors duration-300 hover:bg-gray-700"
          >
            Next
          </Button>
        </div>

        <AnimatePresence>
          {feedback && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className={`mt-2 text-center text-lg font-semibold ${
                feedback.correct ? 'text-green-500' : 'text-red-500'
              }`}
            >
              {feedback.correct ? (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  className="flex items-center justify-center space-x-2"
                >
                  <CheckCircle className="h-5 w-5" />
                  <span>Correct!</span>
                </motion.div>
              ) : (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  className="flex items-center justify-center space-x-2"
                >
                  <XCircle className="h-5 w-5" />
                  <span>
                    Incorrect!{' '}
                    {currentQuestion.kind === 'text' && (
                      <>Accepted answer: {currentQuestion.solution}</>
                    )}
                  </span>
                </motion.div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const ResultScreen = ({
  score,
  totalQuestions,
  onRestart,
  courseCode,
  questions,
  userAnswers,
}: {
  score: number;
  totalQuestions: number;
  onRestart: () => void;
  courseCode: string;
  questions: QuizView[];
  userAnswers: Answer[];
}) => {
  const router = useRouter();
  const [showDetails, setShowDetails] = useState(false);
  const progressValue = Math.round((score / totalQuestions) * 100);

  const handleBackToPortal = () => {
    router.push(`/courses/${courseCode}`);
  };

  return (
    <Card className="bg-opacity-50 relative mx-auto w-full max-w-4xl overflow-hidden border-2 border-blue-500 bg-gray-800 text-center shadow-lg backdrop-blur-sm">
      <button
        onClick={handleBackToPortal}
        className="absolute top-4 left-4 rounded-full p-2 text-blue-300 transition-colors duration-300 hover:bg-blue-900"
        aria-label="Back to Course Portal"
        type="button"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>

      <CardHeader>
        <CardTitle className="mb-2 text-3xl font-bold text-blue-300">Quiz Results</CardTitle>
        <CardDescription className="text-gray-300">
          You&apos;ve completed the quiz! Here&apos;s how you did:
        </CardDescription>
      </CardHeader>

      <CardContent>
        <div className="space-y-6">
          <div className="flex flex-col items-center space-y-4">
            <Award className="h-16 w-16 text-yellow-400" />

            <div>
              <p className="text-3xl font-bold text-gray-200">
                {score}/{totalQuestions}
              </p>
              <p className="text-sm text-gray-400">Questions Correct</p>
            </div>

            <Progress value={progressValue} className="w-full max-w-md" />

            <p className="text-sm text-gray-300">{progressValue}% Accuracy</p>
          </div>

          <div className="mx-auto grid max-w-md grid-cols-2 gap-4">
            <div className="bg-opacity-50 rounded-lg p-4">
              <p className="text-2xl font-bold text-green-400">{score}</p>
              <p className="text-sm text-gray-300">Correct</p>
            </div>

            <div className="bg-opacity-50 rounded-lg p-4">
              <p className="text-2xl font-bold text-red-400">{totalQuestions - score}</p>
              <p className="text-sm text-gray-300">Incorrect</p>
            </div>
          </div>

          <Button
            onClick={() => setShowDetails(!showDetails)}
            className="mx-auto w-full max-w-md bg-blue-600 hover:bg-blue-700"
          >
            {showDetails ? 'Hide Details' : 'Show Question Details'}
          </Button>

          <AnimatePresence>
            {showDetails && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="w-full"
              >
                <div className="border-b border-gray-700 pb-2">
                  <h3 className="text-lg font-medium text-blue-300">Question Analysis</h3>
                </div>

                <ScrollArea className="custom-scrollbar mt-4 h-[40vh] w-full rounded-lg border border-gray-700">
                  <div className="space-y-4 p-4">
                    {questions.map((question, idx) => (
                      <div
                        key={idx}
                        className={`rounded-lg p-4 ${
                          userAnswers[idx]?.correct
                            ? 'bg-opacity-20 border border-green-700 bg-green-900'
                            : 'bg-opacity-20 border border-red-700 bg-red-900'
                        }`}
                      >
                        <div className="flex flex-col space-y-2">
                          <div className="flex items-start justify-between">
                            <div className="text-left text-sm font-medium text-gray-200">
                              {idx + 1}. {question.content}
                            </div>

                            {userAnswers[idx]?.correct ? (
                              <CheckCircle className="ml-2 h-5 w-5 flex-shrink-0 text-green-500" />
                            ) : (
                              <XCircle className="ml-2 h-5 w-5 flex-shrink-0 text-red-500" />
                            )}
                          </div>

                          {!userAnswers[idx]?.correct && (
                            <div className="text-sm">
                              <div className="text-red-400">
                                Your answer:{' '}
                                {question.kind === 'text'
                                  ? userAnswers[idx]?.text
                                  : userAnswers[idx]?.selectedOptions.map(i => (
                                      <div key={i}>{question.choices[i]}</div>
                                    ))}
                              </div>
                              <div className="text-green-400">
                                Correct answer: {question.solution}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </CardContent>

      <CardFooter className="flex flex-col gap-4 sm:flex-row">
        <Button onClick={onRestart} className="w-full bg-blue-600 hover:bg-blue-700 sm:w-1/2">
          Try Again
        </Button>

        <Button
          onClick={handleBackToPortal}
          className="w-full bg-gray-600 hover:bg-gray-700 sm:w-1/2"
        >
          Back to Course
        </Button>
      </CardFooter>
    </Card>
  );
};

export default function InteractiveQuiz(props: QuizProps) {
  const { courseCode, quizType } = props;
  const router = useRouter();
  useEffect(() => {
    if (quizType !== 'progress' || new URLSearchParams(window.location.search).has('review'))
      return;
    let active = true;
    reviewIds(courseCode, reviewIndex)
      .then(ids => {
        if (active && ids.length)
          router.replace('?review=' + encodeURIComponent(ids.slice(0, 20).join(',')));
      })
      .catch(() => console.warn('Could not load previous questions'));
    return () => {
      active = false;
    };
  }, [courseCode, quizType, router]);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-gray-900 via-blue-900 to-purple-900 p-4 text-gray-100">
      <div className="z-10 w-full max-w-4xl">
        <Quiz key={props.questions.map(questionId).join(',')} {...props} />
      </div>
    </div>
  );
}
