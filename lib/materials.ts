import { slips, words } from './catalog';
import type { Material } from './course-data';

export function videoId(url: string) {
  return url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/
  )?.[1];
}

export function videoEmbed(url: string) {
  const id = videoId(url);
  return id ? 'https://www.youtube.com/embed/' + id : url;
}

export function languageLabel(language: string) {
  const clean = language.trim();
  if (!clean) return '';
  if (/^english-verified$/i.test(clean)) return 'English';
  if (/^english-unverified$/i.test(clean)) return 'English (unverified)';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function filterMaterials(
  materials: Material[],
  search: string,
  filter: string,
  bookmarks: string[]
) {
  const query = search.toLowerCase();
  return materials.filter(material => {
    if (!material.title.toLowerCase().includes(query) && !material.type.includes(query))
      return false;
    if (filter === 'bookmarked') return bookmarks.includes(material.id);
    if (filter === 'videos') return material.type === 'video';
    if (filter === 'documents') return material.type === 'transcript' || material.type === 'book';
    return true;
  });
}

function idNumber(m: Material) {
  return m.id.match(/^(?:lecture|transcript|audio)-(\d+)$/)?.[1];
}
function titleNumber(m: Material) {
  return m.title.match(/^(?:Lecture|Lec\.?)\s*[-:]?\s*0*(\d+)(?:\b|_)/i)?.[1];
}
function normalizedTitle(title: string) {
  return title
    .replace(/\s*-\s*Transcript$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([?,:])/g, '$1')
    .trim()
    .toLowerCase();
}
export function lectureNumber(m: Material) {
  return titleNumber(m) ?? idNumber(m);
}
function bareTitle(title: string) {
  const base = title
    .replace(/\s*-\s*Transcript$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([?,:])/g, '$1')
    .trim();
  const stripped = base
    .replace(/^(?:Lecture|Lec\.?)\s*[-:]?\s*\d+\s*(?:(?:[:\-–—_|.]+\s*)+|\s+(?=[A-Za-z]))\s*/i, '')
    .replace(/^L\s*\d+\s*[:\-–—]\s*/i, '')
    .trim();
  if (stripped && !/^(?:\d+|new|old|part\s*\w+|\(?contd\.?\)?|[a-z]|\(.*\))$/i.test(stripped))
    return stripped;
  return base || title;
}
export function materialTitle(m: Material) {
  if (m.type === 'book' && /^course book$/i.test(m.title)) return 'Course book';
  return bareTitle(m.title) || m.type;
}
type VideoMaterial = Extract<Material, { type: 'video' }>;
type LinkMaterial = Exclude<Material, { type: 'video' }>;

export function lectures(materials: Material[]) {
  const byId = (a: Material, b: Material) =>
    Number(idNumber(a) ?? Infinity) - Number(idNumber(b) ?? Infinity);
  const videos = materials.filter((m): m is VideoMaterial => m.type === 'video').sort(byId);
  const transcripts = materials
    .filter((m): m is LinkMaterial => m.type === 'transcript')
    .sort(byId);
  const paired = new Map<string, LinkMaterial>();
  const usedVideos = new Set<string>();
  const usedTranscripts = new Set<string>();
  const videosByTitle = new Map<string, VideoMaterial[]>();
  for (const video of videos) {
    const key = normalizedTitle(video.title);
    if (!key) continue;
    const list = videosByTitle.get(key);
    if (list) list.push(video);
    else videosByTitle.set(key, [video]);
  }
  for (const transcript of transcripts) {
    const key = normalizedTitle(transcript.title);
    const pool = key ? videosByTitle.get(key) : undefined;
    if (!pool?.length) continue;
    const tid = idNumber(transcript);
    const match =
      (tid ? pool.find(v => !usedVideos.has(v.id) && idNumber(v) === tid) : undefined) ??
      pool.find(v => !usedVideos.has(v.id));
    if (!match) continue;
    paired.set(match.id, transcript);
    usedVideos.add(match.id);
    usedTranscripts.add(transcript.id);
  }
  const restVideos = videos.filter(v => !usedVideos.has(v.id));
  const restTranscripts = transcripts.filter(t => !usedTranscripts.has(t.id));
  if (restVideos.length && restTranscripts.length) {
    const vCounts = new Map<string, number>();
    const tCounts = new Map<string, number>();
    for (const v of restVideos) {
      const n = lectureNumber(v);
      if (n) vCounts.set(n, (vCounts.get(n) ?? 0) + 1);
    }
    for (const t of restTranscripts) {
      const n = lectureNumber(t);
      if (n) tCounts.set(n, (tCounts.get(n) ?? 0) + 1);
    }
    for (const transcript of restTranscripts) {
      const n = lectureNumber(transcript);
      if (!n || vCounts.get(n) !== 1 || tCounts.get(n) !== 1) continue;
      const match = restVideos.find(v => !usedVideos.has(v.id) && lectureNumber(v) === n);
      if (!match) continue;
      const rest = normalizedTitle(transcript.title)
        .replace(/^(?:lecture|lec\.?|transcript)\s*[-:]?\s*\d+\s*[:\-–—.]?\s*/i, '')
        .replace(/\s+transcript$/i, '')
        .trim();
      if (!rest || normalizedTitle(match.title).includes(rest)) {
        paired.set(match.id, transcript);
        usedVideos.add(match.id);
        usedTranscripts.add(transcript.id);
      }
    }
  }
  const videoTitleNumbers = videos.map(titleNumber);
  const useTitleNumbers =
    videos.length > 0 &&
    videoTitleNumbers.every(n => n !== undefined) &&
    new Set(videoTitleNumbers).size === videos.length;
  return materials
    .filter(m => !usedTranscripts.has(m.id))
    .map(m => ({
      item: m,
      title: materialTitle(m),
      number:
        m.type === 'book'
          ? undefined
          : useTitleNumbers
            ? (titleNumber(m) ?? idNumber(m))
            : (idNumber(m) ?? titleNumber(m)),
      transcript: m.type === 'video' ? paired.get(m.id) : undefined,
    }))
    .sort(
      (a, b) =>
        Number(b.item.type === 'book') - Number(a.item.type === 'book') ||
        Number(a.number ?? Infinity) - Number(b.number ?? Infinity) ||
        Number(a.item.type === 'audio') - Number(b.item.type === 'audio')
    );
}
type LectureRow = ReturnType<typeof lectures>[number];

function queryTerms(query: string) {
  return words(query)
    .split(' ')
    .flatMap(term => {
      const short = term.match(/^(?:lec|l)0*(\d+)$/);
      if (short?.[1]) return ['lecture', short[1]];
      return term ? [term] : [];
    });
}

function rowTokens(row: LectureRow, item: Material, documents: boolean) {
  const label = row.number ? 'Lecture ' + row.number : '';
  const links = documents
    ? item.type === 'video'
      ? []
      : item.links
    : [...(item.type === 'video' ? [] : item.links), ...(row.transcript?.links ?? [])];
  const languages = links.map(link => languageLabel(link.language));
  const raw = [
    row.title,
    label,
    item.type,
    documents ? '' : (row.transcript?.type ?? ''),
    ...languages,
  ]
    .filter(Boolean)
    .join(' ');
  const plain = words(raw);
  const joined = /['’]/.test(row.title) ? words(row.title.replace(/['’]/g, '')) : '';
  const tokens = (joined ? plain + ' ' + joined : plain).split(' ').filter(Boolean);
  return { raw: raw.toLowerCase(), tokens };
}

function termMatches(term: string, tokens: string[], number: string | undefined, fuzzy: boolean) {
  if (/^\d+$/.test(term)) {
    const stripped = term.replace(/^0+(?=\d)/, '');
    if (stripped !== term) return number === stripped || tokens.includes(stripped);
    return number === term || tokens.some(t => t.startsWith(term));
  }
  if (tokens.some(t => t.includes(term))) return true;
  if (!fuzzy || term.length < 4) return false;
  return tokens.some(t => slips(term, t) !== undefined);
}

export function lectureMaterial(row: LectureRow, query: string, documents: boolean, fuzzy = false) {
  const item = documents && row.transcript ? row.transcript : row.item;
  if (documents && item.type !== 'book' && item.type !== 'transcript') return;
  const trimmed = query.trim();
  if (!trimmed) return item;
  const terms = queryTerms(trimmed);
  const { raw, tokens } = rowTokens(row, item, documents);
  if (!terms.length) return raw.includes(trimmed.toLowerCase()) ? item : undefined;
  if (terms.every(term => termMatches(term, tokens, row.number, fuzzy))) return item;
}

export function searchLectures(rows: LectureRow[], query: string, documents: boolean) {
  const pick = (fuzzy: boolean) =>
    rows.flatMap(row => {
      const doc = lectureMaterial(row, query, documents, fuzzy);
      return doc ? [{ row, doc }] : [];
    });
  const exact = pick(false);
  return exact.length || !query.trim() ? exact : pick(true);
}

/** Some courses give many lectures the same title, so those also get their number. */
export function taskSources(weeks: number[], materials: Material[]) {
  const rows = lectures(materials),
    seen = new Set<string>(),
    repeated = new Set<string>();
  for (const { title } of rows) (seen.has(title) ? repeated : seen).add(title);
  return [
    ...weeks.map(week => ({ id: 'week-' + week, title: 'Week ' + week + ' questions' })),
    ...rows.map(({ item, title, number }) => {
      const audio = item.type === 'audio';
      return {
        id: item.id,
        title:
          audio && number
            ? 'Lecture ' + number + ' audio: ' + title
            : audio
              ? title + ' (audio)'
              : number && repeated.has(title)
                ? 'Lecture ' + number + ': ' + title
                : title,
      };
    }),
  ];
}

/**
 * The ID of what a task was made for, or of the lecture watched last. A new list of lectures can
 * give the ID to another one, which the title tells apart.
 */
export function taskMaterial(
  { materialId, title }: { materialId: string; title: string },
  sources: { id: string; title: string }[]
) {
  const key = (text: string) => bareTitle(text).toLowerCase(),
    own = sources.find(source => source.id === materialId);
  if (!materialId || (own && key(own.title) === key(title))) return own?.id;
  const [named, another] = sources.filter(source => key(source.title) === key(title));
  return named && !another ? named.id : own?.id;
}
