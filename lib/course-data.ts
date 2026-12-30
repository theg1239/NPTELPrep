/**
 * The course data contract. The pipeline writes these documents and the site reads them.
 *
 * Bucket layout:
 *   catalog.json          Catalog
 *   courses/<code>.json   CourseDocument
 */

export interface CourseSummary {
  /** NPTEL's nine-digit course ID, such as "106106126". */
  code: string;
  name: string;
  professor: string | null;
  institute: string | null;
  /** Weeks that have at least one question, ascending. */
  weeks: number[];
  questionCount: number;
  videoCount: number;
  transcriptCount: number;
  /** Views carried over from the old site. Used only to sort by popularity. */
  popularity: number;
}

export interface Catalog {
  generatedAt: string;
  totals: { courses: number; assignments: number; questions: number; materials: number };
  /** Every course that has questions or materials, ordered by code. */
  courses: CourseSummary[];
}

export interface ChoiceQuestion {
  kind: 'choice';
  number: number;
  text: string;
  options: { label: string; text: string }[];
  /** Labels of the correct options. Never empty, and each one exists in `options`. */
  answers: string[];
}

export interface TextQuestion {
  kind: 'text';
  number: number;
  text: string;
  /** Accepted answers as printed by NPTEL. Empty when the source has none. */
  answers: string[];
}

export type Question = ChoiceQuestion | TextQuestion;

export interface Assignment {
  week: number;
  title: string;
  questions: Question[];
}

export interface MaterialLink {
  language: string;
  url: string;
}

interface MaterialBase {
  /** Unique within the course and stable across pipeline runs, such as "lecture-12". */
  id: string;
  title: string;
}

export type Material =
  | (MaterialBase & { type: 'video'; url: string })
  | (MaterialBase & { type: 'transcript' | 'audio' | 'book'; links: MaterialLink[] });

export interface CourseDocument extends CourseSummary {
  assignments: Assignment[];
  materials: Material[];
}

export const CATALOG_KEY = 'catalog.json';
export const courseKey = (code: string) => `courses/${code}.json`;
