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

export function lectureNumber(m: Material) {
  return (
    m.title.match(/^Lecture\s*0*(\d+)/i)?.[1] ??
    m.id.match(/^(?:lecture|transcript|audio)-(\d+)$/)?.[1]
  );
}
export function materialTitle(m: Material) {
  if (m.type === 'book' && /^course book$/i.test(m.title)) return 'Course book';
  return (
    m.title
      .replace(/^Lecture\s*\d+\s*:\s*/i, '')
      .replace(/\s*-\s*Transcript$/i, '')
      .replace(/\s+/g, ' ')
      .replace(/\s+([?,:])/g, '$1')
      .trim() ||
    m.title ||
    m.type
  );
}
export function lectures(materials: Material[]) {
  const transcripts = new Map(
    materials
      .filter((m): m is Exclude<Material, { type: 'video' }> => m.type === 'transcript')
      .map(m => [lectureNumber(m), m])
  );
  const used = new Set<string>();
  const rows = materials.map(m => {
    const number = lectureNumber(m);
    const transcript = m.type === 'video' && number ? transcripts.get(number) : undefined;
    if (transcript) used.add(transcript.id);
    return { item: m, title: materialTitle(m), number, transcript };
  });
  return rows
    .filter(row => !used.has(row.item.id))
    .sort(
      (a, b) =>
        Number(b.item.type === 'book') - Number(a.item.type === 'book') ||
        Number(a.number ?? Infinity) - Number(b.number ?? Infinity)
    );
}
export function lectureMaterial(
  row: ReturnType<typeof lectures>[number],
  query: string,
  documents: boolean
) {
  const item = documents && row.transcript ? row.transcript : row.item;
  if (documents && item.type !== 'book' && item.type !== 'transcript') return;
  const label = row.number ? 'Lecture ' + row.number : '';
  const fields = [row.title, label, item.type, row.transcript?.type];
  if (fields.join(' ').toLowerCase().includes(query.trim().toLowerCase())) return item;
}

export function taskSources(weeks: number[], materials: Material[]) {
  return [
    ...weeks.map(week => ({ id: 'week-' + week, title: 'Week ' + week + ' questions' })),
    ...lectures(materials).map(row => ({ id: row.item.id, title: row.title })),
  ];
}
