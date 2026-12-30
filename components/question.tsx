'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { reportQuestion } from '@/lib/actions/reports';
import type { QuestionView } from '@/lib/question-view';
import { Mark } from './icon';
import { Action, Field } from './controls';
import { Sheet, value, Toast } from './sheet';
export function Back({ code, name }: { code: string; name: string }) {
  return (
    <Link prefetch={false} className="back" href={'/courses/' + code}>
      <Mark name="back" />
      <span>{name}</span>
    </Link>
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
        label="Report this question"
        click={() => {
          ask(false);
          show(true);
        }}
      />
      {open && (
        <Sheet
          title="Report this question"
          submit="Send report"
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
export function AnswerLine({ children, bad = false }: { children: ReactNode; bad?: boolean }) {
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
export function Solution({ q }: { q: QuestionView }) {
  return q.kind === 'text' ? (
    <AnswerLine>{q.solution}</AnswerLine>
  ) : (
    q.options.map((o, i) =>
      q.answers.includes(o.label) ? <AnswerLine key={o.label}>{q.choices[i]}</AnswerLine> : null
    )
  );
}
