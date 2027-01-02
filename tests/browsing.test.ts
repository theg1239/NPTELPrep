import { isRestoring, savedPlace } from '@/components/ready';
import { worthFetching } from '@/components/go';
import { expect, it, vi } from 'vitest';
import { courses, catalog } from './fixtures';
import {
  many,
  sortCourses,
  searchCatalog,
  namesNoCourse,
  prepareSearch,
  parseIndex,
  indexRow,
  clean,
  teacherCredit,
} from '@/lib/catalog';
import {
  filterMaterials,
  languageLabel,
  lectures,
  lectureMaterial,
  onlyHas,
  searchLectures,
  taskSources,
} from '@/lib/materials';
import { dueLabel, loadTasks, saveTasks, summarizeTasks } from '@/lib/study-plan';

it('says what a course without questions has', () => {
  const link = { language: 'English', url: 'https://example.org/1' };
  const notes = { id: 'notes-1', title: 'Singeing', type: 'notes' as const, links: [link] };
  const book = { id: 'book', title: 'Course book', type: 'book' as const, links: [link] };
  const video = { id: 'lecture-1', title: 'Singeing', type: 'video' as const, url: link.url };
  expect(onlyHas([notes])).toBe('No questions yet, only written lectures.');
  expect(onlyHas([book])).toBe('No questions yet, only the course book.');
  expect(onlyHas([video, notes])).toBe('No questions yet, only lectures.');
});

it('finds materials-only courses and sorts catalog without mutating it', () => {
  expect(searchCatalog(catalog.courses, 'ALGORITHMS')[0]?.code).toBe('106106127');
  const reversed = catalog.courses.toReversed();
  expect(sortCourses(reversed, 'popular')).toEqual(catalog.courses);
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
  const audioFirst = [
    {
      id: 'audio-1',
      type: 'audio' as const,
      title: 'Lecture 1 Intro',
      links: [{ language: 'English', url: 'https://example.org/a1.mp3' }],
    },
    named(1, 'Lecture 1 Intro'),
  ];
  expect(lectures(audioFirst).map(r => r.item.id)).toEqual(['lecture-1', 'audio-1']);
  expect(taskSources([], audioFirst)).toEqual([
    { id: 'lecture-1', title: 'Lecture 1: Intro' },
    { id: 'audio-1', title: 'Lecture 1 audio: Intro' },
  ]);
});

it('round-trips compact listings and matches unordered terms across fields', () => {
  const [course] = courses;
  const listings = parseIndex([indexRow({ ...course, professor: 'Ada Lovelace' })]);
  expect(searchCatalog(listings, 'MADRAS ada 106 data')).toHaveLength(1);
  expect(searchCatalog(listings, 'structures programming')).toHaveLength(1);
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

it('matches lecture searches across half words, numbers, languages and misspellings', () => {
  const video = (id: string, title: string) => ({
    id,
    title,
    type: 'video' as const,
    url: 'https://example.org/' + id + '.mp4',
  });
  const rows = lectures([
    video('lecture-1', 'Motivation for Counting'),
    video('lecture-3', "Rubik's Cube Example"),
    video('lecture-5', 'Counting in Computer Science'),
    video('lecture-12', 'Pigeonhole Principle'),
    video('lecture-101', 'Lagrange\u2019s theorem'),
    {
      id: 'transcript-5',
      title: 'Counting in Computer Science',
      type: 'transcript',
      links: [
        { language: 'English-Verified', url: 'https://example.org/5-en.pdf' },
        { language: 'Hindi', url: 'https://example.org/5-hi.pdf' },
      ],
    },
  ]);
  const find = (query: string, docs = false) =>
    searchLectures(rows, query, docs).map(({ doc }) => doc.id);
  expect(find('count')).toEqual(['lecture-1', 'lecture-5']);
  expect(find('counting science')).toEqual(['lecture-5']);
  expect(find('lagrange theorem')).toEqual(['lecture-101']);
  expect(find('rubiks')).toEqual(['lecture-3']);
  expect(find('01')).toEqual(['lecture-1']);
  expect(find('lec 12')).toEqual(['lecture-12']);
  expect(find('l12')).toEqual(['lecture-12']);
  expect(find('hindi')).toEqual(['lecture-5']);
  expect(find('hindi', true)).toEqual(['transcript-5']);
  expect(find('pigeonhloe')).toEqual(['lecture-12']);
  expect(find('motivaton')).toEqual(['lecture-1']);
  expect(find('zzzzz')).toEqual([]);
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
  expect(teacherCredit('Dr.G.Vaidyanathan')).toBe('Dr. G. Vaidyanathan');
  expect(teacherCredit('Prof. C.Balaji, Prof.S. Balaji')).toBe('Prof. C. Balaji, Prof. S. Balaji');
  expect(teacherCredit('Prof. Anup Kumar Ray(Retd.)')).toBe('Prof. Anup Kumar Ray (Retd.)');
  expect(clean('NOC:Introduction to Data Analytics(Course sponsored by Aricent)')).toBe(
    'Introduction to Data Analytics (Course sponsored by Aricent)'
  );
  expect(clean('Spectrometry ( ICP-AES) for Monitoring')).toBe(
    'Spectrometry (ICP-AES) for Monitoring'
  );
  expect(clean('ACM Summer School on Graph Theory,2019 - Calicut')).toBe(
    'ACM Summer School on Graph Theory, 2019 - Calicut'
  );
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

it('never numbers a lecture differently from its own title', () => {
  const numbers = (titles: string[]) =>
    lectures(
      titles.map((title, i) => ({
        id: 'lecture-' + (i + 1),
        title,
        type: 'video' as const,
        url: 'https://example.org/' + i + '.mp4',
      }))
    ).map(r => [r.title, r.number]);
  expect(
    numbers([
      'Lecture 1 : Genes',
      'Supplementary Lecture 1 : Cancer',
      'Lecture 2 : Cells',
      'Lecture 4',
    ])
  ).toEqual([
    ['Genes', '1'],
    ['Supplementary Lecture 1: Cancer', undefined],
    ['Cells', '2'],
    ['Lecture 4', '4'],
  ]);
  expect(numbers(['Lecture 1A: Yoga', 'Lecture 2A: Dharma', 'Lecture 1B: Work', 'Rest'])).toEqual([
    ['Lecture 1A: Yoga', undefined],
    ['Lecture 2A: Dharma', undefined],
    ['Lecture 1B: Work', undefined],
    ['Rest', '4'],
  ]);
});

it('pairs transcripts whose titles are written a little differently, and no others', () => {
  const pairs = (videos: string[], transcripts: string[]) =>
    lectures([
      ...videos.map((title, i) => ({
        id: 'lecture-' + (i + 1),
        title,
        type: 'video' as const,
        url: 'https://example.org/' + i + '.mp4',
      })),
      ...transcripts.map((title, i) => ({
        id: 'transcript-' + (i + 1),
        title: title + ' - Transcript',
        type: 'transcript' as const,
        links: [{ language: 'English', url: 'https://example.org/' + i + '.pdf' }],
      })),
    ])
      .filter(r => r.item.type === 'video')
      .map(r => r.transcript?.id);
  expect(
    pairs(
      ['Lecture 1A: Why Yoga?', 'Lecture 2A: Dharma', 'Introduction - Part 2', 'Solids - 1'],
      [
        'Week 1: Lecture 1A: Why Yoga',
        'Introduction -  Part 02',
        'Week 1: Lecture 02 A: Dharma',
        'Solids - Part I',
      ]
    )
  ).toEqual(['transcript-1', 'transcript-3', 'transcript-2', 'transcript-4']);
  expect(
    pairs(
      ['Lecture 01 : PMMC Instrument (M)', 'Lecture 02 : Image Transforms', 'Lecture 3: Beams'],
      ['Lecture 01: PMMC Instruments (Main)', 'Lecture 02: Imagr Transforms', 'Week 1 : Lecture 3']
    )
  ).toEqual(['transcript-1', 'transcript-2', 'transcript-3']);
  expect(
    pairs(
      ['Fermi level in intrinsic semiconductors', 'Lecture 2: Protein', 'Lecture 3: Torsion'],
      [
        'Fermi level in extrinsic semiconductors',
        'Week 2: Lecture 12: Protein diets',
        'Lecture 3: Flexure',
      ]
    )
  ).toEqual([undefined, undefined, undefined]);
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
    video('lecture-5', 'Lecture 5 | Origin of the Earth'),
    video('lecture-6', 'Lecture-06.Instability of Flows'),
    video('lecture-7', 'Lecture 41: - Failure modes of composite materials'),
    video('lecture-8', 'Lecture 21: : Beams on Elastic Foundation'),
  ]);
  expect(rows.map(r => r.title)).toEqual([
    'Introduction',
    'Early development of flights',
    'Types of Mooring Masts',
    'Lecture-04-05',
    'Origin of the Earth',
    'Instability of Flows',
    'Failure modes of composite materials',
    'Beams on Elastic Foundation',
  ]);
});

it('formats pipeline transcript language labels for display', () => {
  expect(languageLabel('english-Verified')).toBe('English');
  expect(languageLabel('English-Verified')).toBe('English');
  expect(languageLabel('english-Unverified')).toBe('English (unverified)');
  expect(languageLabel('punjabi')).toBe('Punjabi');
  expect(languageLabel('')).toBe('');
});

/** Real courses as [code, name, teacher, institute, questions, enrolments]. */
const taken = [
  [
    '106105166',
    'Introduction to Internet of Things',
    'Prof. Sudip Misra',
    'IIT Kharagpur',
    192,
    127972,
  ],
  [
    '108108098',
    'Design for internet of things',
    'Prof. T V Prabhakar',
    'IISc Bangalore',
    80,
    17140,
  ],
  [
    '106105175',
    'Data Base Management System',
    'Prof. Partha Pratim Das',
    'IIT Kharagpur',
    74,
    47404,
  ],
  [
    '106106220',
    'Introduction to Database Systems',
    'Prof. Sreenivasa Kumar',
    'IIT Madras',
    158,
    28834,
  ],
  [
    '106106139',
    'Introduction to Machine Learning',
    'Prof. Balaraman Ravindran',
    'IIT Madras',
    0,
    42272,
  ],
  [
    '106105152',
    'Introduction to Machine Learning - IITKGP',
    'Prof. Sudeshna Sarkar',
    'IIT Kharagpur',
    72,
    31457,
  ],
  [
    '106106198',
    'Machine Learning for Engineering and science applications',
    'Prof. Balaji Srinivasan',
    'IIT Madras',
    87,
    10665,
  ],
  [
    '126105021',
    'Machine Learning For Soil And Crop Management',
    'Prof. Somsubhra Chakraborty',
    'IIT Kharagpur',
    100,
    2000,
  ],
  ['106106247', 'Machine Learning (Ml) In Hindi', 'Prof. Anubha Gupta', 'IIIT Delhi', 82, 2422],
  ['106106184', 'Deep Learning - IIT Ropar', 'Prof. Sudarshan Iyengar', 'IIT Ropar', 91, 25419],
  [
    '106106182',
    'The Joy of Computing using Python',
    'Prof. Sudarshan Iyengar',
    'IIT Ropar',
    94,
    63337,
  ],
  ['106107220', 'Data Analytics with Python', 'Prof. A Ramesh', 'IIT Roorkee', 120, 62142],
  ['106105167', 'Cloud Computing', 'Prof. Soumya Kanti Ghosh', 'IIT Kharagpur', 90, 99779],
  [
    '106104182',
    'Cloud Computing and Distributed Systems',
    'Prof. Rajiv Misra',
    'IIT Patna',
    90,
    16266,
  ],
  ['106105191', 'Programming In Java', 'Prof. Debasis Samanta', 'IIT Kharagpur', 94, 91992],
  [
    '106105171',
    'Problem Solving through Programming in C',
    'Prof. Anupam Basu',
    'IIT Kharagpur',
    92,
    13486,
  ],
  ['111107104', 'Nonlinear programming', 'Prof. S. K. Gupta', 'IIT Roorkee', 60, 900],
  [
    '110104513',
    'Advanced R Programming for Data Analytics in Business',
    'Prof. Abhinava Tripathi',
    'IIT Kanpur',
    111,
    10285,
  ],
  ['110106145', 'Organizational Behaviour', 'Prof. M. P. Ganesh', 'IIT Hyderabad', 100, 10268],
  [
    '109107740',
    'Advance Course in Organizational Behavior',
    'Prof. Pooja Garg',
    'IIT Roorkee',
    111,
    2951,
  ],
  ['122105020', 'Human Resource Management-I', 'Prof. K. Srivastava', 'IIT Kharagpur', 0, 0],
  [
    '110105069',
    'Principles Of Human Resource Management',
    'Prof. Aradhna Malik',
    'IIT Kharagpur',
    74,
    13027,
  ],
  [
    '109109999',
    'प्रमुख हिंदी कहानियां और भारतीय समाज',
    'Prof. Shri Prakash Shukla',
    'IIT (BHU) Varanasi',
    0,
    3319,
  ],
] as const;
const popular = taken.map(([code, name, professor, institute, questionCount, popularity]) => ({
  code,
  name,
  professor,
  institute,
  questionCount,
  popularity,
  videoCount: 1,
  transcriptCount: 0,
}));

it.each([
  ['iot', '106105166'],
  ['dbms', '106105175'],
  ['ml', '106105152'],
  ['machine learning', '106105152'],
  ['machine learning iitkgp', '106105152'],
  ['machine learning hindi', '106106247'],
  ['machine lerning', '106105152'],
  ['cloud computng', '106105167'],
  ['computing cloud', '106105167'],
  ['c programming', '106105171'],
  ['r programming', '110104513'],
  ['hrm', '110105069'],
  ['human resource management', '110105069'],
  ['organizational behavior', '110106145'],
  ['organisational behaviour', '110106145'],
  ['iit ropar', '106106182'],
  ['dr ramesh data analytics', '106107220'],
  ['हिन्दी', '106106247'],
  ['कहानियां हिन्दी', '109109999'],
  ['nptel java assignment 5', '106105191'],
  ['iot week 1 assignment answers jan 2026', '106105166'],
])('puts the course most students mean first for "%s"', (query, code) => {
  expect(searchCatalog(popular, query)[0]?.code).toBe(code);
});

it('puts a popular course that holds the word ahead of a rare one that starts with it', () => {
  const rare = {
    ...courses[0],
    code: '103105782',
    name: 'Introduction to Python and Petroleum Data Analytics',
    questionCount: 0,
    popularity: 2603,
  };
  expect(searchCatalog([rare, ...popular], 'python').at(-1)?.code).toBe(rare.code);
});

it('gives the same results once the courses are prepared', () => {
  vi.useFakeTimers();
  const rows = popular.map(c => ({ ...c }));
  prepareSearch(rows);
  vi.runAllTimers();
  vi.useRealTimers();
  for (const query of ['ml', 'cloud computng', 'iit ropar'])
    expect(searchCatalog(rows, query)).toEqual(searchCatalog(popular, query));
});

it('yields between slices when search preparation hits its time budget', () => {
  vi.useFakeTimers();
  let now = 0;
  const spy = vi.spyOn(performance, 'now').mockImplementation(() => (now += 15));
  const rows = popular.slice(0, 5).map(c => ({ ...c }));
  prepareSearch(rows);
  expect(vi.getTimerCount()).toBe(1);
  vi.runAllTimers();
  spy.mockRestore();
  vi.useRealTimers();
  expect(searchCatalog(rows, 'cloud computng')[0]?.code).toBe(
    searchCatalog(popular.slice(0, 5), 'cloud computng')[0]?.code
  );
});

it('skips indexing courses for an empty or pasted-question search', () => {
  const [sample] = courses;
  let reads = 0;
  const guarded = {
    ...sample,
    get name() {
      reads++;
      return sample.name;
    },
  };
  expect(searchCatalog([guarded], '')).toEqual([]);
  expect(searchCatalog([guarded], 'word '.repeat(35))).toEqual([]);
  expect(reads).toBe(0);
});

it('keeps the course on screen while the words around it are typed', () => {
  for (const query of ['iot week 3 answers 2025', 'java assignment 5 solutions']) {
    const first = searchCatalog(popular, query)[0]?.code;
    for (let end = query.indexOf(' '); end <= query.length; end++)
      expect(searchCatalog(popular, query.slice(0, end))[0]?.code).toBe(first);
  }
  expect(namesNoCourse('week 3 answers')).toBe(true);
  expect(namesNoCourse('week 3 java')).toBe(false);
});

it('sorts courses with lectures only after courses with questions', () => {
  const codes = (sort: 'popular' | 'questions') =>
    sortCourses(popular.slice(0, 6), sort).map(c => c.code);
  expect(codes('popular')).toEqual([
    '106105166',
    '106105175',
    '106105152',
    '106106220',
    '108108098',
    '106106139',
  ]);
  expect(codes('questions')[0]).toBe('106105166');
  expect(codes('questions').at(-1)).toBe('106106139');
  const tied = [
    { ...courses[0], code: '101104546', questionCount: 120, popularity: 1249 },
    { ...courses[0], code: '106107220', questionCount: 120, popularity: 62142 },
  ];
  expect(sortCourses(tied, 'questions').map(c => c.code)).toEqual(['106107220', '101104546']);
  const zeroPop = [
    { ...courses[0], code: '101101001', questionCount: 24, popularity: 0 },
    { ...courses[0], code: '106105001', questionCount: 120, popularity: 0 },
  ];
  expect(sortCourses(zeroPop, 'popular').map(c => c.code)).toEqual(['106105001', '101101001']);
});

it('a page that differs only in its query is not fetched ahead', () => {
  const here = 'https://nptelprep.in/courses?sort=popular&show=100';
  expect(worthFetching('/courses?sort=popular&show=160', here)).toBe(false);
  expect(worthFetching('/courses/106106126', here)).toBe(true);
  const cards = 'https://nptelprep.in/courses/106106126/flashcards?week=1';
  expect(worthFetching('/courses/106106126/flashcards?week=2', cards)).toBe(false);
});
it('reads where a page was left from the history entry, for a Back that arrives late', () => {
  expect(savedPlace({ __vinext_scrollX: 0, __vinext_scrollY: 2728 })).toBe(2728);
  expect(savedPlace({ place: 616 })).toBe(616);
  expect(savedPlace({ place: 616, __vinext_scrollY: 0 })).toBe(0);
  expect(savedPlace({ place: undefined })).toBeUndefined();
  expect(savedPlace({ __vinext_scrollY: 'x' })).toBeUndefined();
  expect(savedPlace({})).toBeUndefined();
  expect(savedPlace(null)).toBeUndefined();
});

it('draws the whole list for a page that the router shows at once after Back', () => {
  for (const [event, whole] of [
    [{ type: 'popstate' }, true],
    [{ type: 'click' }, false],
    [undefined, false],
  ] as const) {
    vi.stubGlobal('window', { event });
    expect(isRestoring()).toBe(whole);
  }
  vi.unstubAllGlobals();
});

it('writes counts the Indian way', () => {
  expect(many(1, 'course')).toBe('1 course');
  expect(many(999, 'question')).toBe('999 questions');
  expect(many(123456, 'question')).toBe('1,23,456 questions');
});
