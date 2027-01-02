import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { lifetime, RequestLifetime } from '@/worker/lifetime';
import {
  getCatalog,
  getCourse,
  getNamesakes,
  getSemester,
  getUpdated,
  getWeek,
} from '@/lib/course-store';
import { catalog, courses, semester, updated } from './fixtures';

const get = vi.hoisted(() => vi.fn());
vi.mock('cloudflare:workers', () => ({ env: { COURSE_DATA: { get } } }));
beforeEach(() => {
  get.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

it('reads the catalogue once for the courses that share a name, and goes on without it', async () => {
  const kept = new Map<string, Response>();
  vi.stubGlobal('__WORKER_BUILD_ID__', 'test');
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (key: string) => kept.get(key)?.clone(),
      put: async (key: string, value: Response) => void kept.set(key, value),
    }),
  });
  const [course] = catalog.courses;
  if (!course) throw new Error('No course');
  const twin = { ...course, code: '111106001', institute: 'IIT Delhi', weeks: [2] };
  const visit = async (asked: typeof course) => {
    const scope = new RequestLifetime();
    const found = await lifetime.run(scope, async () => {
      await getNamesakes(asked);
      return getNamesakes(asked);
    });
    await scope.finish();
    return found;
  };
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  get.mockRejectedValueOnce(new Error('storage offline'));
  expect(await visit(course)).toEqual({ others: [], apart: null });
  expect(error).toHaveBeenCalled();
  error.mockRestore();
  get.mockReset();
  get.mockResolvedValue({
    json: async () => ({ ...catalog, courses: [...catalog.courses, twin] }),
  });
  for (let i = 0; i < 2; i++)
    expect(await visit(course)).toMatchObject({
      others: [{ code: '111106001', weeks: [2] }],
      apart: { who: 'IIT Madras', again: '' },
    });
  expect(await visit({ ...course, name: 'A Name of Its Own' })).toEqual({
    others: [],
    apart: null,
  });
  expect(get).toHaveBeenCalledTimes(1);
});

it('reads the contract keys including a materials-only course', async () => {
  get
    .mockResolvedValueOnce({ json: async () => catalog })
    .mockResolvedValueOnce({ json: async () => courses[1] })
    .mockResolvedValueOnce(null);
  expect(await getCatalog()).toEqual(catalog);
  expect(await getCourse(courses[1].code)).toEqual(courses[1]);
  expect(get.mock.calls).toEqual([
    ['catalog.json'],
    ['courses/106106127.json'],
    ['former/106106127.json'],
  ]);
});
it('tells each question which ones it was before, and goes on without that record', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  const serve = (former: object | null) =>
    get.mockImplementation(async (key: string) =>
      key.startsWith('former/') ? former : { json: async () => courses[0] }
    );
  serve(null);
  const { questions } = await getWeek('106106126', '1');
  const [first] = questions;
  const was = ['aaaa1111-012'];
  serve({ json: async () => ({ '1': { [first?.version ?? '']: was } }) });
  const now = await getWeek('106106126', '1');
  expect(now.questions).toEqual(questions.map((q, i) => (i ? q : { ...q, was })));
  for (const broken of [{ json: async () => 'no record' }, { json: async () => JSON.parse('{') }]) {
    serve(broken);
    expect((await getWeek('106106126', '1')).questions).toEqual(questions);
  }
  error.mockRestore();
});
it.each(['../catalog', '12345678', '1234567890', '123456789/', ''])(
  'rejects %s before R2',
  async code => {
    await expect(getCourse(code)).rejects.toThrow(/404/);
    expect(get).not.toHaveBeenCalled();
  }
);
it('leads a week that lost its questions to its course, inside the app too', async () => {
  get.mockResolvedValue({ json: async () => courses[0] });
  expect(await getWeek('106106126', '2')).toMatchObject({ week: 2, questions: [{ number: 1 }] });
  await expect(getWeek('106106126', '11')).rejects.toMatchObject({
    digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/courses\/106106126;/),
  });
  await expect(getWeek('106106126', '40')).rejects.toThrow(/404/);
});
it('distinguishes missing documents and storage failures', async () => {
  get.mockResolvedValue(null);
  await expect(getCourse('999999999')).rejects.toThrow(/404/);
  await expect(getCatalog()).rejects.toThrow(/unavailable/);
  get.mockRejectedValue(new Error('storage offline'));
  await expect(getCourse('106106126')).rejects.toThrow('storage offline');
  await expect(getCatalog()).rejects.toThrow('storage offline');
});

it('goes on without the semester and update files when they are missing, broken or out of reach', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  get.mockResolvedValueOnce({ json: async () => semester });
  expect(await getSemester()).toEqual(semester);
  get.mockResolvedValueOnce({ json: async () => updated });
  expect(await getUpdated()).toEqual(updated);
  for (const read of [getSemester, getUpdated]) {
    get.mockResolvedValueOnce(null);
    expect(await read()).toBeNull();
    get.mockResolvedValueOnce({ json: async () => 'not a list' });
    expect(await read()).toBeNull();
    get.mockResolvedValueOnce({ json: async () => JSON.parse('{') });
    expect(await read()).toBeNull();
    get.mockRejectedValueOnce(new Error('storage offline'));
    expect(await read()).toBeNull();
  }
  error.mockRestore();
});

it('rejects invalid documents before any page or action can use them', async () => {
  for (const invalid of [
    { ...courses[0], code: '123456789' },
    {
      ...courses[0],
      materials: [
        {
          id: 'book',
          type: 'book',
          title: 'Book',
          links: [{ language: 'en', url: 'javascript:alert(1)' }],
        },
      ],
    },
    { ...courses[0], assignments: [{ week: 1, title: 'Week', questions: null }] },
  ]) {
    get.mockResolvedValueOnce({ json: async () => invalid });
    await expect(getCourse(courses[0].code)).rejects.toThrow('mismatch');
  }
  get.mockResolvedValueOnce({ json: async () => ({ ...catalog, courses: {} }) });
  await expect(getCatalog()).rejects.toThrow('Invalid course catalog');
});

it('keeps valid rows and the first valid question per week and number without logging content', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const course = courses[0];
  const [first, second] = course.assignments[0]?.questions ?? [];
  const bad = {
    number: 2,
    kind: 'text',
    text: 'sensitive',
    answers: [{ type: 'range', min: 5, max: 4 }],
  };
  const assignment = { week: 1, title: 'First', questions: [first, bad] };
  get
    .mockResolvedValueOnce({
      json: async () => ({ ...catalog, courses: [{ code: 'sensitive' }, ...catalog.courses] }),
    })
    .mockResolvedValueOnce({
      json: async () => ({
        ...course,
        assignments: [assignment, { ...assignment, questions: [first, second] }],
      }),
    });
  try {
    expect((await getCatalog()).courses).toEqual(catalog.courses);
    expect((await getCourse(course.code)).assignments.map(a => a.questions)).toEqual([
      [first],
      [second],
    ]);
    expect(warn).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledWith('Dropped question', {
      code: course.code,
      week: 1,
      number: 1,
      reason: 'duplicate',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain('sensitive');
  } finally {
    warn.mockRestore();
  }
});

it('removes weeks without playable questions from all course menus', async () => {
  const course = courses[0];
  const assignments = course.assignments.map(a => ({
    ...a,
    questions: a.week === 1 ? [] : a.questions,
  }));
  get.mockResolvedValueOnce({ json: async () => ({ ...course, assignments }) });
  expect((await getCourse(course.code)).weeks).toEqual([2]);
});

it('bounds both R2 lookup and body reads', async () => {
  vi.useFakeTimers();
  try {
    const stalled = new Promise<never>(() => {});
    get.mockReturnValueOnce(stalled).mockResolvedValueOnce({ json: () => stalled });
    const checks = Promise.all([
      expect(getCatalog()).rejects.toThrow('timed out'),
      expect(getCourse(courses[0].code)).rejects.toThrow('timed out'),
    ]);
    await vi.advanceTimersByTimeAsync(5000);
    await checks;
  } finally {
    vi.useRealTimers();
  }
});

it('counts only questions students can practise in the listed weeks', async () => {
  const course = courses[0];
  get.mockResolvedValueOnce({ json: async () => ({ ...course, weeks: [2] }) });
  expect((await getCourse(course.code)).questionCount).toBe(1);
});

it('does not advertise questions after all weeks were filtered out', async () => {
  const summary = { ...courses[0], weeks: [] };
  get.mockResolvedValueOnce({ json: async () => ({ ...catalog, courses: [summary] }) });
  expect((await getCatalog()).courses[0]?.questionCount).toBe(0);
});
