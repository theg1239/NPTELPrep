import { expect, it, vi } from 'vitest';
import { courses, catalog } from './fixtures';
import { filterCourses, searchCatalog, parseIndex, indexRow, teacherCredit } from '@/lib/catalog';
import {
  filterMaterials,
  languageLabel,
  lectures,
  lectureMaterial,
  taskSources,
} from '@/lib/materials';
import { dueLabel, loadTasks, saveTasks, summarizeTasks } from '@/lib/study-plan';

it('finds materials-only courses and sorts catalog without mutating it', () => {
  expect(searchCatalog(catalog.courses, 'ALGORITHMS')[0]?.code).toBe('106106127');
  expect(filterCourses(catalog.courses, '127', 'questions')[0]?.code).toBe('106106127');
  const reversed = catalog.courses.toReversed();
  expect(filterCourses(reversed, '', 'popular')).toEqual(catalog.courses);
  expect(reversed[0]?.code).toBe('106106127');
});
it('finds non-Latin titles and distinguishes C++ and C# from C', () => {
  const rows = ['Computer Networks', 'Programming in C++', 'C# basics', 'डिजिटल स्विचिंग'].map(
    name => ({ ...courses[0], name })
  );
  expect(searchCatalog(rows, 'C++')).toEqual([rows[1]]);
  expect(searchCatalog(rows, 'c#')).toEqual([rows[2]]);
  expect(searchCatalog(rows, 'डिजिटल स्विचिंग')).toEqual([rows[3]]);
  expect(searchCatalog(rows, '++#')).toEqual([]);
});

it('filters materials and bookmarks using stable string IDs', () => {
  const items = courses[0].materials;
  expect(filterMaterials(items, '', 'bookmarked', ['lecture-1'])).toEqual([items[0]]);
  expect(filterMaterials(items, 'INTRO', 'documents', [])).toEqual([items[1]]);
});
it('persists tasks per course and separates completed tasks', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const task = {
    id: '1',
    materialId: 'book-1',
    title: 'Read',
    completed: false,
    dueDate: '2026-12-01',
    notes: '',
  };
  const tasks = [task, { ...task, id: '2', completed: true }];
  saveTasks('a', tasks);
  expect(loadTasks('b')).toEqual([]);
  expect(summarizeTasks(loadTasks('a'))).toEqual({
    completedTasks: [tasks[1]],
    upcomingTasks: [task],
    progressPercentage: 50,
  });
  vi.unstubAllGlobals();
});

it('keeps unreadable task dates through edits and uses the local date of ISO timestamps', () => {
  const saved = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: saved.get.bind(saved), setItem: saved.set.bind(saved) });
  const tasks = ['2026-12-20T23:30:00-08:00', 'unknown', '2026-02-30'].map((dueDate, i) => ({
    id: String(i),
    title: 'Read',
    materialId: 'x',
    completed: false,
    dueDate,
    notes: '',
  }));
  saved.set(
    'studyPlan_a',
    JSON.stringify({ tasks: [...tasks, { ...tasks[0], id: '4', dueDate: null }] })
  );
  const loaded = loadTasks('a');
  expect(loaded.map(t => t.dueDate)).toEqual(['2026-12-20', 'unknown', '2026-02-30', '']);
  saveTasks(
    'a',
    loaded.map(t => ({ ...t, completed: true }))
  );
  expect(loadTasks('a').map(t => t.dueDate)).toEqual(['2026-12-20', 'unknown', '2026-02-30', '']);
  vi.unstubAllGlobals();
});

it('shows the year of a due date unless it is this year', () => {
  expect(dueLabel('2026-12-31', '2026-12-30')).toBe('31 Dec');
  expect(dueLabel('2027-01-05', '2026-12-30')).toBe('5 Jan 2027');
  expect(dueLabel('2026-01-05', '2027-01-01')).toBe('5 Jan 2026');
});

it('tells apart lectures with the same title in the planner', () => {
  const [video] = courses[0].materials;
  if (!video) throw new Error('No lecture');
  const named = (n: number, title: string) => ({ ...video, id: 'lecture-' + n, title });
  const items = [named(1, 'Footings'), named(2, 'Beams (Contd.)'), named(3, 'Beams (Contd.)')];
  expect(taskSources([1], items).map(s => s.title)).toEqual([
    'Week 1 questions',
    'Footings',
    'Lecture 2: Beams (Contd.)',
    'Lecture 3: Beams (Contd.)',
  ]);
});

it('round-trips compact listings and matches unordered terms across fields', () => {
  const [course] = courses;
  const listings = parseIndex([indexRow({ ...course, professor: 'Ada Lovelace' })]);
  expect(searchCatalog(listings, 'MADRAS ada 106 data')).toHaveLength(1);
  expect(filterCourses(listings, 'structures programming', 'popular')).toHaveLength(1);
  expect(searchCatalog(listings, 'ada missing')).toEqual([]);
  expect(() => parseIndex([['invalid']])).toThrow();
});

it('shows the document students search for, including transcripts paired with videos', () => {
  const rows = lectures([...courses[0].materials, ...courses[1].materials]);
  const matches = (query: string, documents: boolean) =>
    rows.map(row => lectureMaterial(row, query, documents)?.id).filter(Boolean);
  expect(matches('', true)).toEqual(['book-1', 'transcript-1']);
  expect(matches('Transcript', true)).toEqual(['transcript-1']);
  expect(matches('Lecture 1', true)).toEqual(['transcript-1']);
  expect(matches('audio', true)).toEqual([]);
  expect(matches('audio', false)).toEqual(['audio-1']);
  expect(matches('transcript', false)).toEqual(['lecture-1']);
});

it('finds misspelled course names and ranks exact teacher matches ahead of loose ones', () => {
  const rows = [
    {
      ...courses[0],
      code: '106105183',
      name: 'Computer Networks And Internet Protocol',
      professor: 'Prof. Soumya Kanti Ghosh, Prof. Sandip Chakraborty',
      popularity: 21,
    },
    {
      ...courses[0],
      code: '101104069',
      name: 'Aircraft Design',
      professor: 'Prof. A.K. Ghosh',
      popularity: 16,
    },
    {
      ...courses[0],
      code: '106106220',
      name: 'Introduction to Database Systems',
      professor: 'Prof. Sreenivasa Kumar',
      popularity: 20,
    },
    {
      ...courses[0],
      code: '106106145',
      name: 'Programming, Data Structures And Algorithms Using Python',
      professor: 'Prof. Madhavan Mukund',
      popularity: 12,
    },
  ];
  expect(searchCatalog(rows, 'algoritms')[0]?.code).toBe('106106145');
  expect(searchCatalog(rows, 'pyton')[0]?.code).toBe('106106145');
  expect(searchCatalog(rows, 'pytohn')[0]?.code).toBe('106106145');
  expect(searchCatalog(rows, 'databse')[0]?.code).toBe('106106220');
  expect(searchCatalog(rows, 'Prof. A.K. Ghosh')[0]?.code).toBe('101104069');
  expect(searchCatalog(rows, 'zzzzz')).toEqual([]);
});

it('groups a lecture with each transcript language and keeps unpaired audio and books', () => {
  const [video, transcript] = courses[0].materials;
  if (!video || transcript?.type !== 'transcript') throw Error('Missing lecture fixture');
  const links = [...transcript.links, { language: 'Hindi', url: 'https://example.org/hi.pdf' }];
  const rows = lectures([video, { ...transcript, links }, ...courses[1].materials]);
  expect(rows).toHaveLength(3);
  expect(rows.find(r => r.item === video)?.transcript?.links).toEqual(links);
  expect(rows.map(r => r.item.type)).toContain('audio');
  expect(rows[0]?.item.type).toBe('book');
});

it('guesses at a misspelling only when nothing matches as typed', () => {
  const list = [
    { code: '106105001', name: 'Programming in Java' },
    { code: '106105002', name: 'Lava and Volcanoes' },
  ].map(c => ({
    ...c,
    professor: 'Prof. A. Rao',
    institute: 'IIT Madras',
    questionCount: 10,
    popularity: 1,
    videoCount: 0,
    transcriptCount: 0,
  }));
  const names = (query: string) => searchCatalog(list, query).map(c => c.name);
  expect(names('java')).toEqual(['Programming in Java']);
  expect(names('programing java')).toEqual(['Programming in Java']);
});

it('finds courses by short forms and by words joined or split differently', () => {
  const listing = (code: string, name: string) => ({ ...courses[0], code, name, professor: null });
  const rows = [
    listing('106105175', 'Data Base Management System'),
    listing('103107084', 'Air pollution and Control'),
    listing('106105077', 'Artificial Intelligence'),
    listing('106105166', 'Introduction to Internet of Things'),
    listing('108105159', 'Phase-locked loops'),
    listing('106106129', 'Cyber Security and Privacy'),
  ];
  const first = (query: string) => searchCatalog(rows, query)[0]?.code;
  expect(first('database management')).toBe('106105175');
  expect(first('databse managment')).toBe('106105175');
  expect(first('dbms')).toBe('106105175');
  expect(first('ai')).toBe('106105077');
  expect(first('iot')).toBe('106105166');
  expect(first('cybersecurity')).toBe('106106129');
  expect(first('air')).toBe('103107084');
});

it('handles multi-word short forms, plurals, query noise, teacher initials and institute codes', () => {
  const row = (
    code: string,
    name: string,
    professor: string | null,
    institute: string | null,
    popularity = 10,
    questionCount = 50
  ) => ({
    ...courses[0],
    code,
    name,
    professor,
    institute,
    popularity,
    questionCount,
  });
  const rows = [
    row('106105166', 'Introduction to Internet of Things', 'Prof. Sudip Misra', 'IIT Kharagpur'),
    row('106105175', 'Data Base Management System', 'Prof. Partha Pratim Das', 'IIT Kharagpur'),
    row('106102132', 'Operating System', 'Prof. Sorav Bansal', 'IIT Delhi', 11),
    row(
      '106106144',
      'Introduction To Operating Systems',
      'Prof. Chester Rebeiro',
      'IIT Madras',
      0,
      0
    ),
    row('106105190', 'Compiler Design', 'Prof. Santanu Chattopadhyay', 'IIT Kharagpur', 11),
    row('106106166', 'Computer Organization and Architecture', 'Prof. Kamakoti', 'IIT Madras', 16),
    row('114106032', 'Coastal Engineering', 'Prof. V. Sundar', 'IIT Madras', 1, 0),
    row(
      '106106701',
      'Human Computer Interaction (In Hindi)',
      'Prof. Rajiv Ratn Shah',
      'IIIT Delhi'
    ),
    row('101104069', 'Aircraft Design', 'Prof. A.K. Ghosh', 'IIT Kanpur', 16),
    row('112107079', 'Computational Fluid Dynamics', 'Dr. K. M. Singh', 'IIT Roorkee', 1, 0),
    row('109104183', 'Literature and Coping Skills', 'Prof. Ajit K Mishra', 'IIT(BHU) Varanasi', 8),
    row('108103192', 'Machine Learning', 'Prof. M. K. Bhuyan', 'IIT Guwahati', 16),
    row('111105111', 'Matrix Solver', 'Prof. Somnath Roy', 'IIT Kharagpur'),
    row('106106182', 'The Joy of Computing using Python', 'Prof. Sudarshan Iyengar', 'IIT Ropar'),
  ];
  const first = (q: string) => searchCatalog(rows, q)[0]?.code;
  expect(first('iot kharagpur')).toBe('106105166');
  expect(first('dbms kharagpur')).toBe('106105175');
  expect(first('hci hindi')).toBe('106106701');
  expect(first('coa')).toBe('106106166');
  expect(first('operating systems')).toBe('106102132');
  expect(first('compilers')).toBe('106105190');
  expect(first('matrices')).toBe('111105111');
  expect(first('joy of computing week 3 answers')).toBe('106106182');
  expect(first('iot assignment answers')).toBe('106105166');
  expect(searchCatalog(rows, 'week 3 answers')).toEqual([]);
  expect(searchCatalog(rows, 'nptel assignment')).toEqual([]);
  expect(searchCatalog(rows, 'noc25-cs52')).toEqual([]);
  expect(first('Dr. Sudarshan Iyengar')).toBe('106106182');
  expect(first('Prof. K. M. Singh')).toBe('112107079');
  expect(first('KM Singh')).toBe('112107079');
  expect(first('AK Ghosh')).toBe('101104069');
  expect(first('IITD')).toBe('106102132');
  expect(first('IITKGP')).toBe('106105190');
  expect(first('IITKGP iot')).toBe('106105166');
  expect(first('IIT BHU')).toBe('109104183');
  expect(teacherCredit('Prof. Prof. R. Nagarajan')).toBe('Prof. R. Nagarajan');
});

it('keeps weekly lecture order and pairs matching transcripts when titles restart at Lecture 1', () => {
  const video = (id: string, title: string) => ({
    id,
    title,
    type: 'video' as const,
    url: 'https://example.org/' + id + '.mp4',
  });
  const transcript = (id: string, title: string) => ({
    id,
    title,
    type: 'transcript' as const,
    links: [{ language: 'English-Verified', url: 'https://example.org/' + id + '.pdf' }],
  });
  const rows = lectures([
    video('lecture-1', 'Lecture 1: Rules of Probability'),
    video('lecture-2', 'Lecture 2: Discrete Distributions'),
    video('lecture-3', 'Lecture 1: Vector Operations'),
    video('lecture-4', 'Lecture 2: Matrix Operations'),
    transcript('transcript-1', 'Lecture 1: Rules of Probability'),
    transcript('transcript-2', 'Lecture 2: Discrete Distributions'),
    transcript('transcript-3', 'Lecture 1: Vector Operations'),
    transcript('transcript-4', 'Lecture 2: Matrix Operations'),
  ]);
  expect(rows.map(r => [r.number, r.item.id, r.title, r.transcript?.id])).toEqual([
    ['1', 'lecture-1', 'Rules of Probability', 'transcript-1'],
    ['2', 'lecture-2', 'Discrete Distributions', 'transcript-2'],
    ['3', 'lecture-3', 'Vector Operations', 'transcript-3'],
    ['4', 'lecture-4', 'Matrix Operations', 'transcript-4'],
  ]);
});

it('strips redundant lecture prefixes without mangling bare or range titles', () => {
  const video = (id: string, title: string) => ({
    id,
    title,
    type: 'video' as const,
    url: 'https://example.org/' + id + '.mp4',
  });
  const rows = lectures([
    video('lecture-1', 'Lecture 01 - Introduction'),
    video('lecture-2', 'L2-Early development of flights'),
    video('lecture-3', 'Lecture 3 Types of Mooring Masts'),
    video('lecture-4', 'Lecture-04-05'),
  ]);
  expect(rows.map(r => r.title)).toEqual([
    'Introduction',
    'Early development of flights',
    'Types of Mooring Masts',
    'Lecture-04-05',
  ]);
});

it('formats pipeline transcript language labels for display', () => {
  expect(languageLabel('english-Verified')).toBe('English');
  expect(languageLabel('English-Verified')).toBe('English');
  expect(languageLabel('english-Unverified')).toBe('English (unverified)');
  expect(languageLabel('punjabi')).toBe('Punjabi');
  expect(languageLabel('')).toBe('');
});
