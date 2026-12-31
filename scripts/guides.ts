import { globSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { marked } from 'marked';
import { parse } from 'yaml';
import type { Guide } from '../lib/guides';
import { isDay, record } from '../lib/validate';

function text(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim();
}

function webUrl(value: unknown): value is string {
  return text(value) && /^https?:\/\//i.test(value) && URL.canParse(value);
}

export function parseGuide(slug: string, markdown: string): Guide {
  const parts = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]+)$/.exec(markdown);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !parts?.[1] || !parts[2]?.trim())
    throw new Error('Invalid guide file: ' + slug);
  const data: unknown = parse(parts[1]);
  if (!record(data)) throw new Error('Missing frontmatter: ' + slug);
  const { title, description, updated, sources } = data;
  if (
    !text(title) ||
    !text(description) ||
    !isDay(updated) ||
    !Array.isArray(sources) ||
    !sources.length
  )
    throw new Error('Invalid guide metadata: ' + slug);

  const page = marked.parse(parts[2], {
    async: false,
    walkTokens(token) {
      if (
        token.type === 'html' ||
        ((token.type === 'link' || token.type === 'image') &&
          !webUrl(token.href) &&
          !/^(?:\/(?!\/)|#)/.test(token.href))
      )
        throw new Error('Unsafe guide markup: ' + slug);
    },
  });
  return {
    path: '/guides/' + slug,
    title,
    description,
    updated,
    // With large text a table can need more room than a phone has.
    html: page
      .replaceAll('<code', '<code translate="no"')
      .replaceAll('<table>', '<div class="overflow-x-auto"><table>')
      .replaceAll('</table>', '</table></div>'),
    sources: sources.map((source: unknown) => {
      if (!record(source) || !text(source['title']) || !webUrl(source['url']))
        throw new Error('Invalid guide source: ' + slug);
      return { title: source['title'], url: source['url'] };
    }),
  };
}

export function readGuides() {
  const guides = globSync('content/guides/*.md')
    .sort()
    .map(file => parseGuide(basename(file, '.md'), readFileSync(file, 'utf8')));
  for (const key of ['title', 'description'] as const) {
    if (new Set(guides.map(g => g[key])).size !== guides.length)
      throw new Error('Duplicate guide ' + key);
  }
  return guides;
}
