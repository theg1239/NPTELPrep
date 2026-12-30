import { notFound } from 'next/navigation';
import { Data } from '@/components/data';
import { Go } from '@/components/go';
import { Page } from '@/components/site';
import { guides } from '@/lib/guides';
import { articleNode, graph, guidePage, trail } from '@/lib/seo';
import './guide.css';

type Props = { params: Promise<{ slug: string }> };

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'UTC' });

async function read({ params }: Props) {
  const path = '/guides/' + (await params).slug;
  const guide = guides.find(g => g.path === path);
  if (!guide) notFound();
  return guide;
}

export async function generateMetadata(props: Props) {
  return guidePage(await read(props));
}

export default async function Guide(props: Props) {
  const guide = await read(props);
  return (
    <Page>
      <Data
        json={graph(articleNode(guide), trail(['Guides', '/guides'], [guide.title, guide.path]))}
      />
      <article className="guide prose">
        <h1 className="solo">{guide.title}</h1>
        <p>
          <small>
            <Go href="/guides">All guides</Go> · Updated{' '}
            <time dateTime={guide.updated}>{date.format(new Date(guide.updated))}</time>
          </small>
        </p>
        <div dangerouslySetInnerHTML={{ __html: guide.html }} />
        <h2>Sources</h2>
        <ul>
          {guide.sources.map(({ title, url }) => (
            <li key={url}>
              <a href={url}>{title}</a>
            </li>
          ))}
        </ul>
      </article>
    </Page>
  );
}
