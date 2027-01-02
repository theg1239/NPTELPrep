import { instituteName, many, nameKey, teacherCredit, type Listing } from './catalog';

/** The courses that share their name with another one. */
export function sharedNames(courses: Listing[]) {
  return [...Map.groupBy(courses, c => nameKey(c.name)).values()]
    .filter(group => group.length > 1)
    .flat();
}

/** The other courses of the same name. */
export function namesakes(course: Listing, courses: Listing[]) {
  const key = nameKey(course.name);
  return courses.filter(c => c.code !== course.code && nameKey(c.name) === key);
}

type Teacher = { title: string; name: string; parts: string[] };

function teachers({ professor }: Listing): Teacher[] {
  return teacherCredit(professor ?? '')
    .split(/\s*,\s*/)
    .filter(Boolean)
    .map(credit => {
      const [, title = '', name = ''] = /^(?:(Prof|Dr)\b\.?\s*)?(.*)$/.exec(credit) ?? [];
      return { title: title && title + '. ', name, parts: name.split(/[\s.]+/).filter(Boolean) };
    });
}

/** NPTEL writes one teacher as "S. Chakraborty" and "Suman Chakraborty", or "T V Prabhakar" and "Prabhakar T V". */
function samePerson(a: Teacher, b: Teacher) {
  const [few, more] = a.parts.length < b.parts.length ? [a, b] : [b, a],
    left = more.parts.map(part => part.toLowerCase()),
    unmatched = few.parts
      .map(part => part.toLowerCase())
      .filter(part => {
        const at = part.length > 1 ? left.indexOf(part) : -1;
        return at < 0 || !left.splice(at, 1).length;
      });
  // Two people can have the same initials, so one whole name has to be the same.
  return (
    unmatched.length < few.parts.length &&
    unmatched.every(part => {
      const at = left.findIndex(
        other => (part.length === 1 || other.length === 1) && other.charAt(0) === part.charAt(0)
      );
      return at >= 0 && left.splice(at, 1).length > 0;
    })
  );
}

/** "Prof. Sarangi" for Prof. Smruti Ranjan Sarangi, or the whole name when another has that surname. */
function teacherLabel(own: Teacher[], others: Teacher[]) {
  const teacher = own.find(t => !others.some(other => samePerson(t, other)));
  if (!teacher) return '';
  const words = teacher.parts.filter(part => part.length > 1),
    last = words.at(-1);
  if (!teacher.title || !last || others.some(({ parts }) => parts.includes(last)))
    return teacher.title + teacher.name;
  // After initials comes the whole surname, as in "S. C. Dutta Roy".
  return teacher.title + (teacher.parts[0]?.length === 1 ? words.join(' ') : last);
}

/** A longer institute, such as Chennai Mathematical Institute, leaves no room in a title. */
const room = 20;

/** What tells a course from the others of its name. Either part can be empty. */
export type Apart = {
  /** The institute, as students add it to a search themselves, or else the teacher. */
  who: string;
  /** Such as "60 lectures", when a teacher recorded the course again. Its credit does not say it. */
  again: string;
};

/** The shortest thing that tells a course from the others of its name. */
export function apart(course: Listing, others: Listing[]): Apart {
  const own = teachers(course),
    institute = instituteName(course.institute);
  const [reruns = [], rivals = []] = [true, false].map(rerun =>
    others.filter(o => {
      const theirs = teachers(o);
      return (
        rerun === (own.length > 0 && own.every(t => theirs.some(other => samePerson(t, other))))
      );
    })
  );
  const alone = rivals.every(o => instituteName(o.institute) !== institute) ? institute : '',
    who = !rivals.length
      ? ''
      : (alone.length <= room && alone) || teacherLabel(own, rivals.flatMap(teachers)) || alone,
    told = course.videoCount && reruns.every(o => o.videoCount !== course.videoCount);
  return { who, again: reruns.length && told ? many(course.videoCount, 'lecture') : '' };
}
