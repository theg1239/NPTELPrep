import type { ChoiceQuestion } from './course-data';

type Option = ChoiceQuestion['options'][number];

const every =
  /^(?:all|both|any|any or all)(?: of)?(?: the)? (?:above|these)(?: (?:options|statements|answers|choices))?(?: are (?:correct|true|right))?[\s.]*$/i;
const quote = `["'‘’“”(]*`,
  letter = `${quote}[a-l]["'‘’“”).]*`,
  kind = '(?:(?:options?|statements?) +)?';
const letters = new RegExp(
  `^(?:(?:only|both|all|either) +)?(?:the +)?${kind}${letter}` +
    `(?: *(?:, *(?:and|&|or)?|and|&|or) *${kind}${letter})+` +
    `(?: *(?:only|both))?(?: +(?:are|is) +(?:both +)?(?:correct|true|right))?[\\s.]*$`,
  'i'
);
const joining =
  /\b(?:only|both|all|either|the|options?|statements?|and|or|are|is|correct|true|right)\b/gi;
/** "Only A", "None of these" and "Statement B is false" say nothing by themselves. */
const empty = new RegExp(
  `^(?:none|neither)\\b|\\bstatements? *[-–]? *${quote}[a-l]\\b|^(?:only +)?${letter}(?: +only)?[\\s.]*$`,
  'i'
);
const bare = new RegExp(`^${letter}[\\s.]*$`, 'i');

function says({ text }: Option) {
  return ![every, letters, empty].some(pattern => pattern.test(text.trim()));
}

/**
 * The options that "Both a and b" or "All of the above" stands for. There are none when the letters
 * may belong to statements in the question instead.
 */
export function namedOptions({ options }: Pick<ChoiceQuestion, 'options'>, option: Option) {
  const text = option.text.trim();
  if (every.test(text)) {
    const before = options.slice(0, options.indexOf(option));
    // Beside "an" and "the", "a" is a word and not the name of an option.
    const above = before.some(says) ? before.filter(o => says(o) || bare.test(o.text.trim())) : [];
    return above.length === 2 || (above.length > 2 && !/^both/i.test(text)) ? above : [];
  }
  if (!letters.test(text)) return [];
  const names: string[] = text.replace(joining, ' ').toLowerCase().match(/[a-l]/g) ?? [];
  const named = options.filter(o => names.includes(o.label.replace(/[^a-z]/gi, '').toLowerCase()));
  return named.length === new Set(names).size && named.every(says) ? named : [];
}
