import { Data } from '@/components/data';
import { Mark } from '@/components/icon';
import { Note, Report, Solution } from '@/components/question';
import { Reader } from '@/components/reader';
import { Foot } from '@/components/shell';
import { clean } from '@/lib/catalog';
import { getWeek } from '@/lib/course-store';
import { overPage } from '@/lib/print';
import { presentQuestion, spoken } from '@/lib/question-view';
import { answersPage, answersPath, courseTrail, graph, answersNode } from '@/lib/seo';
type Props = { params: Promise<{ course_code: string; n: string }> };
async function read({ params }: Props) {
  const { course_code, n } = await params;
  return getWeek(course_code, n);
}
export async function generateMetadata(props: Props) {
  const { course, week, questions } = await read(props);
  return answersPage(course, week, questions);
}
export default async function Answers(props: Props) {
  const { course, week, questions } = await read(props);
  const printed = new Set<string>();
  const views = questions.map((q, i) => ({
    long: overPage(q, printed),
    ...presentQuestion(q, i === 0, printed),
  }));
  const lecturesLabel = !course.materials.length
    ? undefined
    : course.materials.every(m => m.type === 'book')
      ? 'Course book'
      : 'Lectures';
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
        speech={questions.map(spoken)}
        lecturesLabel={lecturesLabel}
      >
        <ol className="wrongs">
          {views.map(item => (
            <li
              key={item.number}
              id={'q' + item.number}
              lang={item.lang}
              className={item.long ? 'long' : undefined}
            >
              <div className="rq">
                <Report
                  code={course.code}
                  week={week}
                  number={item.number}
                  version={item.version}
                />
                <div className="t" data-number={item.number}>
                  {item.content}
                </div>
              </div>
              {item.kind === 'choice' ? (
                <ul className="ro">
                  {item.options.map((o, j) => {
                    const good = item.answers.includes(o.label);
                    return (
                      <li key={o.label} data-label={o.label} className={good ? 'good' : ''}>
                        <span className="l" translate="no">
                          {o.label}
                          {good && (
                            <span className="sr" translate="yes">
                              {' '}
                              Right answer
                            </span>
                          )}
                        </span>
                        <span className="t">{item.choices[j]}</span>
                        {good && <Mark name="yes" />}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="ro">
                  <Solution q={item} />
                </div>
              )}
              {item.kind === 'choice' && <Note q={item} />}
            </li>
          ))}
        </ol>
      </Reader>
      <Foot answers />
    </>
  );
}
