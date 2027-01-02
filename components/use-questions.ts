import { useCallback, useEffect, useRef, useState } from 'react';
import type { FoundQuestion } from '@/lib/question-index';
import { readJson } from '@/lib/read-json';
import { count, record } from '@/lib/validate';

export function parseFound(input: unknown): FoundQuestion[] {
  if (!Array.isArray(input)) throw new Error('Invalid questions');
  return input.map((row: unknown) => {
    if (!record(row)) throw new Error('Invalid question row');
    const { code, course, week, number, text } = row;
    if (
      typeof code !== 'string' ||
      typeof course !== 'string' ||
      !count(week) ||
      !count(number) ||
      typeof text !== 'string'
    )
      throw new Error('Invalid question row');
    return { code, course, week, number, text };
  });
}

type Found = { query: string; attempt: number; rows: FoundQuestion[]; failed?: boolean };

/** The questions that hold these words, once the typing pauses. Undefined while there are none yet. */
export function useQuestions(query: string) {
  const [found, setFound] = useState<Found>();
  const [attempt, setAttempt] = useState(0);
  const immediate = useRef(false);
  const retry = useCallback(() => {
    immediate.current = true;
    setAttempt(n => n + 1);
  }, []);
  useEffect(() => {
    if (!query) return;
    const stop = new AbortController();
    const delay = immediate.current ? 0 : 200;
    immediate.current = false;
    const timer = setTimeout(() => {
      readJson(
        '/questions.json?courses&' + new URLSearchParams({ q: query.slice(0, 600) }),
        stop.signal
      )
        .then(found => setFound({ query, attempt, rows: parseFound(found) }))
        .catch(() => {
          if (!stop.signal.aborted) setFound({ query, attempt, rows: [], failed: true });
        });
    }, delay);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query, attempt]);
  // The last results stay while the same line is still being typed.
  const related =
    found && query && (query.startsWith(found.query) || found.query.startsWith(query));
  const settled = !query || (found?.query === query && found.attempt === attempt);
  const failed = !!query && settled && !!found?.failed;
  useEffect(() => {
    if (!failed) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [failed, retry]);
  return {
    rows: related ? found.rows : [],
    settled,
    failed,
    retry,
  };
}
