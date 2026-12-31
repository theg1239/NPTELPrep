'use client';
import { useRouter } from 'next/navigation';
import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Go } from '@/components/go';
import { useCourseIndex } from '@/components/use-course-index';
import { coursePath, many } from '@/lib/catalog';
import { inOrder, layOut } from '@/lib/dots';
import { subjectOf, subjects } from '@/lib/subjects';

type Layout = ReturnType<typeof layOut>;

/** The dots are drawn on the server. This names the course under the pointer. */
export function Dots({
  count,
  columns,
  rows,
  children,
}: Pick<Layout, 'columns' | 'rows'> & { count: number; children: ReactNode }) {
  const router = useRouter(),
    { courses, load, failed } = useCourseIndex(),
    list = useMemo(() => courses && inOrder(courses), [courses]),
    layout = useRef<Layout>(undefined),
    [picked, pick] = useState<number>(),
    [place, mark] = useState<Layout['places'][number]>();
  const course = picked === undefined ? undefined : list?.[picked],
    subject = course && subjectOf(course.code);

  function find(e: PointerEvent<SVGSVGElement>) {
    void load();
    const { places } = (layout.current ??= layOut(count)),
      box = e.currentTarget.getBoundingClientRect(),
      x = ((e.clientX - box.left) / box.width) * columns - 0.5,
      y = ((e.clientY - box.top) / box.height) * rows - 0.5;
    let near = -1,
      // A fingertip is less exact than a mouse.
      reach = e.pointerType === 'mouse' ? 1 : 5;
    places.forEach(({ column, row }, i) => {
      const away = Math.hypot(column - x, row - y);
      if (away < reach) [near, reach] = [i, away];
    });
    if (near < 0) return;
    pick(near);
    mark(places[near]);
  }

  return (
    <div className="dots">
      <svg
        viewBox={`0 0 ${columns} ${rows}`}
        aria-hidden="true"
        onPointerEnter={() => void load()}
        onPointerMove={e => {
          if (e.pointerType === 'mouse') find(e);
        }}
        onPointerUp={e => {
          if (e.pointerType !== 'mouse') find(e);
          else if (e.button === 0 && course) router.push(coursePath(course));
        }}
      >
        {children}
        {place && <circle cx={place.column + 0.5} cy={place.row + 0.5} r="1.1" />}
      </svg>
      <p className="named">
        {course ? (
          <>
            <Go href={coursePath(course)}>{course.name}</Go>
            <span>
              {subject && subjects[subject].title + ', '}
              {course.questionCount ? many(course.questionCount, 'question') : 'no questions yet'}
            </span>
          </>
        ) : (
          <span>
            {failed ? 'The course names didn’t load. Try again.' : 'Pick a dot to see its course.'}
          </span>
        )}
      </p>
    </div>
  );
}
