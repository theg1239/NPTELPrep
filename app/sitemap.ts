import type { MetadataRoute } from 'next';
import { getCatalog } from '@/lib/course-store';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://nptelprep.in';

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily' as const,
      priority: 1,
    },
    {
      url: `${baseUrl}/courses`,
      lastModified: new Date(),
      changeFrequency: 'daily' as const,
      priority: 0.9,
    },
  ];

  const { courses, generatedAt, playableWeeks } = await getCatalog();

  const courseRoutes: MetadataRoute.Sitemap = courses.map(course => ({
    url: `${baseUrl}/courses/${course.code}`,
    lastModified: generatedAt,
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }));

  const sectionRoutes: MetadataRoute.Sitemap = courses.flatMap(course =>
    [
      'discussions',
      'lectures',
      'study-planner',
      ...(playableWeeks && course.weeks.length
        ? ['practice', 'flashcards', ...course.weeks.map(w => 'week/' + w)]
        : []),
    ].map(section => ({
      url: `${baseUrl}/courses/${course.code}/${section}`,
      lastModified: generatedAt,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }))
  );

  return [{ url: baseUrl + '/about' }, ...staticRoutes, ...courseRoutes, ...sectionRoutes];
}
