import { Data } from '@/components/data';
import { Go } from '@/components/go';
import { Page } from '@/components/site';
import { graph, page, trail } from '@/lib/seo';
import { Calculator } from './calculator';
import './calculator.css';

const path = '/score-calculator';

export const metadata = page(
  path,
  'NPTEL score calculator: final score and exam mark you need',
  'Type your weekly assignment marks to see your score out of 25, your final score, and the exam mark you need to pass or to get Elite, Silver or Gold.'
);

// Puts the marks of the last visit in their boxes before the page is drawn. The sums follow once
// the app runs, and until then the result must not show those of an empty page.
const restore = `try{
  const {length,marks,exam}=JSON.parse(localStorage.scoreCalculator),
    root=document.querySelector('.calc');
  root.querySelectorAll('input').forEach((box,i)=>box.value=[...marks,exam][i]);
  root.querySelectorAll('.seg button').forEach(b=>b.ariaPressed=b.textContent.startsWith(length+' '));
  root.dataset.length=length;
  root.dataset.restored=''
}catch{}`;

export default function ScoreCalculator() {
  return (
    <Page>
      <Data json={graph(trail(['Guides', '/guides'], ['NPTEL score calculator', path]))} />
      <h1 className="calc-title">NPTEL score calculator</h1>
      <Calculator />
      <script dangerouslySetInnerHTML={{ __html: restore }} />
      <p className="calc-note">
        Medical courses and courses with a programming exam have their own rules.
      </p>
      <div className="calc-more">
        <section className="prose">
          <h2>How the marks add up</h2>
          <p>
            Only your best weeks count: 3 of 4, 6 of 8 or 8 of 12. Their average makes up 25 marks
            of your final score, and the exam makes up the other 75.
          </p>
          <p>
            To pass you need 10 of the 25 and 30 of the 75. That’s an average of 40 in assignments
            and 40 in the exam. If you pass, a final score of 60 is Elite, 75 is Elite + Silver and
            90 is Elite + Gold.
          </p>
        </section>
        <nav aria-labelledby="calc-guides">
          <h2 id="calc-guides">Guides</h2>
          <p className="byweek">
            <Go href="/guides/final-score-calculation">How the final score works</Go>
            <Go href="/guides/best-8-of-12-assignments">Which weeks count</Go>
            <Go href="/guides/passing-criteria-and-certificates">Certificate types</Go>
            <Go href="/guides/low-assignment-score">Low assignment scores</Go>
          </p>
        </nav>
      </div>
    </Page>
  );
}
