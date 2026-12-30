import { useState, useCallback, useRef } from 'react';
import { parseIndex, prepareSearch, type Listing } from '@/lib/catalog';

export function useCourseIndex() {
  const [courses, setCourses] = useState<Listing[]>();
  const [failed, setFailed] = useState(false);
  const pending = useRef<Promise<boolean> | null>(null);
  const load = useCallback(() => {
    if (!pending.current) {
      setFailed(false);
      pending.current = fetch('/course-index.json?weeks', { credentials: 'omit' })
        .then(async response => {
          if (!response.ok) throw new Error('Course index unavailable');
          const index = parseIndex(await response.json());
          setCourses(index);
          prepareSearch(index);
          return true;
        })
        .catch(() => {
          pending.current = null;
          setFailed(true);
          return false;
        });
    }
    return pending.current;
  }, []);
  return { courses, load, failed };
}
