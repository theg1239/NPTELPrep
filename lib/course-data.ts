/**
 * The course data contract. The pipeline writes these documents and the site reads them.
 *
 * Bucket layout:
 *   catalog.json          Catalog
 *   courses/<code>.json   CourseDocument
 *   figures/<sha256>.webp Images cropped from the printed assignments
 *
 * Question and option text is plain text with LaTeX between single dollar signs. A literal dollar
 * sign is written \$. Line breaks are kept. Tables use Markdown pipe rows.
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
  /** Enrolments NPTEL shows for the course, or 0. Used only to put popular courses first. */
  popularity: number;
}

export interface Catalog {
  /** True when each summary lists only weeks validated by parseCourse. */
  playableWeeks?: boolean;
  generatedAt: string;
  totals: { courses: number; assignments: number; questions: number; materials: number };
  /** Every course that has questions or materials, ordered by code. */
  courses: CourseSummary[];
}

/** A drawing, graph, circuit, photo or structure that the text cannot carry. */
export interface Figure {
  key: string;
  width: number;
  height: number;
  /** Says what kind of picture it is without giving the answer away. */
  alt: string;
}

export interface Option {
  label: string;
  /** Empty only when `figure` is set. */
  text: string;
  figure?: Figure;
}

export interface ChoiceQuestion {
  kind: 'choice';
  number: number;
  /** Empty only when `figures` is not. */
  text: string;
  /** Shown after the text, in order. */
  figures?: Figure[];
  /** NPTEL showed checkboxes, so several options could be right even when only one is. */
  multiple: boolean;
  options: Option[];
  /** Labels of the correct options. Never empty, and each one exists in `options`. */
  answers: string[];
  /** Why this is the answer, where NPTEL's own key is wrong. */
  note?: string;
}

/** One accepted typed answer. NPTEL prints these as "(Type: Numeric) 250" and similar. */
export type TypedAnswer =
  | { type: 'number'; value: number }
  | { type: 'range'; min: number; max: number }
  | { type: 'text'; value: string };

export interface TextQuestion {
  kind: 'text';
  number: number;
  text: string;
  figures?: Figure[];
  /** Any one of these is right. Never empty. */
  answers: TypedAnswer[];
  note?: string;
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
export const figureKey = (sha256: string) => `figures/${sha256}.webp`;
