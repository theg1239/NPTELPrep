import { expect, it } from 'vitest';
import { shortName } from '@/lib/short-names';

it('knows a short name only where its letters stand for the end of the name', () => {
  const short = {
    'Data Base Management System': 'DBMS',
    'Design and analysis of algorithms': 'DAA',
    'Introduction to Internet of Things': 'IoT',
    'Introduction to Industry 4.0 and Industrial Internet of Things': 'IIoT',
    'Computer Organization and Architecture': 'COA',
    'Introduction To Operating Systems': 'OS',
    // An RTOS, and a course that is not about algorithms in general.
    'Real Time Operating System': '',
    'Fundamental Algorithms: Design and Analysis': '',
    'Cloud Computing': '',
  };
  expect(Object.fromEntries(Object.keys(short).map(name => [name, shortName(name)]))).toEqual(
    short
  );
});
