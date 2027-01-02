import type {
  Catalog,
  CourseDocument,
  CourseSummary,
  Figure,
  Former,
  Material,
  Question,
  Run,
  Semester,
  TypedAnswer,
  Updated,
} from './course-data';

export function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function isCourseCode(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9]{9}$/.test(value);
}

export function isFigureKey(value: unknown): value is string {
  return typeof value === 'string' && /^figures\/[a-f0-9]{64}\.webp$/.test(value);
}

/** An ISO day, such as "2027-01-18". */
export function isDay(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function figure(value: unknown): value is Figure {
  return (
    record(value) &&
    isFigureKey(value['key']) &&
    nonempty(value['alt']) &&
    count(value['width']) &&
    value['width'] > 0 &&
    count(value['height']) &&
    value['height'] > 0
  );
}

function answer(value: unknown): value is TypedAnswer {
  if (!record(value)) return false;
  switch (value['type']) {
    case 'number':
      return Number.isFinite(value['value']);
    case 'text':
      return nonempty(value['value']);
    case 'range':
      return (
        typeof value['min'] === 'number' &&
        Number.isFinite(value['min']) &&
        typeof value['max'] === 'number' &&
        Number.isFinite(value['max']) &&
        value['min'] <= value['max']
      );
    default:
      return false;
  }
}

function question(value: unknown): value is Question {
  if (!record(value) || !count(value['number']) || typeof value['text'] !== 'string') return false;
  const figures = value['figures'];
  if (figures !== undefined && (!Array.isArray(figures) || !figures.every(figure))) return false;
  if (!value['text'].trim() && !(Array.isArray(figures) && figures.length)) return false;
  if (value['note'] !== undefined && !nonempty(value['note'])) return false;
  const answers = value['answers'];
  if (!Array.isArray(answers) || !answers.length) return false;
  if (value['kind'] === 'text') return answers.every(answer);
  const options = value['options'];
  if (
    value['kind'] !== 'choice' ||
    typeof value['multiple'] !== 'boolean' ||
    !Array.isArray(options)
  )
    return false;
  const labels = new Set<string>();
  for (const option of options) {
    if (
      !record(option) ||
      !nonempty(option['label']) ||
      labels.has(option['label']) ||
      typeof option['text'] !== 'string' ||
      (option['figure'] === undefined ? !option['text'].trim() : !figure(option['figure']))
    )
      return false;
    labels.add(option['label']);
  }
  return (
    answers.every(label => typeof label === 'string' && labels.has(label)) &&
    new Set(answers).size === answers.length
  );
}

function validUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https?:\/\//i.test(value) && URL.canParse(value);
}

function material(value: unknown): value is Material {
  if (
    !record(value) ||
    !nonempty(value['id']) ||
    !/^[\w-]+$/.test(value['id']) ||
    typeof value['title'] !== 'string'
  )
    return false;
  if (value['type'] === 'video') return validUrl(value['url']);
  return (
    (value['type'] === 'audio' || value['type'] === 'book' || value['type'] === 'transcript') &&
    Array.isArray(value['links']) &&
    value['links'].every(
      link => record(link) && typeof link['language'] === 'string' && validUrl(link['url'])
    )
  );
}

function summary(value: unknown): value is CourseSummary {
  return (
    record(value) &&
    isCourseCode(value['code']) &&
    nonempty(value['name']) &&
    (value['professor'] === null || typeof value['professor'] === 'string') &&
    (value['institute'] === null || typeof value['institute'] === 'string') &&
    Array.isArray(value['weeks']) &&
    value['weeks'].every(count) &&
    (value['thinWeeks'] === undefined ||
      (Array.isArray(value['thinWeeks']) && value['thinWeeks'].every(count))) &&
    (value['unsearched'] === undefined || typeof value['unsearched'] === 'boolean') &&
    count(value['popularity']) &&
    count(value['questionCount']) &&
    count(value['videoCount']) &&
    count(value['transcriptCount'])
  );
}

export function parseCatalog(value: unknown): Catalog | null {
  if (!record(value)) return null;
  const { generatedAt, totals, courses } = value;
  if (
    typeof generatedAt !== 'string' ||
    !Number.isFinite(Date.parse(generatedAt)) ||
    !record(totals) ||
    !Array.isArray(courses)
  )
    return null;
  const { courses: courseCount, questions, assignments, materials } = totals;
  if (!count(courseCount) || !count(questions) || !count(assignments) || !count(materials))
    return null;
  return {
    generatedAt,
    playableWeeks: value['playableWeeks'] === true,
    totals: { courses: courseCount, questions, assignments, materials },
    courses: courses.flatMap((row: unknown) => {
      if (summary(row)) {
        if (value['playableWeeks'] === true && !row.weeks.length && row.questionCount)
          return { ...row, questionCount: 0 };
        return row;
      }
      const code = record(row) && isCourseCode(row['code']) ? row['code'] : null;
      console.warn('Dropped catalog row', { code, reason: 'invalid summary' });
      return [];
    }),
  };
}

export function gradable(question: Question) {
  return (
    Boolean(question.text.trim() || question.figures?.length) &&
    question.answers.length > 0 &&
    (question.kind === 'text' || question.options.length >= 2)
  );
}

/** A page with fewer questions than this is not offered to search engines. */
export const fewQuestions = 5;

export function thinWeeks(course: CourseDocument) {
  return course.assignments
    .filter(
      a => course.weeks.includes(a.week) && a.questions.filter(gradable).length < fewQuestions
    )
    .map(a => a.week);
}

export function playableWeeks(course: CourseDocument) {
  const playable = new Set(
    course.assignments.filter(a => a.questions.some(gradable)).map(a => a.week)
  );
  return course.weeks.filter(w => playable.has(w));
}

export function parseCourse(value: unknown): CourseDocument | null {
  if (!record(value) || !summary(value)) return null;
  const { assignments, materials, code } = value;
  if (!Array.isArray(assignments) || !Array.isArray(materials) || !materials.every(material))
    return null;
  let questionCount = 0;
  const ids = new Set<string>();
  const parsed: CourseDocument['assignments'] = [];
  for (const assignment of assignments) {
    if (!record(assignment)) return null;
    const { week, title, questions } = assignment;
    if (!count(week) || typeof title !== 'string' || !Array.isArray(questions)) return null;
    const valid = questions.filter((q: unknown): q is Question => {
      if (!question(q)) {
        const number = record(q) && count(q['number']) ? q['number'] : null;
        console.warn('Dropped question', { code, week, number, reason: 'invalid question' });
        return false;
      }
      const id = week + '-' + q.number;
      if (ids.has(id)) {
        console.warn('Dropped question', { code, week, number: q.number, reason: 'duplicate' });
        return false;
      }
      ids.add(id);
      if (value.weeks.includes(week) && gradable(q)) questionCount++;
      return true;
    });
    parsed.push({ week, title, questions: valid });
  }
  const course = { ...value, assignments: parsed, materials, questionCount };
  return { ...course, weeks: playableWeeks(course) };
}

function run(value: unknown): value is Run {
  return (
    record(value) &&
    (value['code'] === undefined || isCourseCode(value['code'])) &&
    nonempty(value['id']) &&
    nonempty(value['name']) &&
    typeof value['teacher'] === 'string' &&
    typeof value['institute'] === 'string' &&
    count(value['weeks']) &&
    ['starts', 'ends', 'exam', 'enrolBy', 'registerBy'].every(key => isDay(value[key])) &&
    validUrl(value['url'])
  );
}

export function parseSemester(value: unknown): Semester | null {
  if (!record(value) || !Array.isArray(value['courses'])) return null;
  const { name, checked, source } = value,
    courses = value['courses'].filter(run);
  if (!nonempty(name) || !isDay(checked) || !validUrl(source) || !courses.length) return null;
  const dropped = value['courses'].length - courses.length;
  if (dropped) console.warn('Dropped semester rows', { dropped });
  const note = value['note'];
  const known =
    record(note) &&
    nonempty(note['text']) &&
    nonempty(note['path']) &&
    note['path'].startsWith('/');
  return {
    name,
    checked,
    source,
    ...(known && { note: { text: String(note['text']), path: String(note['path']) } }),
    courses,
  };
}

export function parseUpdated(value: unknown): Updated | null {
  if (!record(value)) return null;
  const updated: Updated = {};
  for (const [code, days] of Object.entries(value)) {
    if (!record(days) || !record(days['weeks'])) continue;
    const { page, lectures } = days,
      weeks = Object.entries(days['weeks']).filter((entry): entry is [string, string] =>
        isDay(entry[1])
      );
    if (isDay(page) && isDay(lectures))
      updated[code] = { page, lectures, weeks: Object.fromEntries(weeks) };
  }
  return updated;
}

function formerVersions(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(was => typeof was === 'string' && /^[a-z0-9]{8}[a-z0-9-]*$/.test(was))
  );
}

export function parseFormer(value: unknown): Former | null {
  if (!record(value)) return null;
  const former: Former = {};
  for (const [week, versions] of Object.entries(value))
    if (/^\d+$/.test(week) && record(versions))
      former[week] = Object.fromEntries(
        Object.entries(versions).filter((entry): entry is [string, string[]] =>
          formerVersions(entry[1])
        )
      );
  return former;
}
