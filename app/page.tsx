import type { Metadata } from 'next';
import { Book, FileText, HelpCircle } from 'lucide-react';
import SearchComponent from '@/components/search';
import StatCard from '@/components/stat-card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { getCatalog } from '@/lib/course-store';

export const metadata: Metadata = {
  title: 'NPTELPrep - Free NPTEL Practice Questions & Study Materials',
  description:
    'Master NPTEL courses with our comprehensive learning platform. Access free practice quizzes, study materials, video lectures, discussion forums, and mock tests for all NPTEL courses.',
  keywords: [
    'NPTEL practice',
    'NPTEL quiz',
    'NPTEL study materials',
    'NPTEL mock test',
    'NPTEL course preparation',
    'NPTEL exam practice',
    'free NPTEL resources',
    'NPTEL video lectures',
    'NPTEL discussion forum',
    'NPTEL course materials',
  ],
  alternates: {
    canonical: 'https://nptelprep.in',
  },
};

const Logo = () => (
  <div className="flex min-h-[100px] items-center justify-center text-4xl font-bold">
    <span>
      <span>NPTEL</span>
      <span className="bg-gradient-to-tr from-[#253EE0] to-[#27BAEC] bg-clip-text text-transparent">
        Prep
      </span>
    </span>
  </div>
);

export default async function Page() {
  const { courses, totals } = await getCatalog();

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-gray-900 via-blue-900 to-purple-900 p-4 text-gray-100">
      {/* <ParticleBackground /> */}
      <div className="z-10 w-full max-w-6xl">
        <div className="mb-12 text-center">
          <Logo />
          <p className="mt-4 text-xl text-blue-300"></p>
        </div>

        <SearchComponent courses={courses.map(({ name, code }) => ({ name, code }))} />

        <div className="mt-16 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          <StatCard
            icon={<Book className="h-10 w-10 text-blue-400" />}
            title="Total Courses"
            value={totals.courses}
          />
          <StatCard
            icon={<FileText className="h-10 w-10 text-green-400" />}
            title="Total Study Materials"
            value={totals.materials}
          />
          <StatCard
            icon={<HelpCircle className="h-10 w-10 text-yellow-400" />}
            title="Total Questions"
            value={totals.questions}
          />
        </div>

        <div className="mt-16 text-center">
          <h2 className="mb-4 bg-gradient-to-r from-blue-400 to-purple-600 text-3xl font-bold text-transparent"></h2>
          {/* <p className="text-xl text-blue-300 mb-8">
            Choose a course, take quizzes, and enhance your learning experience
          </p> */}
          <div className="flex flex-col items-center">
            <Link href="/courses">
              <Button className="mb-8 rounded-full bg-blue-600 px-8 py-3 text-sm font-semibold text-white shadow-lg transition-colors duration-300 hover:bg-blue-700 hover:shadow-blue-500/50">
                Explore Courses
              </Button>
            </Link>

            <Link href="/about">
              <Button
                variant="ghost"
                className="text-blue-300 hover:bg-blue-800/30 hover:text-blue-100"
              >
                About
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
