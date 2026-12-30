'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ChevronLeft,
  Bookmark,
  BookmarkCheck,
  Video,
  FileText,
  Book,
  Music,
  MessageSquare,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Material } from '@/lib/course-data';
import MaterialLinks from '@/components/material-links';
export default function MaterialViewClient({
  courseCode,
  material,
}: {
  courseCode: string;
  material: Material;
}) {
  const router = useRouter();
  const [bookmarked, setBookmarked] = useState(false);

  useEffect(() => {
    setBookmarked(
      JSON.parse(localStorage.getItem('bookmarks_' + courseCode) || '[]').includes(material.id)
    );
  }, [courseCode, material.id]);
  const toggleBookmark = () => {
    if (!material) return;

    setBookmarked(prev => {
      const newState = !prev;

      const savedBookmarks = localStorage.getItem(`bookmarks_${courseCode}`);
      let bookmarks: string[] = savedBookmarks ? JSON.parse(savedBookmarks) : [];

      if (newState) {
        if (!bookmarks.includes(material.id)) {
          bookmarks.push(material.id);
        }
      } else {
        bookmarks = bookmarks.filter(id => id !== material.id);
      }

      localStorage.setItem(`bookmarks_${courseCode}`, JSON.stringify(bookmarks));
      return newState;
    });
  };

  const renderMaterialTypeIcon = () => {
    if (!material) return null;

    switch (material.type) {
      case 'video':
        return <Video className="h-6 w-6 text-blue-300" />;
      case 'transcript':
        return <FileText className="h-6 w-6 text-green-300" />;
      case 'book':
        return <Book className="h-6 w-6 text-purple-300" />;
      case 'audio':
        return <Music className="h-6 w-6 text-pink-300" />;
      default:
        return <FileText className="h-6 w-6 text-blue-300" />;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-800 text-gray-100">
      <div className="container mx-auto max-w-5xl p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="mb-6 flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => router.push(`/courses/${courseCode}/materials`)}
              className="flex items-center text-indigo-300 transition-colors hover:bg-indigo-900 hover:text-indigo-100"
            >
              <ChevronLeft className="mr-2 h-4 w-4" />
              Back to Materials
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleBookmark}
              className="text-gray-400 hover:text-yellow-400"
            >
              {bookmarked ? (
                <BookmarkCheck className="h-5 w-5 text-yellow-400" />
              ) : (
                <Bookmark className="h-5 w-5" />
              )}
            </Button>
          </div>

          <Card className="border-gray-700 bg-gray-800 bg-opacity-50 backdrop-blur-md">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-900">
                  {renderMaterialTypeIcon()}
                </div>
                <div>
                  <CardTitle className="text-2xl text-indigo-300">{material.title}</CardTitle>
                  <p className="mt-1 text-sm text-gray-400">
                    {material.type.charAt(0).toUpperCase() + material.type.slice(1)}
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <MaterialLinks material={material} />
              <div className="mt-6">
                <h3 className="mb-3 text-lg font-semibold text-indigo-300">Related Resources</h3>
                <Button
                  variant="outline"
                  className="mb-3 w-full border-indigo-600 text-indigo-300 hover:bg-indigo-900"
                  onClick={() => router.push(`/courses/${courseCode}/discussions`)}
                >
                  <MessageSquare className="mr-2 h-4 w-4" />
                  Join Discussion
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
