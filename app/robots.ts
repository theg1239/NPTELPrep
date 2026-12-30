import type { MetadataRoute } from 'next';
import { site } from '@/lib/seo';

// Quizzes are made per attempt, so there is no end to their addresses.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/courses/*/quiz'] },
    sitemap: site + '/sitemap.xml',
  };
}
