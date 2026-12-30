import type {
  Catalog,
  CourseDocument,
  CourseSummary,
  Figure,
  Material,
  Question,
  TypedAnswer,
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
  const answers = value['answers'];
  if (!Array.isArray(answers) || !answers.length) return false;
  if (value['kind'] === 'text') return answers.every(answer);
  const options = value['options'];
  if (
    value['kind'] !== 'choice' ||
    typeof value['multiple'] !== 'boolean' ||
    (!value['multiple'] && answers.length !== 1) ||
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

function validUrl(value: unknown) {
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
    count(value['popularity']) &&
    count(value['questionCount']) &&
    count(value['videoCount']) &&
    count(value['transcriptCount'])
  );
}

export function isCatalog(value: unknown): value is Catalog {
  if (
    !record(value) ||
    typeof value['generatedAt'] !== 'string' ||
    !Number.isFinite(Date.parse(value['generatedAt']))
  )
    return false;
  const totals = value['totals'];
  return (
    record(totals) &&
    count(totals['courses']) &&
    count(totals['questions']) &&
    count(totals['assignments']) &&
    count(totals['materials']) &&
    Array.isArray(value['courses']) &&
    value['courses'].every(summary)
  );
}

export function isCourse(value: unknown): value is CourseDocument {
  if (!record(value) || !summary(value)) return false;
  const assignments = value['assignments'];
  const materials = value['materials'];
  if (!Array.isArray(assignments) || !Array.isArray(materials) || !materials.every(material))
    return false;
  const ids = new Set<string>();
  for (const assignment of assignments) {
    if (
      !record(assignment) ||
      !count(assignment['week']) ||
      typeof assignment['title'] !== 'string' ||
      !Array.isArray(assignment['questions'])
    )
      return false;
    for (const q of assignment['questions']) {
      if (!question(q)) return false;
      const id = assignment['week'] + '-' + q.number;
      if (ids.has(id)) return false;
      ids.add(id);
    }
  }
  return true;
}
