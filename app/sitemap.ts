import type { MetadataRoute } from 'next';
import { getCatalog } from '@/lib/course-store';
import { answersPath, site } from '@/lib/seo';
import { subjectCounts, subjectPath } from '@/lib/subjects';

/** Only pages worth finding in a search. A sitemap file may list 50,000 addresses. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { courses, generatedAt, playableWeeks } = await getCatalog();
  const updated = [
    '/',
    '/courses',
    ...subjectCounts(courses).map(([id]) => subjectPath(id)),
    ...courses.flatMap(({ code, weeks, videoCount, transcriptCount }) => {
      const path = '/courses/' + code,
        playable = playableWeeks && weeks.length;
      return [
        ...(playable ? [path, ...weeks.map(week => answersPath(code, week))] : []),
        ...(videoCount || transcriptCount || !playable ? [path + '/lectures'] : []),
      ];
    }),
  ];
  return [
    { url: site + '/about' },
    ...updated.map(path => ({ url: site + path, lastModified: generatedAt })),
  ];
}
