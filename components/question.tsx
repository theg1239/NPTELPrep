'use client';
import { useState, type ReactNode } from 'react';
import type { ResponseValue } from '@/lib/attempt';
import { namedOptions } from '@/lib/named-options';
import type { QuestionView } from '@/lib/question-view';
import { record } from '@/lib/validate';
import { Go } from './go';
import { Mark } from './icon';
import { Action, Field } from './controls';
import { Sheet, value, Toast } from './sheet';
export function Back({
  code,
  name,
  apart,
  href = '/courses/' + code,
}: {
  code: string;
  name: string;
  /** What tells the course from others of its name. */
  apart?: string | undefined;
  href?: string | undefined;
}) {
  return (
    <Go soon className="back" href={href}>
      <Mark name="back" />
      <span>{name}</span>
      {apart && <span className="apart">({apart})</span>}
    </Go>
  );
}
type Reported = { code: string; week: number; number: number; version?: string | undefined };
/**
 * A plain request, not a server action. After a new version is out, an action called from a tab
 * that was already open reloads the page before it can say that the report was sent.
 */
async function send(report: Reported & { reason: string }) {
  const response = await fetch('/api/report', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(report),
  });
  const result: unknown = await response.json();
  if (!response.ok || !record(result)) throw new Error('Report not sent');
  if (result['success'] !== true) return String(result['message']);
}
export function Report(question: Reported) {
  const [open, show] = useState(false),
    [other, ask] = useState(false),
    [message, say] = useState('');
  return (
    <>
      <Action
        name="flag"
        label={'Report question ' + question.number}
        click={() => {
          ask(false);
          show(true);
        }}
      />
      {open && (
        <Sheet
          title="Report this question"
          submit="Send report"
          busyText="Sending…"
          close={() => show(false)}
          onSubmit={async data => {
            const reason = value(data, other ? 'more' : 'why');
            if (!reason) return other ? 'Tell us more.' : 'Choose a reason first.';
            const problem = await send({ ...question, reason });
            if (problem) return problem;
            say('Thanks. We will check this question.');
          }}
        >
          <Field label="What is wrong?">
            <select name="why" onChange={e => ask(e.target.value === 'other')}>
              <option value="">Choose a reason</option>
              <option>Wrong answer</option>
              <option>Confusing question</option>
              <option>Duplicate question</option>
              <option>Inappropriate content</option>
              <option value="other">Something else</option>
            </select>
          </Field>
          {other && (
            <Field label="Tell us more">
              <textarea rows={3} name="more" maxLength={1000} />
            </Field>
          )}
        </Sheet>
      )}
      {message && <Toast message={message} clear={() => say('')} />}
    </>
  );
}
function AnswerLine({ children, bad = false }: { children: ReactNode; bad?: boolean }) {
  return (
    <div className={bad ? 'was bad' : 'was'}>
      <Mark name={bad ? 'no' : 'yes'} />
      <span>
        <span className="sr">{bad ? 'Your answer, wrong: ' : 'Right answer: '}</span>
        {children}
      </span>
    </div>
  );
}
export function eitherNote(q: QuestionView) {
  return q.kind === 'choice' && !q.multiple && q.answers.length > 1
    ? 'More than one option is right; any one counts.'
    : '';
}
/** Why the answer differs from NPTEL's key. `hidden` keeps its room before the question is answered. */
export function Note({ q, hidden = false }: { q: QuestionView; hidden?: boolean }) {
  const either = eitherNote(q);
  if (!either && !q.remark) return null;
  return (
    <div className={hidden ? 'note later' : 'note'} aria-hidden={hidden || undefined}>
      <span className="sr">Note: </span>
      {either}
      {either && q.remark && ' '}
      {q.remark}
    </div>
  );
}
type Option = Extract<QuestionView, { kind: 'choice' }>['options'][number];
export function Solution({
  q,
  mistake,
  skipped = false,
}: {
  q: QuestionView;
  mistake?: ResponseValue | undefined;
  skipped?: boolean;
}) {
  if (skipped)
    return (
      <>
        <div className="was left">Not answered</div>
        <Solution q={q} />
      </>
    );
  if (q.kind === 'text')
    return (
      <>
        {mistake && <AnswerLine bad>{mistake.text}</AnswerLine>}
        <AnswerLine>{q.solution}</AnswerLine>
        <Note q={q} />
      </>
    );
  const isRight = (o: Option) => q.answers.includes(o.label);
  const isPicked = (o: Option) => !!mistake?.selectedOptions.includes(q.options.indexOf(o));
  const written = (o: Option) => (
    <>
      {o.label}. {q.choices[q.options.indexOf(o)]}
    </>
  );
  const shown = q.options.filter(o => isRight(o) || isPicked(o));
  const lines = shown.map(o => {
    const named = namedOptions(q, o);
    return (
      <AnswerLine key={o.label} bad={!isRight(o)}>
        {written(o)}
        {mistake && q.multiple && !isPicked(o) && ' (missed)'}
        {!named.every(other => shown.includes(other)) &&
          named.map(other => (
            <div key={other.label} className="named">
              {written(other)}
            </div>
          ))}
      </AnswerLine>
    );
  });
  return (
    <>
      {lines}
      <Note q={q} />
    </>
  );
}
