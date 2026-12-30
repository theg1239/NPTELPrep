import { notFound } from 'next/navigation';
import { Data } from '@/components/data';
import { Reader } from '@/components/reader';
import { clean } from '@/lib/catalog';
import { getCourse } from '@/lib/course-store';
import { presentQuestion } from '@/lib/question-view';
import { practiceWeek } from '@/lib/quiz';
import { answersPage, answersPath, courseTrail, graph, answersNode } from '@/lib/seo';
type Props = { params: Promise<{ course_code: string; n: string }> };
async function read({ params }: Props) {
  const { course_code, n } = await params,
    course = await getCourse(course_code),
    part = practiceWeek(course, n);
  if (!part) notFound();
  return { course, ...part };
}
export async function generateMetadata(props: Props) {
  const { course, week, questions } = await read(props);
  return answersPage(course, week, questions);
}
export default async function Answers(props: Props) {
  const { course, week, questions } = await read(props);
  return (
    <>
      <Data
        json={graph(
          courseTrail(course, ['Week ' + week + ' answers', answersPath(course.code, week)]),
          ...answersNode(course, week, questions)
        )}
      />
      <Reader
        key={course.code + '-' + week}
        code={course.code}
        name={clean(course.name)}
        weeks={course.weeks}
        week={week}
        cards={false}
        questions={questions.map(presentQuestion)}
      />
    </>
  );
}
