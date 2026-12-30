import { expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { guides } from '@/lib/guides';
import { site } from '@/lib/seo';
import { catalog, courses } from './fixtures';

vi.mock('@/lib/course-store', () => ({
  getCatalog: async () => ({
    ...catalog,
    courses: [0, 1, 2].map(i => ({
      ...courses[0],
      code: String(106106126 + i),
      professor: 'Prof. A Rao',
      institute: i ? 'IIT(BHU) Varanasi' : 'IIT (BHU) Varanasi',
    })),
  }),
}));

it('lists each canonical page once with the update date from its source', async () => {
  const entries = await sitemap();
  const urls = entries.map(e => e.url);
  expect(new Set(urls).size).toBe(entries.length);
  for (const path of [
    '/institutes',
    '/institutes/iit-bhu-varanasi',
    '/professors/a-rao-iit-bhu-varanasi',
  ]) {
    expect(entries).toContainEqual({ url: site + path, lastModified: catalog.generatedAt });
  }
  expect(urls).toContain(site + '/guides');
  for (const guide of guides)
    expect(entries).toContainEqual({ url: site + guide.path, lastModified: guide.updated });
});
