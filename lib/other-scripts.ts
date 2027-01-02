import { editDistance, understood, words, type Listing } from './catalog';

/**
 * The letters of Devanagari from अ to औ, from क to ह and from ा to ्, as the sounds below. Unicode
 * puts each letter at the same place in the blocks of Bengali, Gurmukhi, Gujarati, Odia, Tamil,
 * Telugu, Kannada and Malayalam. Sounds that share a letter in one of them are one sound here.
 */
const letters = [
  [0x05, 'a a i i u u r l e e e ai o o o au'],
  [0x15, 'k k k k nk s s s s n t t t t n t t t t n n p p p p n i r r l l l v s s s -'],
  [0x3e, 'a i i u u r r e e e ai o o o au -'],
] as const;
const sounds = new Map(
  letters.flatMap(([from, list]) =>
    list.split(' ').map((sound, i) => [from + i, sound === '-' ? '' : sound] as const)
  )
);
const indic = /[\u0900-\u0d7f]/;

/** How a word sounds, so that क्लाउड is "klaut" and cloud is "klout". */
function heard(word: string) {
  const spoken = indic.test(word)
    ? Array.from(word, (letter, i) => {
        const place = letter.charCodeAt(0) % 128;
        // The dot for a nasal sound is the whole "ng" at the end of a Bengali word.
        if (place === 1 || place === 2) return i === word.length - 1 ? 'nk' : 'n';
        return sounds.get(place) ?? '';
      }).join('')
    : word
        .replace(/gn$/, 'n')
        .replace(/[cg](?=[eiy])|ch|[jz]/g, 's')
        .replace(/x/g, 'ks')
        .replace(/[cgq]/g, 'k')
        .replace(/ph|[bf]/g, 'p')
        .replace(/d/g, 't')
        .replace(/w/g, 'v')
        .replace(/m/g, 'n')
        .replace(/y/g, 'i')
        .replace(/h/g, '');
  return spoken.replace(/(.)\1+/g, '$1');
}
const bare = (sound: string) => sound.replace(/(?!^)[aeiou]/g, '').replace(/^[eiou]/, 'a');

/** How far apart two words sound, or undefined when they are not the same word. */
function apart(typed: string, name: string, alone: boolean) {
  const key = bare(typed),
    most = Math.max(3, typed.length / 2);
  let fewest: number | undefined;
  // The ch of mechanics is a k.
  for (const way of [heard(name), heard(name.replaceAll('ch', 'k'))]) {
    const consonants = editDistance(key, bare(way), 1),
      all = editDistance(typed, way, 9);
    if (consonants > (alone || key.length < 3 ? 0 : 1) || all > most) continue;
    // Vowels are written in many ways.
    fewest = Math.min(fewest ?? Infinity, 2 * consonants + all / 2);
  }
  return fewest;
}

/** "cloud computing" for क्लाउड कंप्यूटिंग, in the words of the course that sounds most like it. */
export function inLatin(query: string, courses: Listing[]) {
  const typed = words(query).split(' '),
    strange = typed.filter(word => indic.test(word) && !understood(word)),
    sounds = strange.map(heard);
  if (!strange.length) return query;
  const seen = sounds.map(() => new Map<string, number | undefined>());
  let reading: string[] = [],
    fewest = Infinity;
  for (const { name } of courses) {
    const names = words(name)
      .split(' ')
      .filter(word => !indic.test(word));
    // "database" is two words in some names.
    names.push(...names.slice(1).map((word, i) => (names[i] ?? '') + word));
    let wrong = 0;
    const read = sounds.map((sound, i) => {
      let nearest = '',
        least = Infinity;
      for (const word of names) {
        const known = seen[i];
        if (!known?.has(word)) known?.set(word, apart(sound, word, sounds.length < 2));
        const found = known?.get(word) ?? Infinity;
        if (found < least) [nearest, least] = [word, found];
      }
      wrong += least;
      return nearest;
    });
    if (wrong < fewest) [reading, fewest] = [read, wrong];
  }
  return typed.map(word => reading[strange.indexOf(word)] ?? word).join(' ');
}
