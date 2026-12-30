import { CoursePage, courseMetadata, type CourseParams } from '@/components/site';
import { getCourse } from '@/lib/course-store';
import { getPosts } from '@/lib/posts';
import { googleEnabled, session } from '@/lib/auth';
import { Forum } from './forum';
export const generateMetadata = courseMetadata('Discussion');
export default async function Discussion({ params }: CourseParams) {
  const code = (await params).course_code,
    course = await getCourse(code);
  const user = (await session())?.user,
    posts = await getPosts(code);
  const now = Date.now();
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
    <CoursePage course={course} section="discussions">
      <Forum
        code={code}
        weeks={course.weeks}
        posts={entries}
        signed={!!user}
        enabled={googleEnabled()}
      />
    </CoursePage>
  );
}
