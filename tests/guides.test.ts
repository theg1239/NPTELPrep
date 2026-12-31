import { expect, it } from 'vitest';
import { parseGuide, readGuides } from '../scripts/guides';
import { articleNode, graph, guidePage, trail } from '@/lib/seo';
import { subjectFrom } from '@/lib/subjects';

const markdown = `---
title: "Study: a guide"
description: Read the answers.
updated: 2026-12-30
sources:
  - title: First
    url: https://example.org/start
  - title: Second
    url: https://example.org/end
---

## Practice

1. Pick a [course](/courses).
2. Choose **Week 1**.`;

it('builds a guide with its sources, canonical address and article data', () => {
  const guide = parseGuide('study', markdown);
  expect(guide.html).toContain('<h2>Practice</h2>');
  expect(guide.html).toContain('<a href="/courses">course</a>');
  expect(guide.html).toContain('<strong>Week 1</strong>');
  expect(guide.sources).toHaveLength(2);
  expect(guidePage(guide).alternates?.canonical).toBe('/guides/study');
  expect(
    JSON.parse(graph(articleNode(guide), trail(['Guides', '/guides'], [guide.title, guide.path])))[
      '@graph'
    ]
  ).toMatchObject([
    { '@type': 'Article', headline: 'Study: a guide', dateModified: '2026-12-30' },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { position: 1 },
        { position: 2 },
        { position: 3, item: 'https://nptelprep.in/guides/study' },
      ],
    },
  ]);
});

it('lets a table scroll by itself when large text makes it wider than a phone', () => {
  const { html } = parseGuide('study', markdown + '\n\n| a | b |\n| - | - |\n| 1 | 2 |');
  expect(html).toMatch(/<div class="overflow-x-auto"><table>[\s\S]*<\/table><\/div>/);
});

it('rejects malformed sources, impossible dates, raw HTML and unsafe links at build time', () => {
  for (const bad of [
    markdown.replace('2026-12-30', '2026-02-30'),
    markdown.replace('https://example.org/start', 'javascript:alert(1)'),
    markdown + '\n<script>bad()</script>',
    markdown.replace('/courses', 'javascript:alert(1)'),
  ])
    expect(() => parseGuide('study', bad)).toThrow();
});

it('links timed exam examples in the last-week guide to exam mode', () => {
  const guide = readGuides().find(g => g.path === '/guides/last-week-exam-preparation');
  expect(guide?.html).toContain('/courses/106105166/quiz?style=exam&count=50');
  expect(guide?.html).toContain('/courses/106106179/quiz?style=exam&count=50');
});

it('gives every guide an internal next step and avoids long dashes', () => {
  for (const guide of readGuides()) {
    expect(guide.html, guide.path).toMatch(/href="\/(?:guides\/|courses|subjects\/)/);
    expect(guide.title + ' ' + guide.description + ' ' + guide.html, guide.path).not.toMatch(
      /[—–]/
    );
  }
});

it('keeps heading levels sequential, tables narrow, and internal links valid', () => {
  const all = readGuides();
  const paths = new Set(all.map(g => g.path));
  for (const guide of all) {
    let previous = 1;
    for (const [, digit] of guide.html.matchAll(/<h([1-6])>/g)) {
      const level = Number(digit);
      expect(level, `${guide.path} heading h${level}`).toBeGreaterThan(1);
      expect(level, `${guide.path} skipped heading level`).toBeLessThanOrEqual(previous + 1);
      previous = level;
    }
    for (const [, head = ''] of guide.html.matchAll(/<thead>([\s\S]*?)<\/thead>/g)) {
      const columns = [...head.matchAll(/<th\b/g)].length;
      expect(columns, `${guide.path} table columns`).toBeLessThanOrEqual(3);
    }
    for (const [, target = ''] of guide.html.matchAll(/href="(\/(?:guides|subjects)\/[^"#?]+)"/g)) {
      if (target.startsWith('/guides/')) expect(paths.has(target), target).toBe(true);
      else expect(subjectFrom(target.slice('/subjects/'.length)), target).toBeDefined();
    }
  }
});
