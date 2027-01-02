import type { Guide } from './guides';
import { enough, instructors, type Institute, type Professor } from './directory';
import type { Metadata } from 'next';
import { clean, coursePath, many, people, type Listing } from './catalog';
import type { CourseDocument, Question, Run, Semester } from './course-data';
import { daySpan, shortDay } from './days';
import type { Apart } from './namesakes';
import { answerText, untagged } from './quiz';
import {
  currentRun,
  examDatesPath,
  examDays,
  lengthPath,
  runCredit,
  semesterPath,
  type CurrentRun,
} from './semester';
import { shortName } from './short-names';
import { fewQuestions } from './validate';
import { subjectOf, subjects, subjectPath, type Subject } from './subjects';
import { textBlocks } from './text-blocks';
import { tidy } from './tidy-question';

export const site = 'https://nptelprep.in';

/** For a page with too little on it to land on from a search. Its links still count. */
const unlisted = { index: false, follow: true };

const share = { url: '/share.png', width: 1200, height: 630, alt: 'NPTELPrep' };

function preview(url: string, title: string, description: string): Metadata {
  return {
    title: { absolute: title },
    description,
    openGraph: {
      type: 'website',
      siteName: 'NPTELPrep',
      locale: 'en_IN',
      url,
      title,
      description,
      images: [share],
    },
    twitter: { card: 'summary_large_image' },
  };
}

/**
 * The tags every indexed page needs. The title is used whole, so the course name comes first.
 * `canonical` is the page to show in its place when another one holds the same.
 */
export function page(path: string, title: string, description: string, canonical = path): Metadata {
  return { ...preview(path, title, description), alternates: { canonical } };
}

function by(course: Listing) {
  const who = people(course);
  return who ? ' by ' + who : '';
}

/** The code comes last, so a title cut short in search loses only that. */
function coded(title: string, course: Listing) {
  return title + ' (' + course.code + ')';
}

/** The full name and the code, with the short name if there is one, as in "(DBMS, 106105175)". */
function named(course: Listing) {
  const name = clean(course.name),
    short = shortName(name);
  return name + ' (' + (short && short + ', ') + course.code + ')';
}

/** The teacher and institute, and how many lectures there are when that tells two courses apart. */
function taught(course: Listing, apart: Apart | null) {
  return by(course) + (apart?.again ? ', ' + apart.again : '');
}

/** How wide letters are in Arial, which Google sets titles in, in hundredths of the font size. */
const widths: [letters: RegExp, width: number][] = [
  [/[ijl'|]/g, 22],
  [/[I ft.,:;/!]/g, 28],
  [/[r()-]/g, 33],
  [/[ckJsvxyz]/g, 50],
  [/[FTZ]/g, 61],
  [/[ABEKPSVXY&]/g, 67],
  [/[CDHNRUw]/g, 72],
  [/[GOQ]/g, 78],
  [/[mM]/g, 83],
  [/W/g, 94],
];

/** True if a search result shows all of this before it cuts a title, at 600 pixels less the dots. */
function shows(title: string) {
  const letters = widths.reduce(
    (sum, [set, width]) => sum + (title.match(set)?.length ?? 0) * (width - 56),
    title.length * 56
  );
  return letters * 0.2 <= 578;
}

/**
 * The name comes first, as people search, with its short name and what tells it from others of the
 * name in brackets, and then the first of `endings` whose `what` is not cut off. What does not fit
 * is left out of the brackets. A name too long for all of it follows `opening`, after the week.
 */
function headline(
  course: Listing,
  apart: Apart | null,
  endings: [what: string, rest: string][],
  opening: string,
  rest = ''
) {
  const name = clean(course.name),
    short = shortName(name),
    who = apart?.who ?? '',
    again = apart?.again ?? '',
    told = who || again;
  const brackets = [[short, who, again], [who, again], [short, told], [told]].map(parts =>
    parts.filter(Boolean).join(', ')
  );
  for (const inside of brackets)
    for (const [what, more] of endings) {
      const title = name + (inside && ' (' + inside + ')') + what;
      if (shows(title)) return coded(title + more, course);
    }
  return coded(opening + (told && ', ' + told) + ': ' + name + rest, course);
}

function span(weeks: number[]) {
  const first = weeks[0],
    last = weeks.at(-1);
  if (first === undefined || last === undefined) return '';
  if (first === last) return 'Week ' + first;
  if (last - first + 1 === weeks.length) return 'Weeks ' + first + ' to ' + last;
  if (weeks.length <= 3) return 'Weeks ' + weeks.slice(0, -1).join(', ') + ' and ' + last;
  return many(weeks.length, 'week');
}

function runs(run: CurrentRun) {
  return ` The course runs in ${run.semester} as ${run.id}, exam ${shortDay(run.exam)}.`;
}

export function coursePage(
  course: CourseDocument,
  run: CurrentRun | null = null,
  apart: Apart | null = null
) {
  const path = '/courses/' + course.code,
    one = course.questionCount === 1;
  return course.weeks.length
    ? page(
        path,
        headline(
          course,
          apart,
          [
            [': NPTEL assignment answers', ' and quizzes'],
            [': NPTEL answers', ', assignments and quizzes'],
          ],
          'NPTEL answers',
          ', assignments and quizzes'
        ),
        many(course.questionCount, 'previous year NPTEL assignment question') +
          (one ? ' with its answer for ' : ' with answers for ') +
          named(course) +
          taught(course, apart) +
          '. ' +
          span(course.weeks) +
          '.' +
          (run
            ? runs(run)
            : one
              ? ' Take it as a quiz or read the answer, free.'
              : ' Take them as a quiz or read the answers, free.')
      )
    : lecturesPage(course, run, apart);
}

/** A course without questions has the same content on both pages, so both name this one. */
export function lecturesPage(
  course: CourseDocument,
  run: CurrentRun | null = null,
  apart: Apart | null = null,
  unsearched = false
): Metadata {
  const { videoCount: videos, transcriptCount: transcripts } = course;
  const notes = course.materials.filter(m => m.type === 'notes').length;
  const kinds = [videos && 'videos', transcripts && 'transcripts', notes && 'notes']
      .filter(Boolean)
      .join(' and '),
    counts = [
      videos && many(videos, 'video'),
      transcripts && many(transcripts, 'transcript'),
      notes && many(notes, 'written lecture'),
    ],
    bookOnly =
      !kinds && course.materials.length > 0 && course.materials.every(m => m.type === 'book');
  const metadata = page(
    '/courses/' + course.code + '/lectures',
    bookOnly
      ? headline(course, apart, [[': NPTEL course book', '']], 'NPTEL course book')
      : headline(
          course,
          apart,
          [[': NPTEL lecture', kinds ? ' ' + kinds : 's']],
          'NPTEL lectures',
          kinds && ', ' + kinds
        ),
    (bookOnly
      ? 'NPTEL course book for ' + named(course) + by(course) + ': all transcripts in one file.'
      : !course.materials.length
        ? 'No lectures are listed for ' + named(course) + by(course) + ' yet.'
        : 'NPTEL lectures for ' +
          named(course) +
          by(course) +
          (kinds ? ': ' + counts.filter(Boolean).join(' and ') + ' in one list' : '') +
          '.') + (run ? runs(run) : '')
  );
  return course.materials.length && !unsearched ? metadata : { ...metadata, robots: unlisted };
}

export function answersPath(code: string, week: number) {
  return '/courses/' + code + '/week/' + week + '/answers';
}

/** A question as plain text on one line. */
export function plain(text: string) {
  return untagged(text)
    .replace(/\\\$/g, '$')
    .replace(/(?<![\w*)\]])\*\*(?=[^\s*])((?:[^*]|\*(?!\*))*?[^\s*])\*\*(?![\w*])/g, '$1')
    .replace(/(?<=^|[\s(])`([^`\n]+)`(?![\w`])/g, '$1')
    .replace(/(?<![\w~])~~(?=[^\s~])([^~\n]*[^\s~])~~(?![\w~])/g, '$1')
    .replace(
      /(?<=^|[\s([{])\*(?![A-Z]{3,}\*)([A-Za-z](?:[^*\n]*[^\s*])?)\*(?=$|[\s.,;:?!()\]}<'’])/g,
      (whole, italic: string) =>
        italic.split('(').length === italic.split(')').length ? italic : whole
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function hasBlock(text: string) {
  return /[\r\n]/.test(text) && textBlocks(text).some(block => block.type !== 'line');
}

export function short(text: string, length: number) {
  if (text.length <= length) return text;
  return text.slice(0, text.lastIndexOf(' ', length) || length) + '…';
}

/** Many questions are printed without a full stop, and another sentence follows here. */
function ended(text: string) {
  return /[.?!:…]$/.test(text) ? text : text + '.';
}

export function answersPage(
  course: CourseDocument,
  week: number,
  questions: Question[],
  apart: Apart | null = null
): Metadata {
  const tidied = questions.map(tidy),
    first = tidied.find(q => q.text && !/[$|]|```/.test(q.text) && !hasBlock(q.text));
  const metadata = page(
    answersPath(course.code, week),
    headline(
      course,
      apart,
      [[' Week ' + week + ' answers', ': NPTEL assignment']],
      'Week ' + week + ' answers',
      ', NPTEL assignment'
    ),
    // Most names are taken once, and then the first question is worth more than the teacher.
    `Week ${week} assignment of NPTEL ${named(course)}${apart ? taught(course, apart) : ''}: ` +
      many(questions.length, 'question') +
      (questions.length === 1 ? ' with its answer.' : ' with answers.') +
      (first ? ' ' + ended(short(plain(first.text), 90)) : '') +
      ' Free to read or save as a PDF.'
  );
  return questions.length < fewQuestions ? { ...metadata, robots: unlisted } : metadata;
}

/** The answers page holds the full text for search engines; shared links still preview the quiz. */
export function weekQuizPage(course: CourseDocument, week: number, questionCount: number) {
  const name = clean(course.name);
  return {
    ...preview(
      '/courses/' + course.code + '/week/' + week,
      coded(name + ' Week ' + week + ' NPTEL quiz', course),
      'Practise ' +
        many(questionCount, 'question') +
        ' from the NPTEL ' +
        coded(name, course) +
        ' Week ' +
        week +
        ' assignment as a quiz, free.'
    ),
    alternates: { canonical: answersPath(course.code, week) },
    ...(questionCount < fewQuestions && { robots: unlisted }),
  };
}

export type ToolSection = 'quiz' | 'flashcards' | 'study-planner' | 'discussions';

export function toolPage(course: CourseDocument, section: ToolSection): Metadata {
  const name = clean(course.name),
    named = coded(name, course);
  const label =
    section === 'quiz'
      ? 'Quiz'
      : section === 'flashcards'
        ? 'Flashcards'
        : section === 'study-planner'
          ? 'Planner'
          : 'Discussion';
  const bookOnly = course.materials.length > 0 && course.materials.every(m => m.type === 'book');
  const planned = [
    course.weeks.length > 0 && 'weeks',
    course.materials.length > 0 && (bookOnly ? 'course book' : 'lectures'),
  ]
    .filter(Boolean)
    .join(' and ');
  const description =
    section === 'quiz'
      ? course.questionCount
        ? 'Take a practice quiz or timed exam from ' +
          many(course.questionCount, 'past NPTEL question') +
          ' for ' +
          named +
          '.'
        : 'No past assignment questions are listed for ' + named + ' yet.'
      : section === 'flashcards'
        ? course.questionCount
          ? 'Study ' +
            many(course.questionCount, 'past NPTEL question') +
            ' as flashcards for ' +
            named +
            '.'
          : 'No flashcards are listed for ' + named + ' yet.'
        : section === 'study-planner'
          ? 'Plan your ' + (planned || 'study') + ' for ' + named + '.'
          : 'Read student posts and questions about ' + named + '.';
  return {
    ...preview(
      '/courses/' + course.code + '/' + section,
      coded(name + ' ' + label, course),
      description
    ),
    robots: unlisted,
  };
}

type Node = { '@type': string; [key: string]: unknown };

/** Structured data for a script tag. `<` is escaped so no text can end the tag. */
export function graph(...nodes: Node[]) {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes }).replace(
    /</g,
    '\\u003c'
  );
}

export function trail(...steps: [name: string, path: string][]): Node {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [['NPTELPrep', '/'] as const, ...steps].map(([name, path], i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name,
      item: site + path,
    })),
  };
}

export function courseTrail(course: Listing, ...steps: [name: string, path: string][]) {
  const id = subjectOf(course.code);
  return trail(
    ...(id ? [[subjects[id].title, subjectPath(id)] satisfies [string, string]] : []),
    [clean(course.name), coursePath(course)],
    ...steps.filter(([, path]) => path !== coursePath(course))
  );
}

export function courseNode(course: Listing, run: CurrentRun | null = null): Node {
  const teachers = instructors(run ? runCredit(run).professor : course.professor);
  const materials = [
    course.questionCount && 'assignment answers',
    course.videoCount && 'lecture videos',
    course.transcriptCount && 'transcripts',
  ].filter(Boolean);
  return {
    '@type': 'Course',
    name: clean(course.name),
    courseCode: course.code,
    description: 'NPTEL ' + (materials.join(', ') || 'course notes') + by(course) + '.',
    url: site + coursePath(course),
    isAccessibleForFree: true,
    provider: { '@type': 'Organization', name: 'NPTEL', sameAs: 'https://nptel.ac.in' },
    ...((teachers.length > 0 || run) && {
      hasCourseInstance: {
        '@type': 'CourseInstance',
        ...(run && {
          name: clean(run.name) + ', ' + run.semester,
          courseMode: 'online',
          identifier: run.id,
          startDate: run.starts,
          endDate: run.ends,
          url: run.url,
        }),
        ...(teachers.length > 0 && {
          instructor: teachers.map(name => ({ '@type': 'Person', name })),
        }),
      },
    }),
  };
}

export function courseList(courses: Listing[]): Node[] {
  if (courses.length < 3) return [];
  return [
    {
      '@type': 'ItemList',
      itemListElement: courses.map((course, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: site + coursePath(course),
      })),
    },
  ];
}

/** Questions a search result can show as text: no formula and no picture. */
export function answersNode(course: Listing, week: number, questions: Question[]): Node[] {
  const shown = questions
    .map(tidy)
    .filter(
      q =>
        q.text &&
        !q.figures?.length &&
        !/[$|]|```/.test(q.text + answerText(q)) &&
        !hasBlock(q.text) &&
        (q.kind === 'text' || q.options.every(o => !o.figure))
    );
  if (!shown.length) return [];
  return [
    {
      '@type': 'LearningResource',
      learningResourceType: 'Assignment answers',
      name: clean(course.name) + ' Week ' + week,
      url: site + answersPath(course.code, week),
      about: { '@type': 'Thing', name: clean(course.name) },
      hasPart: shown.map(q => ({
        '@type': 'Question',
        text: plain(q.text),
        acceptedAnswer: { '@type': 'Answer', text: plain(answerText(q)) },
      })),
    },
  ];
}

export function subjectPage(id: Subject, courses: Listing[]) {
  const { title } = subjects[id];
  const matched = courses.filter(c => subjectOf(c.code) === id);
  const questions = matched.filter(c => c.questionCount > 0).length;
  const videos = matched.some(c => c.videoCount > 0);
  const transcripts = matched.some(c => c.transcriptCount > 0);
  const kinds = [videos && 'videos', transcripts && 'transcripts'].filter(Boolean).join(' and ');
  const metadata =
    questions > 0
      ? page(
          subjectPath(id),
          'NPTEL ' + title + ' courses: assignment answers and quizzes',
          questions === matched.length
            ? many(matched.length, 'NPTEL ' + title + ' course') +
                ' with past assignment questions and answers. Pick a course, take a week as a quiz or read the answers.'
            : many(matched.length, 'NPTEL ' + title + ' course') +
                ', including ' +
                many(questions, 'course') +
                ' with past assignment answers and quizzes.'
        )
      : page(
          subjectPath(id),
          'NPTEL ' +
            title +
            ' courses: ' +
            (kinds ? 'lecture ' + kinds : 'lectures and course books'),
          matched.length
            ? many(matched.length, 'NPTEL ' + title + ' course') +
                (kinds ? ' with lecture ' + kinds : '') +
                '. Choose a course to open its study materials.'
            : 'Browse NPTEL ' + title + ' courses and study materials.'
        );
  return matched.length < enough ? { ...metadata, robots: unlisted } : metadata;
}

export function semesterPage({ name, courses }: Semester, past: number) {
  return page(
    semesterPath,
    'NPTEL ' + name + ' course list with codes and exam dates',
    many(courses.length, 'NPTEL course') +
      ' for ' +
      name +
      ' by subject, with course codes, teachers, exam dates and links to enrol.' +
      (past
        ? ' ' +
          past.toLocaleString('en-IN') +
          (past === 1 ? ' has' : ' have') +
          ' past assignment answers here.'
        : '')
  );
}

/** The semester's courses of one length. `regular` are those with the dates that most of them have. */
export function lengthPage(name: string, weeks: number, courses: Run[], regular: Run[]) {
  return page(
    lengthPath(weeks),
    `NPTEL ${weeks}-week courses in ${name}: list and exam dates`,
    `${many(courses.length, 'NPTEL course')} of ${weeks} weeks in ${name} by subject, with course codes, teachers and links to enrol. ` +
      (regular.length === courses.length ? 'Exams' : 'Most exams') +
      `: ${daySpan(...examDays(regular))}.`
  );
}

export function examDatesPage({ name, courses }: Semester) {
  return page(
    examDatesPath,
    `NPTEL exam dates for ${name} courses, day by day`,
    `Exam days of ${many(courses.length, 'NPTEL course')} in ${name} (${daySpan(...examDays(courses))}), with course codes. From NPTEL’s tentative list.`
  );
}

export const instituteIndex = page(
  '/institutes',
  'NPTEL courses by institute',
  'Browse NPTEL courses by institute: IITs, IISc, IISERs and partner institutes.'
);

function lectureTotal(courses: Listing[]) {
  const videos = courses.reduce((sum, c) => sum + c.videoCount, 0);
  return videos ? ', with ' + many(videos, 'lecture video') : '';
}

function running(courses: Listing[], semester: Semester | null) {
  const n = courses.filter(c => currentRun(semester, c.code)).length;
  return semester && n ? ` ${n} ${n === 1 ? 'runs' : 'run'} in ${semester.name}.` : '';
}

export function institutePage({ name, path, courses }: Institute, semester: Semester | null) {
  const past = courses.filter(c => c.questionCount > 0).length;
  return page(
    path,
    'NPTEL courses from ' + name,
    `${many(courses.length, 'NPTEL course')} from ${name}` +
      (past
        ? `, ${past === courses.length ? 'all' : past} with past assignment questions and answers`
        : lectureTotal(courses)) +
      '.' +
      running(courses, semester)
  );
}

/** A few links that are on the course pages too, so it is not offered to search engines. */
export function professorPage(
  { name, path, courses, institute }: Professor,
  semester: Semester | null
): Metadata {
  const [first, ...others] = courses,
    questions = courses.reduce((sum, c) => sum + c.questionCount, 0);
  const metadata = page(
    path,
    `NPTEL courses by ${name}, ${institute.name}`,
    (first ? clean(first.name) + ' and ' : '') +
      many(others.length, 'more NPTEL course') +
      ` by ${name}, ${institute.name}` +
      (questions
        ? ', with ' + many(questions, 'past assignment question') + ' and answers'
        : lectureTotal(courses)) +
      '.' +
      running(courses, semester)
  );
  return { ...metadata, robots: unlisted };
}

export const guideIndex = page(
  '/guides',
  'NPTEL student guides',
  'Plain guides to NPTEL exams, assignment rules, scores, certificates and credit transfer.'
);

export function guidePage(guide: Guide) {
  return page(guide.path, guide.title + ' | NPTELPrep', guide.description);
}

export function articleNode(guide: Guide): Node {
  return {
    '@type': 'Article',
    headline: guide.title,
    description: guide.description,
    dateModified: guide.updated,
    mainEntityOfPage: site + guide.path,
    author: { '@type': 'Organization', name: 'NPTELPrep', url: site },
    citation: guide.sources.map(source => ({
      '@type': 'CreativeWork',
      name: source.title,
      url: source.url,
    })),
  };
}
