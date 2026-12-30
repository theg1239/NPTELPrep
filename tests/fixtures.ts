import type { Catalog, CourseDocument } from '../lib/course-data';
export const courses: [CourseDocument, CourseDocument] = [
  {
    code: '106106126',
    name: 'Programming and Data Structures',
    professor: null,
    institute: 'IIT Madras',
    weeks: [1, 2],
    questionCount: 4,
    videoCount: 1,
    transcriptCount: 1,
    popularity: 42,
    assignments: [
      {
        week: 1,
        title: 'Week 1',
        questions: [
          {
            kind: 'choice',
            multiple: false,
            number: 1,
            text: 'Which data structure uses first in, first out order?',
            options: [
              { label: 'A', text: 'Stack' },
              { label: 'B', text: 'Queue' },
              { label: 'C', text: 'Heap' },
              { label: 'D', text: 'Tree' },
            ],
            answers: ['B'],
          },
          {
            kind: 'choice',
            multiple: true,
            number: 2,
            text: 'Which of these numbers are prime? Select all that apply.',
            options: [
              { label: 'A', text: '2' },
              { label: 'B', text: '4' },
              { label: 'C', text: '5' },
              { label: 'D', text: '9' },
            ],
            answers: ['A', 'C'],
          },
        ],
      },
      {
        week: 2,
        title: '',
        questions: [
          {
            kind: 'text',
            number: 1,
            text: 'How many bits are in a byte?',
            answers: [
              { type: 'number', value: 8 },
              { type: 'text', value: 'eight' },
            ],
          },
          {
            kind: 'choice',
            multiple: false,
            number: 2,
            text: 'Only one option',
            options: [{ label: 'A', text: 'Only' }],
            answers: ['A'],
          },
        ],
      },
    ],
    materials: [
      {
        id: 'lecture-1',
        type: 'video',
        title: 'Introduction to programming',
        url: 'https://www.youtube.com/watch?v=8mAITcNt710',
      },
      {
        id: 'transcript-1',
        type: 'transcript',
        title: 'Introduction transcript',
        links: [{ language: 'English', url: 'https://example.org/lecture.pdf' }],
      },
    ],
  },
  {
    code: '106106127',
    name: 'Introduction to Algorithms',
    professor: '',
    institute: null,
    weeks: [],
    questionCount: 0,
    videoCount: 0,
    transcriptCount: 0,
    popularity: 0,
    assignments: [],
    materials: [
      {
        id: 'book-1',
        type: 'book',
        title: 'Reading list',
        links: [{ language: '', url: 'https://example.org/book.pdf' }],
      },
      { id: 'audio-1', type: 'audio', title: 'Lecture '.repeat(100), links: [] },
    ],
  },
];
export const catalog: Catalog = {
  playableWeeks: true,
  generatedAt: '2026-12-01T00:00:00Z',
  totals: { courses: 2, assignments: 2, questions: 4, materials: 4 },
  courses: courses.map(({ assignments, materials, ...summary }) => summary),
};
