import { Page } from '@/components/site';
import { Data } from '@/components/data';
import { Go } from '@/components/go';
import { guides } from '@/lib/guides';
import { graph, guideIndex, trail } from '@/lib/seo';

export const metadata = guideIndex;

export default function Guides() {
  return (
    <Page>
      <Data json={graph(trail(['Guides', '/guides']))} />
      <h1 className="solo">NPTEL student guides</h1>
      <ul className="rows list">
        <li>
          <Go href="/score-calculator">
            <span className="t">
              <b>NPTEL score calculator</b>
              <small>Type your weekly marks and see the exam mark you need.</small>
            </span>
          </Go>
        </li>
        {guides.map(({ title, description, path }) => (
          <li key={path}>
            <Go href={path}>
              <span className="t">
                <b>{title}</b>
                <small>{description}</small>
              </span>
            </Go>
          </li>
        ))}
      </ul>
    </Page>
  );
}
