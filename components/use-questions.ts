import { useEffect, useState } from 'react';
import type { FoundQuestion } from '@/lib/question-index';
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

type Found = { query: string; rows: FoundQuestion[]; failed?: boolean };

/** The questions that hold these words, once the typing pauses. Undefined while there are none yet. */
export function useQuestions(query: string) {
  const [found, setFound] = useState<Found>();
  useEffect(() => {
    if (!query) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      fetch('/questions.json?' + new URLSearchParams({ q: query.slice(0, 600) }), {
        credentials: 'omit',
        signal: stop.signal,
      })
        .then(async response => {
          if (!response.ok) throw new Error('Question search unavailable');
          setFound({ query, rows: parseFound(await response.json()) });
        })
        .catch(() => {
          if (!stop.signal.aborted) setFound({ query, rows: [], failed: true });
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [query]);
  // The last results stay while the same line is still being typed.
  const related =
    found && query && (query.startsWith(found.query) || found.query.startsWith(query));
  const settled = !query || found?.query === query;
  return {
    rows: related ? found.rows : [],
    settled,
    failed: !!query && settled && !!found?.failed,
  };
}
