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

// "a) Yes" beside its own A. "a. and b." only starts with a letter, so every option must match.
function unlabelled(question: ChoiceQuestion) {
  const texts = question.options.map(o => withoutLabel(o.text, o.label));
  const plain = question.options.findIndex((o, i) => texts[i] === o.text);
  const named = plain < 0 ? texts.length : plain;
  const repeats =
    named > 2 &&
    texts.slice(named).every(text => !/^\s*\(?[a-z][.):]/i.test(text)) &&
    texts.slice(0, named).every(text => !/^(?:and|or|only|&|,)(?!\w)/i.test(text));
  return repeats ? texts : question.options.map(o => o.text);
}

// Some scans repeat the entire choice list at the end of the prompt.
function prompt(question: ChoiceQuestion) {
  const lines = question.text.trimEnd().split(/\r?\n/);
  const start = lines.length - question.options.length;
  const repeated =
    start > 0 &&
    question.options.every(
      (o, i) =>
        o.text.trim() &&
        withoutLabel(lines[start + i] ?? '', o.label).trim() ===
          withoutLabel(o.text, o.label).trim()
    );
  return (repeated && lines.slice(0, start).join('\n').trimEnd()) || question.text;
}

// A matrix such as [1 0\n0 1] has its line breaks spelled out. In a program they are meant.
function broken(text: string) {
  return text.replace(/\$[^$]*\$|(?<=[^\s\\]\s*)\\n(?![a-z])/g, m => (m === '\\n' ? '\n' : m));
}

/** Drops what the scans added to a question, without touching what it says. */
export function tidy(question: Question): Question {
  const options = question.kind === 'choice' ? question.options : [];
  const all = [question.text, ...options.map(o => o.text)];
  const breaks = all.some(text => /["“”`]|printf|print\s*\(/.test(text))
    ? (text: string) => text
    : broken;
  if (question.kind === 'text') return { ...question, text: breaks(question.text) };
  const texts = unlabelled(question);
  return {
    ...question,
    text: breaks(prompt(question)),
    options: question.options.map((o, i) => ({
      ...o,
      label: bare(o.label),
      text: breaks(texts[i] ?? o.text),
    })),
    answers: question.answers.map(bare),
  };
}
