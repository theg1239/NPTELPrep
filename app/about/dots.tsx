'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type PointerEvent } from 'react';
import { Go, savingData } from '@/components/go';
import { useCourseIndex } from '@/components/use-course-index';
import { coursePath, many } from '@/lib/catalog';
import { amount, draw, inOrder, layOut, type Measure } from '@/lib/dots';
import { subjectOf, subjects } from '@/lib/subjects';

const units = {
  courses: ['Courses', 'question'],
  questions: ['Questions', 'question'],
  videos: ['Lecture videos', 'lecture video'],
  transcripts: ['Transcripts', 'transcript'],
} as const;

/** The totals and the N. Picking a total sizes each course's dot by its share. */
export function Dots({
  totals,
  first,
  columns,
  rows,
}: {
  totals: { measure: Measure; total: number }[];
  /** The N as the server draws it, one size for every course. */
  first: ReturnType<typeof draw>;
  columns: number;
  rows: number;
}) {
  const router = useRouter(),
    { courses, load, failed } = useCourseIndex(),
    [measure, show] = useState<Measure>('courses'),
    [picked, pick] = useState<number>();
  const loaded = useMemo(
    () => courses && { list: inOrder(courses), places: layOut(courses.length).places },
    [courses]
  );
  const lines = useMemo(
    () => (loaded && measure !== 'courses' ? draw(loaded.list, loaded.places, measure) : first),
    [loaded, measure, first]
  );
  const course = picked === undefined ? undefined : loaded?.list[picked],
    place = picked === undefined ? undefined : loaded?.places[picked],
    subject = course && subjectOf(course.code),
    counted = measure === 'courses' ? 'questions' : measure,
    unit = units[measure][1];
  useEffect(() => {
    if (!savingData()) void load();
  }, [load]);

  function find(e: PointerEvent<SVGSVGElement>) {
    void load();
    const box = e.currentTarget.getBoundingClientRect(),
      x = ((e.clientX - box.left) / box.width) * columns - 0.5,
      y = ((e.clientY - box.top) / box.height) * rows - 0.5;
    let near = -1,
      // A fingertip is less exact than a mouse.
      reach = e.pointerType === 'mouse' ? 1 : 5;
    loaded?.places.forEach(({ column, row }, i) => {
      const away = Math.hypot(column - x, row - y);
      if (away < reach) [near, reach] = [i, away];
    });
    if (near >= 0) pick(near);
  }

  return (
    <>
      <div className="made-totals">
        {totals.map(({ measure: name, total }) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === measure}
            onClick={() => {
              void load();
              show(name);
            }}
          >
            <b>{total.toLocaleString('en-IN')}</b> {units[name][0]}
          </button>
        ))}
      </div>
      <div className="made-dots">
        <svg
          viewBox={`0 0 ${columns} ${rows}`}
          aria-hidden="true"
          onPointerMove={e => {
            if (e.pointerType === 'mouse') find(e);
          }}
          onPointerUp={e => {
            if (e.pointerType !== 'mouse') find(e);
            else if (e.button === 0 && course) router.push(coursePath(course));
          }}
        >
          <g transform="translate(.5 .5)">
            {lines.map(({ color, width, none, d }) => (
              <path
                key={color + width}
                className={none ? color + ' none' : color}
                strokeWidth={width}
                d={d}
              />
            ))}
            {place && <circle cx={place.column} cy={place.row} r="1.1" />}
          </g>
        </svg>
        <p className="made-name">
          {course ? (
            <>
              <Go href={coursePath(course)}>{course.name}</Go>
              <span>
                {subject && subjects[subject].title + ', '}
                {amount(course, counted) ? many(amount(course, counted), unit) : `no ${unit}s yet`}
              </span>
            </>
          ) : (
            failed && <span>The course names didn’t load. Try again.</span>
          )}
        </p>
      </div>
    </>
  );
}
