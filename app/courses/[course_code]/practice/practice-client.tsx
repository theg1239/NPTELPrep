'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Menu,
  CheckCircle2,
  Volume2,
  BookOpen,
  ArrowLeft as ArrowLeftIcon,
  ArrowRight as ArrowRightIcon,
  RotateCcw,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import ReportQuestion from '@/components/report-question';

import type { QuestionView } from '@/lib/question-view';
import { answerText } from '@/lib/quiz';

interface Props {
  courseCode: string;
  weeks: number[];
  selectedWeek: number;
  questions: QuestionView[];
}

export default function PracticeClient({ courseCode, weeks, selectedWeek, questions }: Props) {
  const {
    router,
    totalWeeks,
    currentWeekIndex,
    flashcard,
    handleWeekSelect,
    navigateWeek,
    toggleReadAloudMode,
    toggleFlashcardMode,
    handleFlashcardFlip,
    navigateFlashcard,
    isNavOpen,
    setIsNavOpen,
    isReadAloudMode,
    isFlashcardMode,
    currentFlashcardIndex,
    isFlipped,
  } = usePractice({ courseCode, weeks, selectedWeek, questions });
  if (!flashcard) return null;
  return (
    <div className="flex min-h-screen flex-col items-center bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-800 text-gray-100">
      <header className="flex w-full max-w-5xl flex-col items-center space-y-4 p-4 md:p-6">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            className="flex items-center text-indigo-300 transition-colors hover:bg-indigo-900 hover:text-indigo-100"
            onClick={() => router.push(`/courses/${courseCode}`)}
          >
            <ChevronLeft className="mr-2 h-4 w-4" />
            Back to Course
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              className={`flex items-center text-indigo-300 transition-colors hover:bg-indigo-900 hover:text-indigo-100 ${isReadAloudMode ? 'bg-indigo-800/50' : ''}`}
              onClick={toggleReadAloudMode}
              disabled={isFlashcardMode}
            >
              <Volume2 className="mr-2 h-5 w-5" />
              <span className="hidden sm:inline">
                {isReadAloudMode ? 'Disable Read' : 'Read Aloud'}
              </span>
              <span className="sm:hidden">Read</span>
            </Button>
            <Button
              variant="ghost"
              className={`flex items-center text-indigo-300 transition-colors hover:bg-indigo-900 hover:text-indigo-100 ${isFlashcardMode ? 'bg-indigo-800/50' : ''}`}
              onClick={toggleFlashcardMode}
              disabled={isReadAloudMode}
            >
              <BookOpen className="mr-2 h-5 w-5" />
              <span className="hidden sm:inline">
                {isFlashcardMode ? 'Exit Flashcards' : 'Flashcards'}
              </span>
              <span className="sm:hidden">Cards</span>
            </Button>
          </div>
          <Sheet open={isNavOpen} onOpenChange={setIsNavOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden">
                <Menu className="h-6 w-6" />
                <span className="sr-only">Open menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="md:hidden">
              <SheetHeader>
                <SheetTitle>Weeks</SheetTitle>
              </SheetHeader>
              <div className="py-4">
                {weeks.map(week => (
                  <Button
                    key={week}
                    variant="ghost"
                    className="w-full justify-start truncate text-left"
                    onClick={() => handleWeekSelect(week)}
                  >
                    Week {week}
                  </Button>
                ))}
              </div>
            </SheetContent>
          </Sheet>
        </div>
        <h1 className="bg-gradient-to-r from-indigo-400 to-pink-400 bg-clip-text text-center text-2xl font-bold text-transparent md:text-3xl">
          {isFlashcardMode ? 'Flashcard' : 'Practice'}
        </h1>
      </header>

      <main className="flex w-full max-w-5xl flex-1 flex-col items-start gap-6 px-4 pt-2 md:flex-row md:px-6">
        {/* Sidebar for larger screens */}
        {!isFlashcardMode && (
          <div className="sticky top-6 hidden w-56 shrink-0 overflow-hidden rounded-lg border border-gray-800 bg-gray-900/50 backdrop-blur-md md:block">
            <div className="border-b border-gray-800 p-3">
              <h2 className="font-semibold text-indigo-300">Weeks</h2>
            </div>
            <ScrollArea className="h-[calc(100vh-14rem)]">
              <div className="p-2">
                {weeks.map(week => (
                  <Button
                    key={week}
                    variant={selectedWeek === week ? 'default' : 'ghost'}
                    className={`mb-1 w-full justify-start text-left text-sm ${
                      selectedWeek === week
                        ? 'bg-indigo-800/70 text-indigo-100'
                        : 'text-gray-300 hover:text-gray-100'
                    }`}
                    onClick={() => handleWeekSelect(week)}
                  >
                    <span className="truncate">Week {week}</span>
                  </Button>
                ))}
              </div>
            </ScrollArea>
          </div>
        )}

        <div className={`flex flex-1 flex-col ${isFlashcardMode ? 'w-full' : ''}`}>
          {isFlashcardMode && (
            <div className="mb-4 flex w-full items-center justify-between">
              <Button
                variant="outline"
                onClick={() => navigateWeek('prev')}
                disabled={currentWeekIndex <= 0}
                className="flex items-center text-indigo-300 transition-colors hover:bg-indigo-900 hover:text-indigo-100"
              >
                <ChevronLeft className="mr-1 h-4 w-4" />
                <span className="hidden sm:inline">Previous Week</span>
                <span className="sm:hidden">Prev</span>
              </Button>
              <span className="truncate px-2 text-sm font-semibold text-indigo-300 md:text-lg">
                Week {selectedWeek}
              </span>
              <Button
                variant="outline"
                onClick={() => navigateWeek('next')}
                disabled={currentWeekIndex >= totalWeeks - 1}
                className="flex items-center text-indigo-300 transition-colors hover:bg-indigo-900 hover:text-indigo-100"
              >
                <span className="hidden sm:inline">Next Week</span>
                <span className="sm:hidden">Next</span>
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          )}

          <AnimatePresence mode="wait">
            {isFlashcardMode ? (
              <motion.div
                key="flashcard-mode"
                className="flex w-full flex-col items-center"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                <div className="flex h-[calc(100vh-24rem)] w-full flex-col items-center md:h-[calc(100vh-20rem)]">
                  <div className="flex h-full w-full flex-col items-center">
                    <div className="mb-4 flex w-full items-center justify-between">
                      <span className="text-sm text-indigo-300">
                        Card {currentFlashcardIndex + 1} of {questions.length}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-pink-300 hover:bg-pink-900/30 hover:text-pink-100"
                        onClick={toggleFlashcardMode}
                      >
                        <X className="mr-1 h-4 w-4" />
                        <span className="hidden sm:inline">Exit Flashcards</span>
                        <span className="sm:hidden">Exit</span>
                      </Button>
                    </div>

                    <div className="relative flex w-full flex-grow items-center justify-center">
                      <button
                        className="absolute top-1/2 left-0 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 hover:bg-white/20 sm:p-3"
                        onClick={e => {
                          e.stopPropagation();
                          navigateFlashcard('prev');
                        }}
                      >
                        <ChevronLeft className="h-5 w-5 text-white sm:h-6 sm:w-6" />
                      </button>

                      <motion.div
                        className="perspective-1000 h-[300px] w-full max-w-lg cursor-pointer sm:h-[400px] md:h-[450px]"
                        onClick={handleFlashcardFlip}
                        key={`${selectedWeek}-${currentFlashcardIndex}`}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        transition={{ duration: 0.3 }}
                      >
                        <motion.div
                          className="preserve-3d relative h-full w-full"
                          animate={{ rotateY: isFlipped ? 180 : 0 }}
                          transition={{
                            duration: 0.6,
                            type: 'spring',
                            stiffness: 260,
                            damping: 20,
                          }}
                        >
                          {/* Front of card (Question) */}
                          <motion.div className="absolute flex h-full w-full flex-col rounded-xl border border-indigo-500/30 bg-gradient-to-br from-indigo-800/90 to-purple-800/90 p-4 shadow-lg backdrop-blur-md backface-hidden sm:p-6">
                            <div className="absolute top-3 right-3 flex items-center text-xs text-indigo-300 opacity-70">
                              <span>Click to flip</span>
                              <RotateCcw className="ml-1 h-3 w-3" />
                            </div>

                            <div className="flex flex-1 flex-col items-center justify-center overflow-hidden">
                              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-600/20 sm:mb-6 sm:h-16 sm:w-16">
                                <BookOpen className="h-6 w-6 text-indigo-300 sm:h-8 sm:w-8" />
                              </div>
                              <h3 className="mb-3 text-center text-lg font-medium text-indigo-100 sm:mb-4 sm:text-xl">
                                Question
                              </h3>
                              <div className="max-h-[150px] overflow-y-auto px-2 text-center text-base break-words text-gray-200 sm:max-h-[250px] sm:text-lg md:max-h-[300px]">
                                {flashcard.content}
                              </div>
                            </div>
                          </motion.div>

                          {/* Back of card (Answer) */}
                          <motion.div
                            className="absolute flex h-full w-full flex-col rounded-xl border border-green-500/30 bg-gradient-to-br from-green-800/90 to-blue-800/90 p-4 shadow-lg backdrop-blur-md backface-hidden sm:p-6"
                            style={{ transform: 'rotateY(180deg)' }}
                          >
                            <div className="absolute top-3 right-3 flex items-center text-xs text-green-300 opacity-70">
                              <span>Click to flip</span>
                              <RotateCcw className="ml-1 h-3 w-3" />
                            </div>

                            <div className="flex flex-1 flex-col items-center justify-center overflow-hidden">
                              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-600/20 sm:mb-6 sm:h-16 sm:w-16">
                                <CheckCircle2 className="h-6 w-6 text-green-300 sm:h-8 sm:w-8" />
                              </div>
                              <h3 className="mb-3 text-center text-lg font-medium text-green-100 sm:mb-4 sm:text-xl">
                                Answer
                              </h3>
                              <div className="max-h-[150px] overflow-y-auto px-2 text-center text-base break-words text-gray-200 sm:max-h-[250px] sm:text-lg md:max-h-[300px]">
                                {flashcard.solution}
                              </div>
                            </div>
                          </motion.div>
                        </motion.div>
                      </motion.div>

                      <button
                        className="absolute top-1/2 right-0 z-10 -translate-y-1/2 rounded-full bg-white/10 p-2 hover:bg-white/20 sm:p-3"
                        onClick={e => {
                          e.stopPropagation();
                          navigateFlashcard('next');
                        }}
                      >
                        <ChevronRight className="h-5 w-5 text-white sm:h-6 sm:w-6" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex w-full justify-center">
                  <span className="text-sm text-indigo-300">
                    Card {currentFlashcardIndex + 1} of {questions.length}
                  </span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="practice-mode"
                className="w-full"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
              >
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="truncate text-lg font-semibold text-indigo-300">
                    Week {selectedWeek}
                  </h2>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigateWeek('prev')}
                      disabled={currentWeekIndex <= 0}
                      className="hidden h-8 text-indigo-300 hover:bg-indigo-900 hover:text-indigo-100 sm:flex"
                    >
                      <ChevronLeft className="mr-1 h-4 w-4" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigateWeek('next')}
                      disabled={currentWeekIndex >= totalWeeks - 1}
                      className="hidden h-8 text-indigo-300 hover:bg-indigo-900 hover:text-indigo-100 sm:flex"
                    >
                      Next
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                    <div className="flex gap-1 sm:hidden">
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => navigateWeek('prev')}
                        disabled={currentWeekIndex <= 0}
                        className="h-8 w-8 p-0 text-indigo-300 hover:bg-indigo-900 hover:text-indigo-100"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => navigateWeek('next')}
                        disabled={currentWeekIndex >= totalWeeks - 1}
                        className="h-8 w-8 p-0 text-indigo-300 hover:bg-indigo-900 hover:text-indigo-100"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                <ScrollArea className="h-[calc(100vh-16rem)] w-full overflow-y-auto">
                  <Card className="bg-opacity-50 overflow-hidden border-gray-800 bg-gray-900 backdrop-blur-md">
                    <CardContent className="pt-6">
                      {questions.map((question, index) => (
                        <div key={index} className="mb-10 last:mb-6">
                          {question.kind === 'text' ? (
                            <>
                              <h3 className="mb-2 text-lg font-semibold break-words text-gray-100 md:text-xl">
                                {index + 1}. {question.content}
                                <ReportQuestion
                                  courseCode={courseCode}
                                  week={selectedWeek}
                                  questionNumber={question.number}
                                  questionText={question.content}
                                  variant="practice"
                                />
                              </h3>
                              <div className="bg-opacity-30 rounded-md border border-gray-700 bg-gray-800 p-4 text-gray-300">
                                <div className="break-words whitespace-pre-line">
                                  {question.solution}
                                </div>
                              </div>
                            </>
                          ) : (
                            <>
                              <h3 className="mb-3 text-lg font-semibold break-words text-gray-100 md:text-xl">
                                {index + 1}. {question.content}
                                <ReportQuestion
                                  courseCode={courseCode}
                                  week={selectedWeek}
                                  questionNumber={question.number}
                                  questionText={question.content}
                                  variant="practice"
                                />
                              </h3>
                              <ul className="space-y-3">
                                {question.options.map((option, optionIndex: number) => {
                                  const { label } = option;
                                  const isCorrect = question.answers.includes(label);

                                  return (
                                    <li
                                      key={optionIndex}
                                      className={`rounded-md p-3 transition-colors ${
                                        isCorrect
                                          ? 'bg-opacity-30 border border-green-600 bg-green-800 text-green-300'
                                          : 'bg-opacity-30 border border-gray-700 bg-gray-800 hover:bg-gray-700'
                                      }`}
                                    >
                                      <div className="flex items-start">
                                        {isCorrect && (
                                          <CheckCircle2 className="mt-0.5 mr-2 h-5 w-5 flex-shrink-0 text-green-400" />
                                        )}
                                        <span
                                          className={`${isCorrect ? 'text-green-300' : 'text-gray-300'} break-words`}
                                        >
                                          {label}. {question.choices[optionIndex]}
                                        </span>
                                      </div>
                                    </li>
                                  );
                                })}
                              </ul>
                            </>
                          )}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                </ScrollArea>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      <div className="sticky right-0 bottom-0 left-0 mt-4 w-full bg-gray-900/80 p-3 backdrop-blur-md">
        <div className="mx-auto max-w-5xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm text-gray-400">Progress</span>
            <span className="text-sm text-indigo-400">
              {`${currentWeekIndex + 1} / ${totalWeeks} weeks`}
            </span>
          </div>
          <Progress
            value={Math.round(((currentWeekIndex + 1) / totalWeeks) * 100)}
            className="h-2 bg-gray-700"
          />
        </div>
      </div>

      <style>{`
        .perspective-1000 {
          perspective: 1000px;
        }
        .preserve-3d {
          transform-style: preserve-3d;
        }
        .backface-hidden {
          backface-visibility: hidden;
        }
      `}</style>
    </div>
  );
}

function usePractice({ courseCode, weeks, selectedWeek, questions }: Props) {
  const router = useRouter();
  const [isNavOpen, setIsNavOpen] = useState(false);
  const [isReadAloudMode, setIsReadAloudMode] = useState(false);
  const [isFlashcardMode, setIsFlashcardMode] = useState(false);
  const [currentFlashcardIndex, setCurrentFlashcardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const totalWeeks = weeks.length;
  const currentWeekIndex = weeks.indexOf(selectedWeek);
  const flashcard = questions[currentFlashcardIndex] ?? questions[0];
  useEffect(() => {
    const viewed = JSON.parse(localStorage.getItem('weekProgress_' + courseCode) || '{}');
    viewed['Week ' + selectedWeek] = true;
    localStorage.setItem('weekProgress_' + courseCode, JSON.stringify(viewed));
    const previous = JSON.parse(localStorage.getItem('quizProgress') || '{}')[courseCode];
    const performance = previous?.total ? previous.score / previous.total : 0;
    const progress = JSON.parse(localStorage.getItem('courseProgress') || '{}');
    progress[courseCode] = Math.round(
      40 * Math.min(Object.keys(viewed).length / totalWeeks, 1) + 60 * performance
    );
    localStorage.setItem('courseProgress', JSON.stringify(progress));
  }, [courseCode, selectedWeek, totalWeeks]);

  const handleWeekSelect = (week: number) => {
    setIsNavOpen(false);
    setIsFlipped(false);
    setCurrentFlashcardIndex(0);
    setIsReadAloudMode(false);
    router.push('/courses/' + courseCode + '/practice?week=' + week);
  };
  const navigateWeek = (direction: 'prev' | 'next') => {
    const week = weeks[currentWeekIndex + (direction === 'prev' ? -1 : 1)];
    if (week !== undefined) handleWeekSelect(week);
  };
  useEffect(() => {
    if (!isReadAloudMode || !window.speechSynthesis) return;
    const speech = window.speechSynthesis;
    const speak = (index: number) => {
      const question = questions[index];
      if (!question) {
        setIsReadAloudMode(false);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(question.text + '. ' + answerText(question));
      utterance.rate = 1.2;
      utterance.onend = () => speak(index + 1);
      speech.speak(utterance);
    };
    speak(0);
    return () => speech.cancel();
  }, [isReadAloudMode, questions]);
  const toggleReadAloudMode = () => setIsReadAloudMode(!isReadAloudMode);
  const toggleFlashcardMode = () => {
    setIsFlashcardMode(!isFlashcardMode);
    setCurrentFlashcardIndex(0);
    setIsFlipped(false);
  };

  const handleFlashcardFlip = () => {
    setIsFlipped(!isFlipped);
  };

  const navigateFlashcard = (direction: 'prev' | 'next') => {
    setIsFlipped(false);
    setCurrentFlashcardIndex(
      index => (index + questions.length + (direction === 'prev' ? -1 : 1)) % questions.length
    );
  };

  return {
    router,
    totalWeeks,
    currentWeekIndex,
    flashcard,
    handleWeekSelect,
    navigateWeek,
    toggleReadAloudMode,
    toggleFlashcardMode,
    handleFlashcardFlip,
    navigateFlashcard,
    isNavOpen,
    setIsNavOpen,
    isReadAloudMode,
    isFlashcardMode,
    currentFlashcardIndex,
    isFlipped,
  };
}
