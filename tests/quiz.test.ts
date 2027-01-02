import { describe, it, expect } from 'vitest';
import type { TypedAnswer } from '@/lib/course-data';
import { courses } from './fixtures';
import {
  answerText,
  blankName,
  gradable,
  grade,
  lostWeek,
  markable,
  needsContext,
  practiceWeek,
  questionId,
  selectQuiz,
  toggleOption,
} from '@/lib/quiz';
import { packWeeks, unpackWeeks } from '@/lib/progress';
import { versioned } from '@/lib/question-version';

const assignments = courses[0].assignments;
const [single, multiple] = assignments[0]?.questions ?? [];
if (single?.kind !== 'choice' || multiple?.kind !== 'choice')
  throw new Error('Missing choice fixture');
const numbered = (number: number) => ({ ...single, number, text: 'Question ' + number });
it('replaces a radio choice, toggles checkboxes and grades exact sets only', () => {
  expect(toggleOption(single, [2], 1)).toEqual([1]);
  expect(grade(single, { selectedOptions: [1], text: '' })).toBe(true);
  const selected = toggleOption(multiple, [2], 0);
  expect(grade(multiple, { selectedOptions: selected, text: '' })).toBe(true);
  expect(grade(multiple, { selectedOptions: toggleOption(multiple, selected, 0), text: '' })).toBe(
    false
  );
  expect(grade(multiple, { selectedOptions: [0, 1, 2], text: '' })).toBe(false);
});

it('takes either answer when a question with round buttons accepts two', () => {
  const either = { ...single, answers: single.options.slice(0, 2).map(o => o.label) };
  const pick = (...selectedOptions: number[]) => grade(either, { selectedOptions, text: '' });
  expect([pick(0), pick(1), pick(2), pick()]).toEqual([true, true, false, false]);
  expect(answerText(either)).toContain(' or ');
});
it('grades typed alternatives and omits single-option questions', () => {
  const quiz = selectQuiz(assignments, { weeks: '2' });
  expect(quiz.questions).toHaveLength(1);
  if (!quiz.questions[0]) throw new Error('Missing typed question');
  expect(grade(quiz.questions[0], { selectedOptions: [], text: ' Eight ' })).toBe(true);
  expect(grade(quiz.questions[0], { selectedOptions: [], text: '7' })).toBe(false);
});

it('plays the same questions in Practice and weekly quizzes and rejects empty weeks', () => {
  const course = courses[0];
  expect(practiceWeek(course, '2')?.questions.map(q => q.number)).toEqual(
    selectQuiz(assignments, { weeks: '2' }).questions.map(q => q.number)
  );
  const empty = { ...course, weeks: [3] };
  expect(practiceWeek(empty, undefined)).toBeNull();
  expect(practiceWeek(empty, '3')).toBeNull();
  expect(practiceWeek(empty, '1')).toBeNull();
});

it('defaults to the first playable week and skips empty weeks between lessons', () => {
  const unusable = multiple.options.slice(0, 1);
  const course = {
    ...courses[0],
    weeks: [0, 1, 2, 3],
    assignments: [
      { week: 0, title: '', questions: [{ ...multiple, options: unusable }] },
      ...assignments,
      { week: 3, title: '', questions: [] },
    ],
  };
  expect(practiceWeek(course, undefined)?.week).toBe(1);
  expect(practiceWeek(course, '0')).toBeNull();
  expect(practiceWeek(course, '3')).toBeNull();
});

it('selects only requested mistakes and limits custom quizzes', () => {
  const many = [
    {
      week: 1,
      title: 'week',
      questions: Array.from({ length: 40 }, (_, i) => numbered(i + 1)),
    },
  ];
  expect(selectQuiz(many, { count: '20' }).questions).toHaveLength(20);
  expect(selectQuiz(many, { review: 'bad' }).questions).toHaveLength(0);
  expect(selectQuiz(many, { count: 'all' }).questions).toHaveLength(40);
  const { questions } = selectQuiz(many, { review: '1-33' });
  expect(questions.map(q => q.number)).toEqual([33]);
});

it('keeps dependent questions in their week and in mistakes but skips them in mixed quizzes', () => {
  const questions = [
    'Using the data from Question 8, find x',
    'In the above question, what changes?',
    'For the previous problem, find y',
    'Question 4: Count the items.',
    'What is the previous value?',
    'Question 6 has two parts.',
  ].map((text, i) => ({ ...single, number: i + 1, text }));
  const group = [{ week: 1, title: '', questions }];
  expect(
    selectQuiz(group, { count: 'all' })
      .questions.map(q => q.number)
      .sort()
  ).toEqual([4, 5, 6]);
  expect(selectQuiz(group, { review: '1-1,1-2,1-3' }).questions).toHaveLength(3);
  expect(practiceWeek({ ...courses[0], assignments: group }, '1')?.questions).toMatchObject(
    questions
  );
});

it('gives the whole week in order when each of its questions needs another', () => {
  const questions = Array.from({ length: 12 }, (_, i) => ({
    ...single,
    number: i + 1,
    text: 'Using the data from Question ' + (i + 2) + ', find x',
  }));
  const group = [{ week: 3, title: '', questions }];
  const numbers = (count: string) =>
    selectQuiz(group, { weeks: '3', count }).questions.map(q => q.number);
  expect(numbers('10')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect(numbers('all')).toHaveLength(12);
});

it('draws a stable set in order for each attempt', () => {
  const group = [
    {
      week: 1,
      title: '',
      questions: Array.from({ length: 60 }, (_, i) => numbered(i + 1)),
    },
  ];
  const draw = (attempt: string) => selectQuiz(group, { attempt }).questions.map(q => q.number);
  const a = draw('4ea12345');
  expect(draw('4ea12345')).toEqual(a);
  expect(draw('4ea12346')).not.toEqual(a);
  expect(new Set(a).size).toBe(10);
});

it('asks a question once when a course sets it again in another week', () => {
  const again = {
    ...single,
    number: 7,
    options: single.options.map(o => ({ ...o, text: o.text + '.' })).toReversed(),
  };
  const lookalike = { ...single, number: 8, answers: ['A'] };
  const group = [
    { week: 1, title: '', questions: [single] },
    { week: 2, title: '', questions: [again, lookalike] },
  ];
  for (const attempt of ['4ea12345', '4ea12346', '4ea12347']) {
    const { questions } = selectQuiz(group, { count: 'all', attempt });
    expect(questions).toHaveLength(2);
    expect(questions.map(q => q.number)).toContain(8);
  }
  expect(selectQuiz(group, { ids: '1-1,2-7' }).questions).toHaveLength(2);
});

it('uses the input mode even if a checkbox question has one correct label', () => {
  const q = { ...single, multiple: true };
  expect(toggleOption(q, [1], 2)).toEqual([1, 2]);
  const broken = { ...q, options: q.options.slice(1, 2) };
  expect(gradable(broken)).toBe(false);
  expect(grade(broken, { selectedOptions: [0], text: '' })).toBe(false);
  expect(
    gradable({
      ...single,
      text: '',
      figures: [
        { key: 'figures/' + 'a'.repeat(64) + '.webp', width: 10, height: 10, alt: 'Chart' },
      ],
    })
  ).toBe(true);
});
it('accepts decimal equivalents, closed ranges and case-insensitive words', () => {
  const q = {
    kind: 'text' as const,
    text: 'Test',
    number: 1,
    answers: [
      { type: 'number' as const, value: 250 },
      { type: 'range' as const, min: -1, max: 0 },
      { type: 'text' as const, value: ' Yes ' },
    ],
  };
  for (const text of ['250', '250.0', ' 250 ', '-1', '-.25', '0', ' yes '])
    expect(grade(q, { text, selectedOptions: [] })).toBe(true);
  for (const text of ['1', '0xfa', '', ' ', '250xyz', 'Infinity', '-1.01'])
    expect(grade(q, { text, selectedOptions: [] })).toBe(false);
  expect(answerText(q)).toContain('any number from -1 to 0');
});
it('rejects duplicate, partial and non-decimal query values', () => {
  expect(selectQuiz(assignments, { weeks: ['1', '2'] }).questions).toEqual([]);
  expect(selectQuiz(assignments, { weeks: '1,bad' }).questions).toEqual([]);
  expect(selectQuiz(assignments, { count: '1.3' }).questions).toEqual([]);
});

it('grades grouped decimals, Unicode signs and text with variable whitespace', () => {
  const check = (value: number | string, text: string) =>
    grade(
      {
        kind: 'text',
        number: 1,
        text: 'Test',
        answers: [typeof value === 'string' ? { type: 'text', value } : { type: 'number', value }],
      },
      { text, selectedOptions: [] }
    );
  for (const text of ['1,00,000', '100,000', '100\u00a0000', '100000.0'])
    expect(check(100000, text)).toBe(true);
  expect(check(-1000, ' − 1,000 ')).toBe(true);
  expect(check(' New   Delhi ', 'new\u00a0 Delhi')).toBe(true);
  expect(check('[2, 1, 0]', '[2,1,0]')).toBe(true);
  expect(check('[2, 1, 0]', '[2, 1, 1]')).toBe(false);
  expect(check("(Q+R)'", "( Q + R ) '")).toBe(true);
  expect(check("(Q+R)'", '(Q + R)')).toBe(false);
  expect(check('ln(n)', 'ln (n)')).toBe(true);
  expect(check(0.333, '0.3333')).toBe(true);
  expect(check(0.333, '0.3325')).toBe(true);
  expect(check(0.333, '0.3335')).toBe(false);
  expect(check(0.333, '0.33')).toBe(false);
  expect(check(-0.333, '−0.3333')).toBe(true);
  expect(check(1.2e-7, '1.201e-7')).toBe(true);
  expect(check(1000, '1,000.01')).toBe(false);
  expect(check(1000, '1,0,00')).toBe(false);
  expect(check(1000, '1 0 00')).toBe(false);
});

it('reads units, fractions and powers of ten, and rejects a unit the question did not ask for', () => {
  const check = (text: string, answer: TypedAnswer, typed: string) =>
    grade(
      { kind: 'text', number: 1, text, answers: [answer] },
      { text: typed, selectedOptions: [] }
    );
  const load = 'A 2 m bar carries a load. Find the elongation (in mm).';
  const number = { type: 'number' as const, value: 8.5 };
  for (const typed of ['8.5', '8.5 mm', '8.5mm', '17/2', '0.85 x 10^1', '85×10⁻¹', '= 8.50'])
    expect(check(load, number, typed)).toBe(true);
  for (const typed of ['8.5 m', '8.5 to 9', '8.5 8.5', '17/0', '8', '8.5 mm\\', '8.5 m$'])
    expect(check(load, number, typed)).toBe(false);
  const range = { type: 'range' as const, min: 70, max: 75 };
  expect(check('The phase shift (in degrees) is', range, '72°')).toBe(true);
  expect(check('The share in percent is', range, '72 %')).toBe(true);
  expect(check('The inductance in $\\mu\\text{H}$ is', range, '72 µH')).toBe(true);
  expect(check('The spring force is ____ kN', range, '72 KN')).toBe(true);
  expect(check('The spring force is ____ kN', range, '72 N')).toBe(false);
});

it('compares a number stored as text by value, and takes short forms of true and no', () => {
  const check = (value: string, typed: string) =>
    grade(
      { kind: 'text', number: 1, text: 'Test', answers: [{ type: 'text', value }] },
      { text: typed, selectedOptions: [] }
    );
  expect(check('14.14 mm', '14.14')).toBe(true);
  expect(check('14.14 mm', '14.142 mm')).toBe(true);
  expect(check('14.14 mm', '14.14 cm')).toBe(false);
  expect(check('0.0042', '.0042')).toBe(true);
  expect(check('True', 't')).toBe(true);
  expect(check('True', 'f')).toBe(false);
  expect(check('No', 'no.')).toBe(true);
  expect(check('[2, 1, 0]', '2,1,0')).toBe(true);
  expect(check('decreases', 'd')).toBe(false);
});

it('keeps the endings and umlauts of an answer in German', () => {
  const check = (text: string, value: string, typed: string) =>
    grade(
      { kind: 'text', number: 1, text, answers: [{ type: 'text', value }] },
      { text: typed, selectedOptions: [] }
    );
  const exercise = 'Ergänzen Sie: Wir ___ nach Hause und er ___ mit dem Bus.';
  for (const [value, typed] of [
    ['dieses', 'Dieses.'],
    ['dürfen', 'duerfen'],
    ['dürfen', 'du\u0308rfen'],
    ['heißt', 'heisst'],
    ['das Knie', 'das-knie'],
    ['gehen, fährt', 'gehen; faehrt'],
  ] as const)
    expect(check(exercise, value, typed)).toBe(true);
  for (const [value, typed] of [
    ['dieses', 'diese'],
    ['fährt', 'fahrt'],
    ['gehen, fährt', 'gehen, fahrt'],
  ] as const)
    expect(check(exercise, value, typed)).toBe(false);
  // A name in an English question is still taken without them.
  expect(check('Which theorem did von Neumann know?', 'Gödel', 'Godel')).toBe(true);
  expect(check('Write a table in German.', 'der Tisch', 'Tisch')).toBe(false);
  expect(check('Wie heißen die Zimmer?', 'die Küche', 'die Kuche')).toBe(false);
});

it('marks a German answer the same way in the saved progress of a course', () => {
  const questions = versioned([
    {
      kind: 'text',
      number: 1,
      text: 'Ergänzen Sie: Er ___ mit dem Bus.',
      answers: [{ type: 'text', value: 'fährt' }],
    },
  ]).map(q => markable(q, 1));
  const indexed = [{ week: 1, ids: questions.map(questionId), questions }];
  const question = unpackWeeks(packWeeks(indexed))[0]?.questions[0];
  if (!question) throw new Error('Missing unpacked question');
  expect(grade(question, { selectedOptions: [], text: 'Faehrt' })).toBe(true);
  expect(grade(question, { selectedOptions: [], text: 'fahrt' })).toBe(false);
});

it('shows a German answer once, the way a book prints it', () => {
  const shown = (...values: string[]) =>
    answerText({
      kind: 'text',
      number: 1,
      text: 'Ergänzen Sie mit Artikel.',
      answers: values.map(value => ({ type: 'text', value })),
    });
  expect(shown('muessen', 'müssen')).toBe('müssen');
  expect(shown('gross', 'groß')).toBe('groß');
  expect(shown('dieStiefel', 'die Stiefel', 'die-Stiefel')).toBe('die Stiefel');
  expect(shown('die Cafés', 'die Cafes')).toBe('die Cafés');
  expect(shown('billig', 'guenstig', 'günstig')).toBe('billig or günstig');
  expect(shown('fangen-an')).toBe('fangen-an');
});

it('takes letters, lists and words with other separators, and nothing in another order', () => {
  const check = (value: string, typed: string) =>
    grade(
      { kind: 'text', number: 1, text: 'Test', answers: [{ type: 'text', value }] },
      { text: typed, selectedOptions: [] }
    );
  for (const [value, typed] of [
    ['B', '(b)'],
    ['a', 'A)'],
    ['TFTFT', 'T, F, T, F, T'],
    ['CD', 'c d'],
    ['1,2,4,3', '1 2 4 3'],
    ['x=2 ,y =1', 'x = 2, y = 1'],
    ['Risk assessment', 'risk-assessment'],
    ['Schrodinger', 'Schrödinger'],
    ['vapor pressure', 'Vapour pressure'],
    ['Digitization', 'digitisation'],
    ['Auto-regressive', 'autoregressive'],
    ['Miranda v. Arizona', 'Miranda v Arizona'],
    ['0.1-10', '0.1 - 10'],
    ['[2, 1, 0]', '[2, 1, 0].'],
    ['B', 'b. 10 N'],
    ['B', 'Option B'],
    ['zero', '0'],
    ['1', 'one'],
    ['infinity', '∞'],
    ['infinity', 'infinite'],
  ] as const)
    expect(check(value, typed)).toBe(true);
  for (const [value, typed] of [
    ['B', 'c)'],
    ['TFTFT', 'T, F, T, T, F'],
    ['B', 'c. 10 N'],
    ['B', 'b12'],
    ['0.1-10', '0.110'],
    ['20 7 5', '2075'],
    ['zero', '1'],
    ['1', 'two'],
    ['infinity', '1000'],
    ['CD', 'D, C'],
    ['CD', 'C'],
    ['1,2,4,3', '1 2 3 4'],
    ['1,2,4,3', '1243'],
    ['x=2 ,y =1', 'x = 1, y = 2'],
  ] as const)
    expect(check(value, typed)).toBe(false);
});

it('takes an answer in any usual form of the unit or power of ten', () => {
  const check = (text: string, value: number | string, typed: string) =>
    grade(
      {
        kind: 'text',
        number: 1,
        text,
        answers: [typeof value === 'string' ? { type: 'text', value } : { type: 'number', value }],
      },
      { text: typed, selectedOptions: [] }
    );
  for (const typed of ['60 kNm', '60 kN-m', '60 kN m', '60 kN·m'])
    expect(check('Find the moment in kN-m unit.', 60, typed)).toBe(true);
  expect(check('Find the current in Ampere at 230 V.', 5.2, '5.2 A')).toBe(true);
  expect(check('Find the current in Ampere at 230 V.', 5.2, '5.2 V')).toBe(false);
  expect(check('Find the active power $P$ (W).', 4800, '4800 watts')).toBe(true);
  expect(check('The cathode is at 3.4 V. What is the voltage?', 2.2, '2.2 V')).toBe(true);
  expect(check('The cathode is at 3.4 V. What is the voltage?', 2.2, '2.2 mV')).toBe(false);
  for (const typed of ['10^3', '10³', 'k = 1000']) expect(check('Find k.', 1000, typed)).toBe(true);
  expect(check('Find n.', '-2147483648', '−2^31')).toBe(true);
  const density = 'The concentration is ____$\\times10^{12}\\ \\mathrm{cm}^{-3}$.';
  for (const typed of ['250', '250 x 10^12', '2.5e14 cm^-3'])
    expect(check(density, 250, typed)).toBe(true);
  expect(check(density, 250, '2.5e13')).toBe(false);
  expect(check('What is the probability?', 0.65, '65%')).toBe(true);
  expect(check('What is the error (%)?', 0.1, '10%')).toBe(false);
  expect(check('Which grippers are these?', 'chopstick', 'Chopsticks')).toBe(true);
  expect(check('What is its role?', 'Amplifier', 'an amplifier')).toBe(true);
  for (const typed of ['2.5 x 10^(-3)', '2.5 * 10^(-3)', '−2.5 × 10^(-3)'])
    expect(check('Find x.', typed.startsWith('−') ? -0.0025 : 0.0025, typed)).toBe(true);
  expect(check('Find x.', 1e-4, '10^(-4)')).toBe(true);
  for (const typed of ['260 K', '260K', '260 kelvin'])
    expect(check('Provide any one temperature value (in Kelvin).', 260, typed)).toBe(true);
  for (const typed of ['25 °C', '25°C', '25 deg C', '25 C'])
    expect(check('Find temperature (in $^\\circ\\text{C}$).', 25, typed)).toBe(true);
  expect(check('Find temperature (in degree Celsius).', 25, '25 °C')).toBe(true);
  expect(check('Find temperature (in Kelvin).', 260, '260 °C')).toBe(false);
  for (const typed of ['9.8 m/s^2', '9.8 m s^-2', '9.8 m/s2'])
    expect(check('Find acceleration (in $\\mathrm{m\\,s^{-2}}$).', 9.8, typed)).toBe(true);
  expect(check('Find torque (in $\\text{kN}\\cdot\\text{m}$).', 60, '60 kN-m')).toBe(true);
  for (const typed of ['808.64 hrs', '808.64 h'])
    expect(check('Calculate the mean lifetime (in hours).', 808.64, typed)).toBe(true);
  expect(check('The strain (in $\\mu\\varepsilon$) is:', 300, '300 με')).toBe(true);
  expect(check('Find mass (in kg).', 50, '50 kilograms')).toBe(true);
  const elongation = 'Change in length of side $AD$ (in $\\times 10^{-3}$ mm) due to distortion';
  for (const typed of [
    '14',
    '14 mm',
    '14 x 10^-3',
    '14 x 10^(-3)',
    '14 x 10^-3 mm',
    '0.014',
    '0.014 mm',
  ])
    expect(check(elongation, 14, typed)).toBe(true);
  expect(check(elongation, 14, '14 cm')).toBe(false);
  for (const typed of ['25', '25e-6', '25 x 10^-6', '0.000025'])
    expect(check('What is the curvature in $10^{-6}$/mm?', 25, typed)).toBe(true);
  for (const typed of ['7 rad', '0.07', '0.07 rad', '7 x 10^-2 rad'])
    expect(check('Average shear strain (in $\\times 10^{-2}$ rads).', 7, typed)).toBe(true);
  const flux = 'Numerical Answer Type question: _________ x $10^{15}$ molecules/cm$^2$/s';
  for (const typed of ['1.45', '1.45e15', '1.45 x 10^15', '1.45e15 molecules/cm^2/s'])
    expect(check(flux, 1.45, typed)).toBe(true);
  for (const typed of ['6 dB', '6 decibels'])
    expect(check('Calculate the increase in power density (in terms of dB).', 6, typed)).toBe(true);
  expect(check('What is the bandwidth (in terms of PRBs)?', 104, '104 PRBs')).toBe(true);
  expect(check('The magnetic field strength is ------------- T', 1.49, '1.49 tesla')).toBe(true);
  expect(check('The capacitance is ______ pF', 0.15, '0.15 picofarads')).toBe(true);
  expect(check('The capacitance is ______ µF', 67, '67 microfarads')).toBe(true);
  expect(check('The inductance is ______ mH', 4, '4 millihenry')).toBe(true);
  const split = 'With 90 % ortho-xylene in the bottom, find the split fraction (in a decimal).';
  expect(check(split, 0.47, '47%')).toBe(true);
  expect(check(split, 0.47, '0.47%')).toBe(false);
  for (const typed of ['–320', '—320', '‒320', '‐320', '‑320', '−320'])
    expect(check('Find moment (in kN m).', -320, typed)).toBe(true);
  for (const typed of [
    '3.6e-10',
    '3.6e–10',
    '3.6 e-10',
    '3.6e -10',
    '3.6 x 10^-10',
    '3.6 × 10^–10',
    '3.6×10⁻¹⁰',
    '3.6 × 10^⁻¹⁰',
  ])
    expect(check('Find wavelength.', 3.6e-10, typed)).toBe(true);
  for (const typed of ['High–Pass Filter', 'High—Pass Filter', 'high pass filter'])
    expect(check('Name the filter.', 'High-Pass Filter', typed)).toBe(true);
  for (const typed of ['1,239,362', '1,239,362 mm^3', '1,239,362 mm3', '1239362 mm³'])
    expect(check('What is the rotor volume (in cubic mm)?', 1239362, typed)).toBe(true);
  for (const typed of ['50 m^2', '50 m2', '50 m²'])
    expect(check('Find the area (in square meters).', 50, typed)).toBe(true);
  expect(check('Find cut-off frequency (in GHz).', 3.5, '3.5 gigahertz')).toBe(true);
  for (const typed of ['60 km/h', '60 km per hour', '60 kilometres per hour', '60.'])
    expect(check('Find the speed (in km/h).', 60, typed)).toBe(true);
  expect(check('Find the speed (in km/h).', 60, '60 metres per second')).toBe(false);
  expect(check('The slot angle is ______degree.', 10, '10 degrees')).toBe(true);
  expect(check('The flow (in $\\frac{\\text{m}^{2}}{\\text{s}}$) is', 6, '6 m^2/s')).toBe(true);
  expect(check('Find the pressure (in mm of Hg).', 630, '630 mm of Hg')).toBe(true);
  expect(check('How many roots does it have?', 4, 'Four')).toBe(true);
  expect(check('How many roots does it have?', 4, 'five')).toBe(false);
  const bField = 'Find the magnetic flux density. (Answer in the order of $10^{-7}$ Tesla).';
  for (const typed of ['2083', '2083 x 10^-7', '2083e-7', '2083e-7 T', '2083 T'])
    expect(check(bField, 2083, typed)).toBe(true);
  expect(
    answerText({
      kind: 'text',
      number: 1,
      text: 'Find phase.',
      answers: [
        { type: 'text', value: 'mπ' },
        { type: 'text', value: 'm*pi' },
        { type: 'text', value: 'mπ' },
      ],
    })
  ).toBe('mπ or m*pi');
  expect(
    answerText({
      kind: 'text',
      number: 1,
      text: 'Submit the row.',
      answers: [
        { type: 'text', value: '0,4,5,3,6' },
        { type: 'text', value: '0, 4, 5, 3, 6' },
      ],
    })
  ).toBe('0,4,5,3,6');
});

describe('typed answers a teacher would take', () => {
  const N = (value: number): TypedAnswer => ({ type: 'number', value });
  const R = (min: number, max: number): TypedAnswer => ({ type: 'range', min, max });
  const X = (value: string): TypedAnswer => ({ type: 'text', value });
  const each = (text: string, answer: TypedAnswer, right: string[], wrong: string[]) => {
    const check = (typed: string) =>
      grade(
        { kind: 'text', number: 1, text, answers: [answer] },
        { text: typed, selectedOptions: [] }
      );
    expect(right.filter(typed => !check(typed))).toEqual([]);
    expect(wrong.filter(check)).toEqual([]);
  };
  it('reads a number with what people put around it', () => {
    each(
      'Find x.',
      N(1234),
      ['१२३४', '௧௨௩௪', 'Ans: 1234', 'answer = 1234', 'x: 1234', '1234 only', '1.234 × 10**3'],
      ['1234x', '1234 5678', '1,23,4', '-', '.', 'abc']
    );
    each('Find x.', N(-5), ['(-5)', 'minus 5', 'negative 5', '−5'], ['5', '(5)', 'plus 5']);
    each('Find x.', N(0.5), ['½', '0,5', '.5'], ['5', '0,6', '05']);
    each('Find x.', N(1.5), ['1½', '1 1/2', '3/2', '1,5'], ['1/2', '11/2', '15']);
    each('Find x.', N(5.5), ['5½', '11/2'], ['1 1/2', '1½']);
    each('Find x.', N(0.001), ['10**-3', '10⁻³', '1e-3'], ['10^3', '0.01']);
  });
  it('reads money, and lakhs and crores', () => {
    each(
      'Find the cost in rupees.',
      N(500),
      ['Rs 500', '₹500', 'Rs. 500', '500 Rs', 'INR 500', '500/-', 'Rs. 500/-', '500 rupees'],
      ['$500', 'Rs 5', '500 crore']
    );
    each(
      'Find the profit in crores of rupees.',
      N(4),
      ['4', '4 crore', 'Rs 4 crores', '₹4 cr'],
      ['4 lakh', '400 crore']
    );
    each(
      'A plant costs Rs 10,00,000. Find its value after a year.',
      N(900000),
      ['9 lakh', 'Rs 9 lakhs', '₹9,00,000/-'],
      ['9', '9 crore', 'Rs 90,000']
    );
    each('The price in dollars is', N(500), ['$500', '500 USD'], ['Rs 500']);
    each('Take Rs = 5 Ω. Find the gain.', N(4), ['4'], ['Rs 4']);
  });
  it('knows more names of a unit, and no other unit', () => {
    each(
      'Find the speed (in m/s).',
      N(8),
      ['8 m/s', '8 ms^-1', '8 m s-1', '8 mps'],
      ['8 m', '8 s', '8 km/h']
    );
    each('Find the speed in km/h.', N(8), ['8 kmph', '8 kph', '8 km/hr'], ['8 km', '8 m/s']);
    each('Find the stress in N/mm².', N(8), ['8 MPa', '8 N/sq.mm'], ['8 N', '8 kPa']);
    each('The volume (in litres) is', N(8), ['8 L', '8 ltr', '8 ltrs'], ['8 mL']);
    each('The mass in grams is', N(8), ['8 g', '8 gm', '8 gms'], ['8 kg']);
    each('Find the life in years.', N(8), ['8 yrs', '8 year'], ['8 days']);
    each('AX will become', X('0032H'), ['0032 h', '0032H'], ['0032', '32H']);
    each('The temperature is $60^oC$. Find the other in $^oC$.', N(8), ['8 ºC', '8 oC'], ['8 K']);
    each('The spacing in Å is', N(8), ['8 Å', '8 angstroms'], ['8 nm']);
  });
  it('marks a long question without making the student wait', () => {
    const start = performance.now();
    each('sides of 20 mm and '.repeat(100) + 'so on. 5', N(12), ['12'], ['12 V']);
    expect(performance.now() - start).toBeLessThan(300);
  });
  it('takes the usual unit when the question names none', () => {
    each('What is the Brewster angle?', R(56.3, 56.4), ['56.3°', '56.3 deg'], ['56.3 rad']);
    each('Find the voltage across the resistor.', N(12), ['12 V', '12 volts'], ['12 kV', '12 A']);
    each('Find the coil current value at 2.5 ms.', N(3), ['3 A'], ['3 V']);
    each('Estimate the rise in temperature of it.', N(40), ['40 °C', '40 K'], ['40 V']);
    each('Find the temperature in °C.', N(40), ['40 degrees'], ['40 K']);
    each('Loads of 20 kN act on it. Find the force.', N(30), ['30 kN'], ['30 N']);
    each('What is the current asset price?', N(30), ['30'], ['30 A']);
    each('Find the voltage gain.', N(30), ['30'], ['30 V']);
    each('Find the efficiency.', R(86, 87), ['86.5%'], ['0.865%']);
    each('Find the efficiency.', R(0.86, 0.87), ['86.5%'], ['0.865%']);
  });
  it('takes words, symbols and code as another keyboard writes them', () => {
    each('Name it', X('Quick sort'), ['“Quick sort”', "'quick sort'", 'quick_sort;'], ['quick']);
    each('Name it', X('battery'), ['Batteries'], ['batter']);
    each('Name it', X('class'), ['classes'], ['cla']);
    each('Symbol', X('α'), ['alpha', 'Α'], ['beta']);
    each('Bound', X('x ≤ 5'), ['x<=5', 'x =< 5'], ['x<5', 'x >= 5']);
    each('Gas', X('CO2'), ['CO₂', 'CO_2'], ['CO']);
    each('Code', X('F["Amit"].count("D")'), ['F[“Amit”].count(“D”);'], ['F["Amit"].size()']);
    each('Character', X("'*'"), ['‘*’'], ["'#'"]);
    each('Axis', X('001'), ['001', '[001]'], ['1', '010']);
    each('Empty list', X('[]'), ['[]', '[ ]'], ['[3]']);
    each('True or false?', X('TFT'), ['True, False, True'], ['True, True, False']);
  });
  it('takes several values however they are set apart, in their order', () => {
    each(
      'List',
      X('a,b,c'),
      ['a b c', 'a; b; c', 'a, b and c', '(a,b,c)', '{a, b, c}', 'abc', 'a-b-c', 'a → b → c'],
      ['a,c,b', 'a,b', 'ab', 'a,b,c,d']
    );
    each(
      'Eigenvalues',
      X('-0.1, 0.65'),
      ['[-0.10, 0.650]', '−0.1; .65', '-0.1 and 0.65'],
      ['0.65, -0.1', '-0.1', '-0.1, 0.6']
    );
    each('Name both', X('emojis and emoticons'), ['Emoticons & emojis'], ['emojis']);
  });
});

it('names each accepted answer once', () => {
  const shown = (...values: string[]) =>
    answerText({
      kind: 'text',
      number: 1,
      text: 'Name it',
      answers: values.map(value => ({ type: 'text', value })),
    });
  expect(shown('Error Matrix', 'Confusion Matrix', 'Confusion Matrix or Error Matrix')).toBe(
    'Error Matrix or Confusion Matrix'
  );
  expect(shown('Winter, rainy and summer', 'Winter, rainy, summer', 'winter; rainy; summer')).toBe(
    'Winter, rainy and summer'
  );
  expect(shown('LP', 'Linearly polarized')).toBe('LP or Linearly polarized');
});

it('writes a very small or large answer as a power of ten, which can also be typed', () => {
  const shown = (...answers: TypedAnswer[]) =>
    answerText({ kind: 'text', number: 1, text: 'Find it.', answers });
  expect(shown({ type: 'number', value: 1e-8 })).toBe('1\u00a0×\u00a010⁻⁸');
  expect(shown({ type: 'number', value: -2.5e21 })).toBe('-2.5\u00a0×\u00a010²¹');
  expect(shown({ type: 'range', min: 3.6e-10, max: 3.7e-10 })).toBe(
    'any number from 3.6\u00a0×\u00a010⁻¹⁰ to 3.7\u00a0×\u00a010⁻¹⁰'
  );
  expect(shown({ type: 'number', value: 0.0001 })).toBe('0.0001');
  const small = markable(
    {
      kind: 'text',
      number: 1,
      text: 'Find it.',
      answers: [{ type: 'number', value: 1e-8 }],
      version: '',
    },
    1
  );
  const right = (text: string) => grade(small, { selectedOptions: [], text });
  for (const typed of ['1e-8', '1 × 10⁻⁸', '1 x 10^-8', '0.00000001'])
    expect(right(typed)).toBe(true);
  expect(right('1e-7')).toBe(false);
});

it('knows a question that leans on another one from a question that quotes itself', () => {
  const figures = [
    { key: 'figures/' + 'a'.repeat(64) + '.webp', width: 10, height: 10, alt: 'Circuit' },
  ];
  for (const text of [
    'In Q.5 above, what is the output?',
    'For the case described in Question-1, find the shear force.',
    'With reference to details given in question (4), find the width.',
    'The phase angle of the above system is',
    'From the above data, find the excess.',
    'At the same conditions as above, what is the time required?',
    'Use the information in the previous questions 1-2.',
  ])
    expect(needsContext({ text }), text).toBe(true);
  for (const text of [
    'A pump lifts water. Which of the above statements is true?',
    'S1: Heat flows.\nS2: Work is done.\nWhich of the above statements hold?',
    'What is the epsilon closure of q1 in the NFA?',
    'Soil above the water table is dry.',
    'What is the previous value?',
  ])
    expect(needsContext({ text }), text).toBe(false);
  expect(needsContext({ text: 'Find the gain of the above circuit.', figures })).toBe(false);
});

it('names the blank that the last line of a long text asks for', () => {
  const text = '1. Ich ___A___ gern. Aber ich ___B___ nicht.\n\n';
  expect(blankName(text + '1-B _______________')).toBe('1-B');
  expect(blankName(text + 'Vorname:_______________')).toBe('Vorname');
  expect(blankName(text + '3. (a) sprechen__________________')).toBe('3. (a) sprechen');
  expect(blankName(text + 'A is _____.')).toBe('A');
  expect(blankName(text + 'N1 value = _________ ?')).toBe('N1 value');
  for (const other of [
    '1-B ____',
    text + '2. meine Oma + mein Opa = _______________',
    text + 'Value of $\\sigma$ = ____',
    text + '___ ihr dieses Wochenende mit mir?',
    text + '| (1) | ____ |',
  ])
    expect(blankName(other), other).toBeUndefined();
});

it('keeps the address of a week whose questions are being read again', () => {
  expect(['0', '7', '16'].every(w => lostWeek(w))).toBe(true);
  expect(['17', '-1', 'x', undefined].some(w => lostWeek(w))).toBe(false);
  expect(lostWeek('19', 27)).toBe(true);
  expect(lostWeek('28', 27)).toBe(false);
});

it('packs and unpacks markable weeks without changing grading or versions', () => {
  const numeric = {
    kind: 'text' as const,
    number: 3,
    text: 'A long problem statement with a figure. Find the current (in mA) ____$\\times10^{3}$.',
    figures: [
      { key: 'figures/' + 'a'.repeat(64) + '.webp', width: 20, height: 10, alt: 'Circuit' },
    ],
    answers: [{ type: 'number' as const, value: 4.5 }],
  };
  const wordOnly = {
    kind: 'text' as const,
    number: 4,
    text: 'A long conceptual question with prose that is never read when grading a word.',
    answers: [{ type: 'text' as const, value: 'Queue' }],
  };
  const questions = versioned([single, multiple, numeric, wordOnly]).map(q => markable(q, 1));
  expect(questions[2]?.figures).toBeUndefined();
  expect(questions[3]?.text).toBe('?');
  const indexed = [{ week: 1, ids: questions.map(questionId), questions }];
  const [unpacked] = unpackWeeks(packWeeks(indexed));
  expect(unpacked?.ids).toEqual(indexed[0]?.ids);
  expect(unpacked?.questions.map(q => q.version)).toEqual(questions.map(q => q.version));
  const [uSingle, uMultiple, uNumeric, uWord] = unpacked?.questions ?? [];
  if (!uSingle || !uMultiple || !uNumeric || !uWord) throw new Error('Missing unpacked questions');
  expect(grade(uSingle, { selectedOptions: [1], text: '' })).toBe(true);
  expect(grade(uSingle, { selectedOptions: [0], text: '' })).toBe(false);
  expect(grade(uMultiple, { selectedOptions: [0, 2], text: '' })).toBe(true);
  expect(grade(uMultiple, { selectedOptions: [0], text: '' })).toBe(false);
  expect(grade(uNumeric, { selectedOptions: [], text: '4.5 mA' })).toBe(true);
  expect(grade(uNumeric, { selectedOptions: [], text: '4500' })).toBe(true);
  expect(grade(uNumeric, { selectedOptions: [], text: '4.5 V' })).toBe(false);
  expect(grade(uWord, { selectedOptions: [], text: 'queue' })).toBe(true);
});
