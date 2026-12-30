import type { MetadataRoute } from 'next';
import { institutes, professors } from '@/lib/directory';
import { guides } from '@/lib/guides';
import { getCatalog } from '@/lib/course-store';
import { answersPath, site } from '@/lib/seo';
import { subjectCounts, subjectPath } from '@/lib/subjects';

/** Only pages worth finding in a search. A sitemap file may list 50,000 addresses. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { courses, generatedAt, playableWeeks } = await getCatalog();
  const groups = institutes(courses);
  const updated = [
    '/',
    '/courses',
    '/institutes',
    ...[...groups.values()].map(group => group.path),
    ...[...professors(groups).values()].map(group => group.path),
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
    { url: site + '/guides' },
    ...guides.map(guide => ({ url: site + guide.path, lastModified: guide.updated })),
    ...updated.map(path => ({ url: site + path, lastModified: generatedAt })),
  ];
}
