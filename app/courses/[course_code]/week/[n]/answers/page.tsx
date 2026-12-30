import { notFound } from 'next/navigation';
import { Data } from '@/components/data';
import { Mark } from '@/components/icon';
import { Report, Solution } from '@/components/question';
import { Reader } from '@/components/reader';
import { clean } from '@/lib/catalog';
import { getCourse } from '@/lib/course-store';
import { presentQuestion } from '@/lib/question-view';
import { answerText, practiceWeek, untagged } from '@/lib/quiz';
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
  const views = questions.map(presentQuestion);
  const speech = views.map(item => ({
    number: item.number,
    text: untagged(item.text + '. Answer: ' + answerText(item))
      .replace(/\\times/g, ' times ')
      .replace(/[$\\]/g, ''),
  }));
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
        speech={speech}
      >
        <ol className="wrongs">
          {views.map(item => (
            <li key={item.number} id={'q' + item.number}>
              <div className="rq">
                <div className="t">{item.content}</div>
                <Report code={course.code} week={week} number={item.number} />
              </div>
              {item.kind === 'choice' ? (
                <ul className="ro">
                  {item.options.map((o, j) => {
                    const good = item.answers.includes(o.label);
                    return (
                      <li key={o.label} className={good ? 'good' : ''}>
                        <span>
                          {good ? (
                            <>
                              <Mark name="yes" />
                              <span className="sr">Right answer</span>
                            </>
                          ) : (
                            o.label
                          )}
                        </span>
                        <span className="t">{item.choices[j]}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="ro">
                  <Solution q={item} />
                </div>
              )}
            </li>
          ))}
        </ol>
      </Reader>
    </>
  );
}
