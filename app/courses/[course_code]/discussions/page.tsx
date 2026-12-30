import { Suspense } from 'react';
import { CoursePage, courseMetadata, type CourseParams } from '@/components/site';
import { getCourse } from '@/lib/course-store';
import type { Listing } from '@/lib/catalog';
import { getPosts } from '@/lib/posts';
import { googleEnabled, session } from '@/lib/auth';
import { Forum } from './forum';
export const generateMetadata = courseMetadata('discussions');
type Course = Listing & { weeks: number[] };
export default async function Discussion({ params }: CourseParams) {
  const course = await getCourse((await params).course_code);
  return (
    <CoursePage course={course} section="discussions">
      <Suspense fallback={<p className="none">Loading posts…</p>}>
        <Posts course={course} />
      </Suspense>
    </CoursePage>
  );
}
async function Posts({ course }: { course: Course }) {
  const { code } = course;
  const loaded = await Promise.all([session(), getPosts(code)]).catch((error: unknown) => {
    console.error('Discussion unavailable', error);
  });
  // The rest of the course still works, so only the posts give way.
  if (!loaded)
    return (
      <>
        <p className="none">Posts aren’t loading. The problem is on our side.</p>
        <div className="acts">
          <a className="btn quiet" href={'/courses/' + code + '/discussions'}>
            Try again
          </a>
        </div>
      </>
    );
  const [signed, { posts, now }] = loaded,
    user = signed?.user;
  function details(item: (typeof posts)[number] | (typeof posts)[number]['replies'][number]) {
    const days = Math.floor((now - item.createdAt.getTime()) / 86400000);
    const own = item.userId === user?.id;
    return {
      id: item.id,
      by: own ? 'You' : item.user.name || 'Student',
      own,
      edit: own || !!user?.isAdmin,
      when: days < 1 ? 'just now' : days === 1 ? 'yesterday' : days + ' days ago',
      content: item.content,
      likes: item.likes.length,
      liked: item.likes.some(l => l.userId === user?.id),
    };
  }
  const entries = posts.map(p => ({
    ...details(p),
    title: p.title,
    tags: p.tags,
    week: p.weekNumber,
    replies: p.replies.map(details),
  }));
  return (
    <Forum
      code={code}
      weeks={course.weeks}
      posts={entries}
      signed={!!user}
      enabled={googleEnabled()}
    />
  );
}
