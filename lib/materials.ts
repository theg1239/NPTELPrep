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
