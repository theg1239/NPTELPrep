// KaTeX writes MathML that no single browser draws in full. This rewrites the parts that some of
// them drop or misplace into markup that Chrome, Safari and Firefox all draw the same way.

// Chrome ignores mathvariant, which leaves ℝ as R and a bold vector as a plain letter. The letters
// also exist as characters of their own: capitals, then small letters, then digits.
const alphabets: Record<string, { letters: number; digits?: number; greek?: number }> = {
  bold: { letters: 0x1d400, digits: 0x1d7ce, greek: 0x1d6a8 },
  'bold-italic': { letters: 0x1d468, digits: 0x1d7ce, greek: 0x1d71c },
  script: { letters: 0x1d49c },
  fraktur: { letters: 0x1d504 },
  'double-struck': { letters: 0x1d538, digits: 0x1d7d8 },
  'sans-serif': { letters: 0x1d5a0, digits: 0x1d7e2 },
  'bold-sans-serif': { letters: 0x1d5d4, digits: 0x1d7ec, greek: 0x1d756 },
  monospace: { letters: 0x1d670, digits: 0x1d7f6 },
};
// These had a place in Unicode before the rest, so the run of letters has a gap there.
const older: Record<string, string> = {
  script: 'BℬEℰFℱHℋIℐLℒMℳRℛeℯgℊoℴ',
  fraktur: 'CℭHℌIℑRℜZℨ',
  'double-struck': 'CℂHℍNℕPℙQℚRℝZℤ',
};

function letter(char: string, style: string) {
  const alphabet = alphabets[style];
  if (!alphabet) return char;
  const { letters, digits, greek } = alphabet;
  const known = older[style]?.indexOf(char) ?? -1;
  if (known >= 0) return older[style]?.[known + 1] ?? char;
  const code = char.codePointAt(0) ?? 0;
  if (/[A-Z]/.test(char)) return String.fromCodePoint(letters + code - 0x41);
  if (/[a-z]/.test(char)) return String.fromCodePoint(letters + 26 + code - 0x61);
  if (digits && /[0-9]/.test(char)) return String.fromCodePoint(digits + code - 0x30);
  if (greek && /[Α-Ω]/.test(char)) return String.fromCodePoint(greek + code - 0x391);
  if (greek && char === '∇') return String.fromCodePoint(greek + 25);
  if (greek && /[α-ω]/.test(char)) return String.fromCodePoint(greek + 26 + code - 0x3b1);
  return char;
}

// Safari stacks an accent by the full height of its character, so one drawn high in its box floats
// far above the letter. These are drawn low in theirs, and dots need a gap or they touch the letter.
const gap = '<mspace depth="0.08em"></mspace>';
const accents: Record<string, string> = {
  '˙': `<mrow><mo lspace="0" rspace="0">.</mo>${gap}</mrow>`,
  '¨': `<mrow><mo lspace="0" rspace="0">..</mo>${gap}</mrow>`,
  '\u20d7': '<mo lspace="0" rspace="0" stretchy="false" mathsize="70%">→</mo>',
};

// No one character stretches into a bar over a whole term in every Safari, and in Chrome the bar
// under a phrase stops short of its end. The style sheet draws both as a border.
function bars(math: string, side: 'over' | 'under') {
  const tag = 'm' + side;
  const parts = math.split(
    new RegExp(`(<${tag}(?: [^>]*)?>|(?:<mo stretchy="true">‾</mo>)?</${tag}>)`)
  );
  const open: number[] = [];
  parts.forEach((part, index) => {
    if (part.startsWith('<' + tag)) open.push(index);
    else if (part.endsWith(`</${tag}>`)) {
      const start = open.pop();
      if (start === undefined || !part.includes('‾')) return;
      parts[start] = `<mrow class="${side}">`;
      parts[index] = '</mrow>';
    }
  });
  return parts.join('');
}

// The prime of a font for formulas is high and small already. Raised once more, as in A', it is a
// speck above the letter that comes next. After a fraction or another tall term it stays raised.
const tall = /<m(?:frac|table|sqrt|root|under|underover)\b/;
function primes(math: string) {
  const parts = math.split(
    /(<msup>|<msubsup>|(?:<mo[^>]*>′<\/mo>|<mrow>(?:<mo[^>]*>′<\/mo>)+<\/mrow>)?<\/(?:msup|msubsup)>)/
  );
  const open: number[] = [];
  parts.forEach((part, index) => {
    if (part === '<msup>' || part === '<msubsup>') open.push(index);
    else if (/<\/(?:msup|msubsup)>$/.test(part)) {
      const start = open.pop();
      if (start === undefined || !part.includes('′')) return;
      if (tall.test(parts.slice(start, index).join(''))) return;
      const below = parts[start] === '<msubsup>';
      const mark = part.replace(/<\/(?:msup|msubsup)>$/, '');
      parts[start] = below ? '<mrow><msub>' : '<mrow>';
      parts[index] = (below ? '</msub>' : '') + mark + '</mrow>';
    }
  });
  return parts.join('');
}

const functionName =
  /^(?:<m(?:sub|sup|subsup|under|underover)><mrow>)?<mi[^>]*>[^<]+<\/mi><mo>\u2061<\/mo>/;
const setsOwnSpace = /^(?:<mrow>)*<m(?:o|space)\b|^<mtext>\s/;

// Browsers run cos and min into what stands beside them. TeX leaves a thin space there, though not
// before a bracket.
function spaceNames(math: string) {
  const parts = math.split(/(?=<)/);
  const open: { tag: string; at: number; last?: 'name' | 'term' | undefined }[] = [];
  return parts
    .map((part, at) => {
      const tag = /^<(\w+)/.exec(part)?.[1];
      const parent = open.at(-1);
      if (tag) {
        open.push({ tag, at });
        if (parent?.tag !== 'mrow' || !parent.last) return part;
        const next = parts.slice(at, at + 8).join('');
        const apart = parent.last === 'name' ? !setsOwnSpace.test(next) : functionName.test(next);
        return apart ? '<mspace width="0.1667em"></mspace>' + part : part;
      }
      const closed = open.pop();
      const row = open.at(-1);
      if (!closed || !row) return part;
      const drawn = parts.slice(closed.at, at).join('');
      if (closed.tag === 'mo')
        row.last = drawn.endsWith('\u2061') ? 'name' : /[)\]]$/.test(drawn) ? 'term' : undefined;
      else if (/^<(?:mspace|mtext>\s)/.test(drawn)) row.last = undefined;
      else row.last = closed.tag !== 'mi' && functionName.test(drawn) ? 'name' : 'term';
      return part;
    })
    .join('');
}

export function portable(math: string) {
  return (
    primes(bars(bars(spaceNames(math), 'over'), 'under'))
      .replace(
        /<(m[ion]|mtext) mathvariant="([\w-]+)">([^<]+)</g,
        (whole, tag: string, style: string, text: string) => {
          const styled = text.replace(/&[^;]+;|./gu, part =>
            part.length > 1 ? part : letter(part, style)
          );
          return styled === text ? whole : `<${tag}>${styled}<`;
        }
      )
      .replace(
        /<mo(?: stretchy="true")?>([˙¨\u20d7])<\/mo>(?=<\/mover>)/g,
        (whole, accent: string) => accents[accent] ?? whole
      )
      // Safari spaces a sign alone in a power as in a sum, so m^*(E) looked like a product. Every
      // browser does so in 2−, where the sign has nothing after it. An identifier gets no space.
      .replace(/<mo>([^<]+)<\/mo>(?=(?:<\/mrow>)?<\/m(?:sub|sup|subsup)>)/g, '<mi>$1</mi>')
      // A bar around a term is the character for "divides", which Chrome and Safari space as a
      // relation: | z | ². KaTeX gives only the bars that do relate two terms no attributes. For the
      // same reason Chrome leaves the bars of a determinant as short as a letter.
      .replace(/<mo stretchy="false">([∣∥])<\/mo>/g, '<mi>$1</mi>')
      .replace(/<mo fence="true">([∣∥])<\/mo>/g, '<mo fence="true" stretchy="true">$1</mo>')
      .replace(/<mo ([^>]+)>([∣∥])<\/mo>/g, '<mo lspace="0" rspace="0" $1>$2</mo>')
      // Firefox puts a thin space on both sides of what is marked as upright: n /2 and | x |. Only
      // letters, ∂ and ∇ would slant without the mark.
      .replace(/<mi mathvariant="normal">(&[^;]+;|[^\p{L}∂∇])<\/mi>/gu, '<mi>$1</mi>')
      // Two signs in a row, as in R >> r, are one operator.
      .replace(
        /<mo>(&[lg]t;)<\/mo><mo>\1<\/mo>/g,
        '<mo lspace="0.2778em" rspace="0.2778em">$1$1</mo>'
      )
      .replace(
        /<mo[^>]*>:<\/mo>(?:<mspace[^>]*><\/mspace>)?<mo>=<\/mo>/g,
        '<mo lspace="0.2778em" rspace="0.2778em">:=</mo>'
      )
      // Letters and operators hold text only. Anything stacked inside one is drawn flat.
      .replace(/<m[io](?: [^>]*)?>(?=<m)/g, '<mrow>')
      .replace(/(?<=<\/\w+>)<\/m[io]>/g, '</mrow>')
  );
}
