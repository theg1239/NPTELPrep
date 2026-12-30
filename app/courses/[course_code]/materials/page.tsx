import type { Metadata, ResolvingMetadata } from 'next';
import Link from 'next/link';
import { getCourse } from '@/lib/course-store';
import StudyMaterialsClient from './materials-client';

export async function generateMetadata(
  {
    params,
  }: {
    params: Promise<{ course_code: string }>;
  },
  parent: ResolvingMetadata
): Promise<Metadata> {
  const { course_code } = await params;
  const course = await getCourse(course_code);
  const courseName = course.name;

  const title = `${courseName} NPTEL Study Materials - Video Lectures & Resources`;
  const description = `Access comprehensive study materials for ${courseName}. Watch video lectures, download transcripts, lecture notes, and reference materials. Enhance your NPTEL course learning experience.`;

  const materialKeywords = [
    courseName,
    course.name,
    `${courseName} study materials`,
    `${courseName} video lectures`,
    `${courseName} lecture notes`,
    `${courseName} transcripts`,
    `${course.code} resources`,
    `${courseName} reference materials`,
    `${courseName} course materials`,
    `NPTEL ${courseName} lectures`,
    'NPTEL course materials',
    'NPTEL video lectures',
    'NPTEL lecture notes',
    'NPTEL study resources',
    'free NPTEL materials',
  ];

  return {
    title,
    description,
    keywords: materialKeywords,
    alternates: {
      canonical: `https://nptelprep.in/courses/${course_code}/materials`,
    },
    openGraph: {
      title: `${courseName} - NPTEL Study Materials & Lectures`,
      description: `Access free video lectures, transcripts, and study materials for ${courseName}. Comprehensive NPTEL course resources to enhance your learning.`,
      type: 'article',
      url: `https://nptelprep.in/courses/${course_code}/materials`,
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: `${courseName} NPTEL Study Materials`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${courseName} NPTEL Study Materials`,
      description: `Access video lectures and study materials for ${courseName}. Get comprehensive NPTEL course resources.`,
    },
  };
}
export default async function Page({ params }: { params: Promise<{ course_code: string }> }) {
  const course = await getCourse((await params).course_code);
  return (
    <StudyMaterialsClient
      courseCode={course.code}
      courseName={course.name}
      materials={course.materials}
    />
  );
}
