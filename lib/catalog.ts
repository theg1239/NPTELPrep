import type { CourseSummary } from './course-data';
export type Listing = Pick<
  CourseSummary,
  'code' | 'name' | 'questionCount' | 'videoCount' | 'transcriptCount' | 'popularity'
>;
export function filterCourses(
  courses: Listing[],
  searchTerm: string,
  selectedSort: 'popular' | 'questions'
) {
  return courses
    .filter(course => {
      const matchesSearch =
        (course.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        course.code.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesSearch;
    })
    .sort((a, b) => {
      if (selectedSort === 'popular') return Number(b.popularity) - Number(a.popularity);
      if (selectedSort === 'questions') return Number(b.questionCount) - Number(a.questionCount);
      return 0;
    });
}

export function searchCatalog(courses: Pick<CourseSummary, 'name' | 'code'>[], search: string) {
  const query = search.toLowerCase();
  return courses
    .filter(course => course.name.toLowerCase().includes(query) || course.code.includes(query))
    .slice(0, 5);
}
