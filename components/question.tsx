'use client';
import { useState, type ReactNode } from 'react';
import { reportQuestion } from '@/lib/actions/reports';
import type { ResponseValue } from '@/lib/attempt';
import type { QuestionView } from '@/lib/question-view';
import { Go } from './go';
import { Mark } from './icon';
import { Action, Field } from './controls';
import { Sheet, value, Toast } from './sheet';
export function Back({ code, name }: { code: string; name: string }) {
  return (
    <Go soon className="back" href={'/courses/' + code}>
      <Mark name="back" />
      <span>{name}</span>
    </Go>
  );
}
export function Report({ code, week, number }: { code: string; week: number; number: number }) {
  const [open, show] = useState(false),
    [other, ask] = useState(false),
    [message, say] = useState('');
  return (
    <>
      <Action
        name="flag"
        label={'Report question ' + number}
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
            const result = await reportQuestion(code, week, number, reason);
            if (!result.success) return result.message;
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
export function Solution({ q, mistake }: { q: QuestionView; mistake?: ResponseValue | undefined }) {
  if (q.kind === 'text')
    return (
      <>
        {mistake && <AnswerLine bad>{mistake.text}</AnswerLine>}
        <AnswerLine>{q.solution}</AnswerLine>
      </>
    );
  return q.options.map((o, i) => {
    const right = q.answers.includes(o.label);
    const selected = mistake?.selectedOptions.includes(i);
    if (!right && !selected) return null;
    return (
      <AnswerLine key={o.label} bad={!right}>
        {q.choices[i]}
        {mistake && q.multiple && !selected && ' (missed)'}
      </AnswerLine>
    );
  });
}
