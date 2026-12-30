import { useState, useCallback } from 'react';
import { parseIndex, prepareSearch, type Listing } from '@/lib/catalog';

// Kept for as long as the tab is open, so Back to a search has its results at once.
let loaded: Listing[] | undefined, pending: Promise<Listing[]> | undefined;

async function get() {
  const response = await fetch('/course-index.json?weeks', { credentials: 'omit' });
  if (!response.ok) throw new Error('Course index unavailable');
  loaded = parseIndex(await response.json());
  prepareSearch(loaded);
  return loaded;
}

export function useCourseIndex() {
  const [courses, setCourses] = useState(loaded);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    if (loaded) return setCourses(loaded);
    if (!pending) setFailed(false);
    pending ??= get();
    try {
      setCourses(await pending);
    } catch {
      pending = undefined;
      setFailed(true);
    }
  }, []);
  return { courses, load, failed };
}
