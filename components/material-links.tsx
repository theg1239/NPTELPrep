import type { Material } from '@/lib/course-data';
import { Download } from 'lucide-react';
import { videoEmbed } from '@/lib/materials';

export default function MaterialLinks({ material }: { material: Material }) {
  const links = material.type === 'video' ? [{ url: material.url, language: '' }] : material.links;
  const embed = material.type === 'video' && videoEmbed(material.url);
  return (
    <div className="mt-4 grid gap-3 rounded-lg bg-gray-900/50 p-4">
      {embed && (
        <iframe
          title={material.title}
          src={embed}
          className="aspect-video w-full rounded-md"
          allowFullScreen
        />
      )}
      {links.length === 0 && <p className="text-gray-300">No links available.</p>}
      {links.map(({ language, url }, i) => (
        <a
          key={i}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center rounded-lg bg-blue-600 p-3 text-white hover:bg-blue-700"
        >
          <Download className="mr-2 h-4 w-4" /> Open {material.type}{' '}
          {language && '(' + language + ')'}
        </a>
      ))}
    </div>
  );
}
