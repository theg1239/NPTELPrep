import type { CourseSummary } from './course-data';
import { count, isCourseCode } from './validate';

export type Listing = Omit<CourseSummary, 'weeks'>;
export const pageSize = 9;

export function indexRow(course: Listing) {
  const {
    code,
    name,
    professor,
    institute,
    questionCount,
    videoCount,
    transcriptCount,
    popularity,
  } = course;
  return [
    code,
    name,
    professor,
    institute,
    questionCount,
    videoCount,
    transcriptCount,
    popularity,
  ] as const;
}

export function parseIndex(input: unknown): Listing[] {
  if (!Array.isArray(input)) throw new Error('Invalid search index');
  return input.map((row: unknown) => {
    if (!Array.isArray(row) || row.length !== 8) throw new Error('Invalid course row');
    const [
      code,
      name,
      professor,
      institute,
      questionCount,
      videoCount,
      transcriptCount,
      popularity,
    ]: unknown[] = row;
    if (
      !isCourseCode(code) ||
      typeof name !== 'string' ||
      (professor !== null && typeof professor !== 'string') ||
      (institute !== null && typeof institute !== 'string') ||
      !count(questionCount) ||
      !count(videoCount) ||
      !count(transcriptCount) ||
      !count(popularity)
    )
      throw new Error('Invalid course listing');
    return {
      code,
      name,
      professor,
      institute,
      questionCount,
      videoCount,
      transcriptCount,
      popularity,
    };
  });
}

function matching(courses: Listing[], search: string) {
  const terms = search.trim().toLowerCase().split(/\s+/);
  if (!search.trim()) return courses.slice();
  return courses.filter(course => {
    const haystack = [course.code, course.name, course.professor, course.institute]
      .join(' ')
      .toLowerCase();
    return terms.every(term => haystack.includes(term));
  });
}

export function filterCourses(courses: Listing[], search: string, sort: 'popular' | 'questions') {
  return matching(courses, search).sort((a, b) =>
    sort === 'popular' ? b.popularity - a.popularity : b.questionCount - a.questionCount
  );
}

export function searchCatalog(courses: Listing[], search: string) {
  return search.trim() ? matching(courses, search).slice(0, 5) : [];
}
