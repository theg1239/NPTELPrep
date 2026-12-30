import type { Listing } from './catalog';
import { subjectOf, subjects } from './subjects';

const aliases = new Map([
  ['IIITB', 'IIIT Bangalore'],
  ['NLSIU', 'National Law School of India University'],
  ['IIT(BHU) Varanasi', 'IIT (BHU) Varanasi'],
  ['IIT Bhubaneshwar', 'IIT Bhubaneswar'],
  ['IIT-ISM', 'IIT-ISM Dhanbad'],
  ['Homi Bhabha National Institute (HBNI)', 'Homi Bhabha National Institute'],
  ['Visva Bharati University', 'Visva Bharati University, Santiniketan'],
]);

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

export function institutes(courses: Listing[]) {
  const groups = new Map<string, Institute>();
  const conflicts = new Set<string>();
  for (const course of courses) {
    const credit = course.institute?.trim();
    if (!credit || shared.has(credit) || /[&·/]/.test(credit)) continue;
    const name = aliases.get(credit) ?? credit;
    const slug = slugify(name);
    if (!slug) continue;
    const group = groups.get(slug);
    if (!group) groups.set(slug, { name, path: '/institutes/' + slug, courses: [course] });
    else if (group.name === name) group.courses.push(course);
    else conflicts.add(slug);
  }
  for (const slug of conflicts) groups.delete(slug);
  return groups;
}

export function bySubject(courses: Listing[]) {
  return [...Map.groupBy(courses, c => subjectOf(c.code))]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([key, rows]) => ({
      id: 'subject-' + (key ?? 'other'),
      title: key ? subjects[key].title : 'Other courses',
      rows,
    }));
}
