import type { ChoiceQuestion, Question } from './course-data';

const bare = (label: string) => label.replace(/^\(|[.)]+$/g, '') || label;

function withoutLabel(text: string, label: string) {
  const letter = bare(label);
  if (!/^[a-z]$/i.test(letter)) return text;
  return text.replace(
    new RegExp(`^\\s*(?:\\(${letter}\\)|${letter}\\)|${letter}[.:](?=\\s))\\s*(?=\\S)`, 'i'),
    ''
  );
}

// "a) Yes" beside its own A. "a. and b." only starts with a letter, so options must agree.
function unlabelled(question: ChoiceQuestion) {
  const texts = question.options.map(o => withoutLabel(o.text, o.label));
  const matched = question.options.filter((o, i) => texts[i] !== o.text);
  const unmatched = question.options.filter((o, i) => texts[i] === o.text);
  const repeats =
    (matched.length >= 3 || (matched.length === 2 && question.options.length === 2)) &&
    unmatched.every(o => !/^\s*\(?[a-z][.):]/i.test(o.text)) &&
    texts.every(
      (text, i) =>
        text === question.options[i]?.text ||
        !/^(?:(?:and|or)(?!\w)|only\s*[.)]?$|[&,])/i.test(text)
    );
  return repeats ? texts : question.options.map(o => o.text);
}

/** Some scans list the choices as they were read: C, A, B, D. */
export function inOrder(question: Question): Question {
  if (question.kind === 'text') return question;
  const letter = (label: string) => bare(label).toLowerCase();
  return question.options.every(o => /^[a-z]$/.test(letter(o.label)))
    ? {
        ...question,
        options: question.options.toSorted((a, b) =>
          letter(a.label).localeCompare(letter(b.label))
        ),
      }
    : question;
}

const literal = (text: string) =>
  text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replace(/\s+/g, '\\s+');

const unended = (text: string) => text.replace(/[\s,;]+$/, '');

/** Drops the choices when a scan repeats all of them at the end of the prompt. */
function prompt(question: ChoiceQuestion, choices: string[]) {
  let rest = question.text;
  for (const [i, option] of [...question.options.entries()].reverse()) {
    const choice = unended(choices[i] ?? '').trim();
    const tail = unended(rest);
    if (!choice || !tail.endsWith(choice.slice(-1))) return question.text;
    const label = `(?:\\(?${literal(bare(option.label))}\\s*[.):]\\s*)?`;
    rest = tail.replace(new RegExp(`\\s${label}${literal(choice)}$`, 'i'), '');
    if (rest === tail) return question.text;
  }
  // In "Sort 4 1 3 2" the choices 4, 1, 3 and 2 are part of the question.
  const removed = question.text.slice(rest.length);
  return rest.trim() && (removed.trim().includes('\n') || removed.length > 24)
    ? rest.trimEnd()
    : question.text;
}

// A matrix such as [1 0\n0 1] has its line breaks spelled out. In a program they are meant.
function broken(text: string) {
  return text.replace(/\$[^$]*\$|(?<=[^\s\\]\s*)\\n(?![a-z])/g, m => (m === '\\n' ? '\n' : m));
}

/** Drops what the scans added to a question, without touching what it says. */
export function tidy(question: Question): Question {
  const options = question.kind === 'choice' ? question.options : [];
  const all = [question.text, ...options.map(o => o.text)];
  const breaks = all.some(text => /["“”`]|'\\n|printf|print\s*\(/.test(text))
    ? (text: string) => text
    : broken;
  if (question.kind === 'text') return { ...question, text: breaks(question.text) };
  const texts = unlabelled(question);
  return {
    ...question,
    text: breaks(prompt(question, texts)),
    options: question.options.map((o, i) => ({
      ...o,
      label: bare(o.label),
      text: breaks(texts[i] ?? o.text),
    })),
    answers: question.answers.map(bare),
  };
}
