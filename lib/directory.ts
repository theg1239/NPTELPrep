import { clean, instituteName, teacherCredit, type Listing } from './catalog';
import { subjectOf, subjects, type Subject } from './subjects';

/** Fewer courses than this is too short a list for a page of its own. */
export const enough = 3;

// These catalog credits combine institutions without a consistent separator.
const shared = new Set([
  'IIT Kanpur IIT Guwahati',
  'RUAS IISc',
  'IIT Kharagpur and IIPE',
  'NCL Pune, IISER Pune',
  'Andhra University IIT Madras',
  'PSG Tech., Coimbatore MBCET, Trivandrum SRM IST',
  'IBM and IITM',
  'IIT Guwahati KLE Technological University',
  'IIT Indore, IIT Gandhi nagar',
  'IISc Bangalore RV University',
  'Netaji Subhas University of Technology and IIT Jammu',
  'Nimhans Bangalore IISc',
  'IITK, University of Tokyo',
  'Gautam Buddha University and IIT Madras',
  'IIT Palakkad Careerbolt',
  'IIT Madras,IIT Hyderabad',
  'Multi-Institute',
  'EM Strasbourg Business School (University of Strasbourg) and IITM',
  'IIT Hyderabad and Anna University',
  'IIT Roorkee XLRI Jamshedpur',
  'IIT Bombay-Wipro 3D',
  'IIT Madras IIT Guwahati',
  'Bhabha Atomic Research Centre(BARC)-IIT Bombay',
  'IIT Gandhinagar IISc Bangalore',
  'CDSA THSTI DBT',
  'NCF IISER Mohali SACON IISER Pune NCF IISER Tirupati IISc',
  'IIIT Bangalore Azim Premji University IISc Bangalore',
]);

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export type Institute = { name: string; path: string; courses: Listing[] };

function byQuestionsAndPopularity(a: Listing, b: Listing) {
  return (
    Number(!a.questionCount) - Number(!b.questionCount) ||
    b.popularity - a.popularity ||
    a.code.localeCompare(b.code)
  );
}

export function institutes(courses: Listing[]) {
  const groups = new Map<string, Institute>();
  const conflicts = new Set<string>();
  for (const course of courses) {
    const credit = course.institute?.trim();
    if (!credit || shared.has(credit) || /[&·/]/.test(credit)) continue;
    const name = instituteName(credit);
    const slug = slugify(name);
    if (!slug) continue;
    const group = groups.get(slug);
    if (!group) groups.set(slug, { name, path: '/institutes/' + slug, courses: [course] });
    else if (group.name === name) group.courses.push(course);
    else conflicts.add(slug);
  }
  for (const [slug, group] of groups) {
    if (group.courses.length < enough || conflicts.has(slug)) groups.delete(slug);
    else group.courses.sort(byQuestionsAndPopularity);
  }
  return groups;
}

export function bySubject<T>(rows: T[], subject: (row: T) => Subject | undefined) {
  return [...Map.groupBy(rows, subject)]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([key, rows]) => ({
      id: 'subject-' + (key ?? 'other'),
      name: key ? subjects[key].name : 'Other courses',
      title: key ? subjects[key].title : 'Other courses',
      rows,
    }));
}

export type Professor = { name: string; path: string; institute: Institute; courses: Listing[] };

export function instructors(credit: string | null) {
  if (!credit) return [];
  const title = /^(?:Prof|Dr)\b\s*\.?\s*/i;
  const names = teacherCredit(credit).split(/\s*,\s*/);
  if (names.length > 1 && !names.every(n => title.test(n))) return [];
  return names
    .map(raw => ({
      titled: title.test(raw),
      name: raw.replace(title, '').replace(/\.\s*/g, ' ').trim().replace(/\s+/g, ' '),
    }))
    .filter(
      ({ titled, name }) =>
        /^[a-z]+(?:'[a-z]+)?(?: [a-z]+(?:'[a-z]+)?)*$/i.test(name) &&
        (name.includes(' ') ? /[a-z]{2}/i.test(name) : titled && name.length >= 4) &&
        !/\b(and|others?|faculty|multifaculty|prof|dr|team|staff)\b/i.test(name)
    )
    .map(({ name }) => name);
}

/** The names and the initials of a person: "GK Rao", "G K Rao" and "Rao G K" are one. */
function nameParts(name: string) {
  const parts = name.split(' ').flatMap(w => (/^[A-Z]{2,3}$/.test(w) ? [...w] : [w]));
  const names = parts.filter(w => w.length > 1);
  return {
    // "Raghu Nandan" is also written Raghunandan.
    names: names.join('').toLowerCase(),
    initials: parts
      .filter(w => w.length === 1)
      .sort()
      .join('')
      .toLowerCase(),
    full: names.length > 1,
  };
}

/** One key for each teacher of an institute, however their name is written. */
function teacherKeys(courses: Listing[]) {
  const middles = new Map<string, Set<string>>();
  for (const name of courses.flatMap(c => instructors(c.professor))) {
    const { names, initials, full } = nameParts(name);
    if (!full || !initials) continue;
    const known = middles.get(names);
    if (known) known.add(initials);
    else middles.set(names, new Set([initials]));
  }
  // Aditya Jagannatham is Aditya K Jagannatham, unless there is an Aditya R as well.
  return (name: string) => {
    const { names, initials, full } = nameParts(name);
    return full && (middles.get(names)?.size ?? 0) < 2 ? names : names + ' ' + initials;
  };
}

export function professors(groups: Map<string, Institute>) {
  const pages = new Map<string, Professor>();
  const conflicts = new Set<string>();
  for (const [instituteSlug, institute] of groups) {
    const keyOf = teacherKeys(institute.courses);
    const teachers = new Map<string, { names: string[]; courses: Listing[]; repeated: boolean }>();
    for (const course of institute.courses) {
      for (const name of instructors(course.professor)) {
        const key = keyOf(name),
          teacher = teachers.get(key);
        if (!teacher) teachers.set(key, { names: [name], courses: [course], repeated: false });
        else if (teacher.courses.at(-1)?.code === course.code) teacher.repeated = true;
        else {
          teacher.names.push(name);
          teacher.courses.push(course);
        }
      }
    }
    for (const { names, courses, repeated } of teachers.values()) {
      if (courses.length < enough || repeated) continue;
      const times = (name: string) => names.filter(n => n === name).length;
      const [name = ''] = names.toSorted((a, b) => times(b) - times(a) || b.length - a.length);
      const slug = slugify(name) + '-' + instituteSlug;
      if (pages.has(slug)) conflicts.add(slug);
      pages.set(slug, {
        name,
        institute,
        path: '/professors/' + slug,
        courses: courses.sort(byQuestionsAndPopularity),
      });
    }
  }
  for (const slug of conflicts) pages.delete(slug);
  return pages;
}

/**
 * The pages whose list of courses is on another page too, each with the address of that page. Two
 * teachers can share all their courses, and an institute can have one teacher. Search engines are
 * given the first teacher's page.
 */
export function sameLists(groups: Map<string, Institute>) {
  const first = new Map<string, string>(),
    copies = new Map<string, string>();
  for (const { path, courses } of [...professors(groups).values(), ...groups.values()]) {
    const list = courses.map(c => c.code).join(),
      kept = first.get(list);
    if (kept) copies.set(path, kept);
    else first.set(list, path);
  }
  return copies;
}

export function courseLinks(course: Listing, courses: Listing[]) {
  const groups = institutes(courses);
  const belongs = (group: { courses: Listing[] }) =>
    group.courses.some(c => c.code === course.code);
  const institute = [...groups.values()].find(belongs);
  const teachers = institute ? [...professors(groups).values()].filter(belongs) : [];
  return { institute, teachers };
}

function titleWords(name: string) {
  return new Set(
    clean(name)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(
        word =>
          word.length > 1 &&
          !/^(and|of|to|the|in|for|an|on|with|its|their|introduction|course|part|ii|iii)$/.test(
            word
          )
      )
  );
}

/** All the courses of the same name, whatever their subject, and then the closest of the subject. */
export function relatedCourses(course: Listing, courses: Listing[], namesakes: Listing[]) {
  const subject = subjectOf(course.code),
    words = titleWords(course.name),
    taken = new Set([course.code, ...namesakes.map(c => c.code)]);
  const close = courses
    .filter(c => subject && !taken.has(c.code) && subjectOf(c.code) === subject)
    .map(c => ({ c, shared: [...titleWords(c.name)].filter(word => words.has(word)).length }))
    .sort(
      (a, b) =>
        b.shared - a.shared || b.c.popularity - a.c.popularity || a.c.code.localeCompare(b.c.code)
    )
    .slice(0, Math.max(0, 3 - namesakes.length))
    .map(row => row.c);
  return [...namesakes.toSorted(byQuestionsAndPopularity), ...close];
}
