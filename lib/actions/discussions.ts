'use server';

import { env } from 'cloudflare:workers';
import { database } from '@/lib/prisma';
import { session } from '@/lib/auth';
import { getCourse, isCourseCode } from '@/lib/course-store';
import { revalidatePath } from 'next/cache';

function requiredText(value: string) {
  if (typeof value !== 'string' || value.length > 20000 || !value.trim())
    throw new Error('Invalid text');
  return value.trim();
}

async function actor(courseCode: string) {
  const user = (await session())?.user;
  if (!user?.id || !isCourseCode(courseCode)) throw new Error('Unauthorized');
  return user;
}

async function checkPostingLimit(userId: string) {
  const { success } = await env.REPORT_LIMIT.limit({ key: 'discussion:' + userId });
  if (!success) throw new Error('Too many posts. Try again in a minute.');
}

async function checkTarget(
  kind: 'post' | 'reply',
  id: string,
  courseCode: string,
  ownerOnly: boolean
) {
  const user = await actor(courseCode);
  if (typeof id !== 'string' || !id || id.length > 256) throw new Error('Unauthorized');
  const target =
    kind === 'post'
      ? await database().post.findFirst({ where: { id, courseCode }, select: { userId: true } })
      : await database().reply.findFirst({
          where: { id, post: { courseCode } },
          select: { userId: true },
        });
  if (!target || (ownerOnly && !user.isAdmin && target.userId !== user.id))
    throw new Error('Unauthorized');
  return user;
}

export async function createPost({
  title,
  content,
  weekNumber,
  courseCode,
  tags,
}: {
  title: string;
  content: string;
  weekNumber: number | null;
  courseCode: string;
  tags: string[];
}) {
  const user = await actor(courseCode);
  await checkPostingLimit(user.id);
  const course = await getCourse(courseCode);
  if (
    !Array.isArray(tags) ||
    tags.length > 30 ||
    !tags.every(tag => typeof tag === 'string' && tag.length <= 100) ||
    (weekNumber !== null && !course.weeks.includes(weekNumber))
  )
    throw new Error('Invalid post');

  const post = await database().post.create({
    data: {
      title: requiredText(title),
      content: requiredText(content),
      weekNumber,
      courseCode,
      tags,
      userId: user.id,
    },
  });

  revalidatePath(`/courses/${courseCode}/discussions`);
  return post;
}

export async function createReply({
  content,
  postId,
  courseCode,
}: {
  content: string;
  postId: string;
  courseCode: string;
}) {
  const user = await checkTarget('post', postId, courseCode, false);

  await checkPostingLimit(user.id);
  const reply = await database().reply.create({
    data: {
      content: requiredText(content),
      postId,
      userId: user.id,
    },
  });

  revalidatePath(`/courses/${courseCode}/discussions`);
  return reply;
}

export async function togglePostLike(postId: string, courseCode: string) {
  const user = await checkTarget('post', postId, courseCode, false);

  const existingLike = await database().postLike.findUnique({
    where: {
      postId_userId: {
        userId: user.id,
        postId,
      },
    },
  });

  if (existingLike) {
    await database().postLike.delete({
      where: {
        id: existingLike.id,
      },
    });
  } else {
    await database().postLike.create({
      data: {
        userId: user.id,
        postId,
      },
    });
  }

  revalidatePath(`/courses/${courseCode}/discussions`);
}

export async function toggleReplyLike(replyId: string, courseCode: string) {
  const user = await checkTarget('reply', replyId, courseCode, false);

  const existingLike = await database().replyLike.findUnique({
    where: {
      replyId_userId: {
        userId: user.id,
        replyId,
      },
    },
  });

  if (existingLike) {
    await database().replyLike.delete({
      where: {
        id: existingLike.id,
      },
    });
  } else {
    await database().replyLike.create({
      data: {
        userId: user.id,
        replyId,
      },
    });
  }

  revalidatePath(`/courses/${courseCode}/discussions`);
}

export async function updatePost({
  postId,
  title,
  content,
  courseCode,
}: {
  postId: string;
  title: string;
  content: string;
  courseCode: string;
}) {
  await checkTarget('post', postId, courseCode, true);

  const updatedPost = await database().post.update({
    where: { id: postId },
    data: {
      title: requiredText(title),
      content: requiredText(content),
    },
  });

  revalidatePath(`/courses/${courseCode}/discussions`);
  return updatedPost;
}

export async function updateReply({
  replyId,
  content,
  courseCode,
}: {
  replyId: string;
  content: string;
  courseCode: string;
}) {
  await checkTarget('reply', replyId, courseCode, true);

  const updatedReply = await database().reply.update({
    where: { id: replyId },
    data: {
      content: requiredText(content),
    },
  });

  revalidatePath(`/courses/${courseCode}/discussions`);
  return updatedReply;
}

export async function deletePost(postId: string, courseCode: string) {
  await checkTarget('post', postId, courseCode, true);

  await database().post.delete({ where: { id: postId } });

  revalidatePath(`/courses/${courseCode}/discussions`);
}

export async function deleteReply(replyId: string, courseCode: string) {
  await checkTarget('reply', replyId, courseCode, true);

  await database().reply.delete({ where: { id: replyId } });

  revalidatePath(`/courses/${courseCode}/discussions`);
}
