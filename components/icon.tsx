import { subjects, type Subject } from '@/lib/subjects';
declare const __ICONS__: string;
export type IconName =
  | 'weeks'
  | 'list'
  | 'cards'
  | 'read'
  | 'redo'
  | 'bookmark'
  | 'flag'
  | 'speak'
  | 'calendar'
  | 'chat'
  | 'like'
  | 'edit'
  | 'bin'
  | 'play'
  | 'doc';
export function Icon({ name, color = '' }: { name: IconName; color?: string }) {
  return (
    <svg aria-hidden="true" className={'ic ' + color} viewBox="0 0 48 48">
      <use href={__ICONS__ + '#' + name} />
    </svg>
  );
}
export function Tile({ id }: { id: Subject | undefined }) {
  return id ? (
    <svg aria-hidden="true" className={'tile ' + subjects[id].color} viewBox="0 0 48 48">
      <use href={__ICONS__ + '#s' + id} />
    </svg>
  ) : null;
}
const paths = {
  yes: 'M8 26l11 11L40 13',
  no: 'M12 12l24 24M36 12 12 36',
  back: 'M30 9 15 24l15 15',
  down: 'm10 18 14 14 14-14',
  find: 'M21 35a14 14 0 1 0 0-28 14 14 0 0 0 0 28ZM31 31l11 11',
};
export function Mark({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path strokeWidth={name === 'yes' || name === 'no' ? 7 : 6} d={paths[name]} />
    </svg>
  );
}
