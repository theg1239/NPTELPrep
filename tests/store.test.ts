import { beforeEach, it, expect, vi } from 'vitest';
import { getCatalog, getCourse } from '@/lib/course-store';
import { catalog, courses } from './fixtures';

const get = vi.hoisted(() => vi.fn());
vi.mock('cloudflare:workers', () => ({ env: { COURSE_DATA: { get } } }));
beforeEach(() => {
  get.mockReset();
});

it('reads the contract keys including a materials-only course', async () => {
  get
    .mockResolvedValueOnce({ json: async () => catalog })
    .mockResolvedValueOnce({ json: async () => courses[1] });
  expect(await getCatalog()).toEqual(catalog);
  expect(await getCourse(courses[1].code)).toEqual(courses[1]);
  expect(get.mock.calls).toEqual([['catalog.json'], ['courses/106106127.json']]);
});
it.each(['../catalog', '12345678', '1234567890', '123456789/', ''])(
  'rejects %s before R2',
  async code => {
    await expect(getCourse(code)).rejects.toThrow(/404/);
    expect(get).not.toHaveBeenCalled();
  }
);
it('distinguishes missing documents and storage failures', async () => {
  get.mockResolvedValue(null);
  await expect(getCourse('999999999')).rejects.toThrow(/404/);
  await expect(getCatalog()).rejects.toThrow(/unavailable/);
  get.mockRejectedValue(new Error('storage offline'));
  await expect(getCourse('106106126')).rejects.toThrow('storage offline');
  await expect(getCatalog()).rejects.toThrow('storage offline');
});
