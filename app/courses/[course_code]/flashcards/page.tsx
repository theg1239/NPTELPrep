import { Go } from '@/components/go';
import { Back } from '@/components/question';
import { Reader } from '@/components/reader';
import { courseMetadata, type CourseParams, type Query } from '@/components/site';
import { clean, coursePath } from '@/lib/catalog';
import { getCourse, getWeek } from '@/lib/course-store';
import { presentQuestion, spoken } from '@/lib/question-view';
export const generateMetadata = courseMetadata('flashcards');
export default async function Flashcards({
  params,
  searchParams,
}: CourseParams & { searchParams: Query }) {
  const course = await getCourse((await params).course_code),
    requested = (await searchParams)['week'];
  const name = clean(course.name);
  if (!course.weeks.length && requested === undefined) {
    const destination = coursePath(course);
    const bookOnly = course.materials.length > 0 && course.materials.every(m => m.type === 'book');
    return (
      <main className="quiz">
        <header className="qhead">
          <Back code={course.code} name={name} href={destination} />
          <h1>
            <span className="sr">{name} </span>Flashcards
          </h1>
        </header>
        <p className="none">No questions yet.</p>
        {course.materials.length > 0 && (
          <div className="acts">
            <Go className="btn quiet" href={destination}>
              {bookOnly ? 'Open course book' : 'Open lectures'}
            </Go>
          </div>
        )}
      </main>
    );
  }
  const { week, questions } = await getWeek(course.code, requested);
  const printed = new Set<string>();
  return (
    <Reader
      key={course.code + '-' + week}
      code={course.code}
      name={name}
      weeks={course.weeks}
      week={week}
      speech={questions.map(spoken)}
      cards={questions.map((q, i) => presentQuestion(q, i === 0, printed))}
    />
  );
}
