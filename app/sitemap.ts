import type { MetadataRoute } from 'next';
import type { Listing } from '@/lib/catalog';
import { enough, institutes, professors, sameLists } from '@/lib/directory';
import { guides } from '@/lib/guides';
import { getCatalog, getSemester, getUpdated } from '@/lib/course-store';
import { courseLengths, examDatesPath, lengthPath, semesterPath } from '@/lib/semester';
import { answersPath, site } from '@/lib/seo';
import { subjectCounts, subjectOf, subjectPath } from '@/lib/subjects';

/** An address with the day its page last changed. Search engines are told no day that is a guess. */
function entry(path: string, day?: string) {
  return { url: site + path, ...(day && { lastModified: day }) };
}

/** Only pages worth finding in a search. A sitemap file may list 50,000 addresses. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ courses, playableWeeks }, semester, updated] = await Promise.all([
    getCatalog(),
    getSemester(),
    getUpdated(),
  ]);
  const newest = (rows: Listing[]) =>
    rows.reduce((day, { code }) => {
      const page = updated?.[code]?.page ?? '';
      return page > day ? page : day;
    }, '');
  const groups = institutes(courses),
    copies = sameLists(groups);
  return [
    entry('/'),
    entry('/about'),
    entry('/guides'),
    ...guides.map(guide => entry(guide.path, guide.updated)),
    entry('/score-calculator'),
    entry('/courses', newest(courses)),
    ...(semester
      ? [semesterPath, examDatesPath, ...courseLengths(semester).map(lengthPath)].map(path =>
          entry(path, semester.checked)
        )
      : []),
    entry('/institutes'),
    ...[...groups.values(), ...professors(groups).values()]
      .filter(({ path }) => !copies.has(path))
      .map(group => entry(group.path, newest(group.courses))),
    ...subjectCounts(courses)
      .filter(([, count]) => count >= enough)
      .map(([id]) => entry(subjectPath(id), newest(courses.filter(c => subjectOf(c.code) === id)))),
    ...courses.flatMap(({ code, weeks, videoCount, transcriptCount }) => {
      const path = '/courses/' + code,
        days = updated?.[code],
        playable = playableWeeks && weeks.length;
      return [
        ...(playable
          ? [
              entry(path, days?.page),
              ...weeks.map(week => entry(answersPath(code, week), days?.weeks[week])),
            ]
          : []),
        ...(videoCount || transcriptCount || !playable
          ? [entry(path + '/lectures', days?.lectures)]
          : []),
      ];
    }),
  ];
}
