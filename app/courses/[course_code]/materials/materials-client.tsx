'use client';

import { saveBookmarks, loadBookmarks } from '@/lib/storage';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Video,
  FileText,
  Book,
  Music,
  ChevronRight,
  ChevronLeft,
  Bookmark,
  BookmarkCheck,
  Search,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { Material } from '@/lib/course-data';
import MaterialLinks from '@/components/material-links';
import { filterMaterials } from '@/lib/materials';
export default function MaterialsClient({
  courseCode,
  courseName,
  materials,
}: {
  courseCode: string;
  courseName: string;
  materials: Material[];
}) {
  const router = useRouter();
  const [limit, setLimit] = useState(24);
  const [searchTerm, setSearchTerm] = useState('');
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [filter, setFilter] = useState('all');
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const updateMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    updateMobile();
    window.addEventListener('resize', updateMobile);
    return () => window.removeEventListener('resize', updateMobile);
  }, []);

  useEffect(() => {
    setBookmarks(loadBookmarks(courseCode, materials));
  }, [courseCode, materials]);
  const getMaterialTypeIcon = (type: string) => {
    switch (type) {
      case 'video':
        return <Video className="h-5 w-5 text-blue-300" />;
      case 'transcript':
        return <FileText className="h-5 w-5 text-green-300" />;
      case 'book':
        return <Book className="h-5 w-5 text-purple-300" />;
      case 'audio':
        return <Music className="h-5 w-5 text-pink-300" />;
      default:
        return <FileText className="h-5 w-5 text-blue-300" />;
    }
  };

  const toggleBookmark = (materialId: string) => {
    setBookmarks(prev => {
      const newBookmarks = prev.includes(materialId)
        ? prev.filter(id => id !== materialId)
        : [...prev, materialId];

      saveBookmarks(courseCode, newBookmarks);
      return newBookmarks;
    });
  };

  const filteredMaterials = filterMaterials(materials, searchTerm, filter, bookmarks);
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-800 p-4 text-gray-100">
      <div className="container mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="mb-6 flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => router.push(`/courses/${courseCode}`)}
              className="flex items-center text-indigo-300 transition-colors hover:bg-indigo-900 hover:text-indigo-100"
            >
              <ChevronLeft className="mr-2 h-4 w-4" />
              Back to Course
            </Button>
          </div>

          <div className="mb-6 flex flex-col items-center justify-between gap-4 md:flex-row">
            <div className="relative w-full md:w-96">
              <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 transform text-gray-400" />
              <Input
                type="text"
                placeholder="Search materials..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="bg-opacity-50 border-gray-700 bg-gray-800 pl-10 text-gray-100 placeholder-gray-400"
              />
            </div>
            <div className="flex gap-2">
              {['all', 'bookmarked', 'videos', 'documents'].map(filterType => (
                <Button
                  key={filterType}
                  variant={filter === filterType ? 'default' : 'outline'}
                  onClick={() => setFilter(filterType)}
                  className={
                    filter === filterType
                      ? 'bg-indigo-600 hover:bg-indigo-700'
                      : 'border-indigo-600 text-indigo-300 hover:bg-indigo-900'
                  }
                >
                  {filterType.charAt(0).toUpperCase() + filterType.slice(1)}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex gap-6">
            <div
              className={`flex-1 transition-all duration-300 ${selectedMaterial ? 'md:w-1/2' : 'w-full'}`}
            >
              <ScrollArea className="h-[calc(100vh-12rem)]">
                <div className="grid grid-cols-1 gap-4">
                  {filteredMaterials.slice(0, limit).map(material => (
                    <Card
                      key={material.id}
                      className={`group bg-opacity-50 cursor-pointer border-gray-700 bg-gray-800 backdrop-blur-md transition-colors hover:border-indigo-500 ${selectedMaterial?.id === material.id ? 'border-indigo-500' : ''}`}
                      onClick={() => setSelectedMaterial(material)}
                    >
                      <div className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-3">
                            <div className="mt-1">{getMaterialTypeIcon(material.type)}</div>
                            <div>
                              <h3 className="mb-1 font-semibold text-indigo-300 group-hover:text-indigo-200">
                                {material.title}
                              </h3>
                              <p className="text-sm text-gray-400">
                                {material.type.charAt(0).toUpperCase() + material.type.slice(1)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={e => {
                                e.stopPropagation();
                                toggleBookmark(material.id);
                              }}
                              className="text-gray-400 hover:text-yellow-400"
                            >
                              {bookmarks.includes(material.id) ? (
                                <BookmarkCheck className="h-4 w-4 text-yellow-400" />
                              ) : (
                                <Bookmark className="h-4 w-4" />
                              )}
                            </Button>
                            <ChevronRight className="h-4 w-4 text-gray-500 transition-colors group-hover:text-indigo-300" />
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}
                  {limit < filteredMaterials.length && (
                    <Button onClick={() => setLimit(n => n + 24)}>Show more materials</Button>
                  )}
                </div>
              </ScrollArea>

              {filteredMaterials.length === 0 && (
                <div className="py-12 text-center">
                  <p className="text-gray-400">
                    {searchTerm
                      ? 'No materials found matching your search.'
                      : filter === 'bookmarked'
                        ? 'No bookmarked materials yet.'
                        : 'No materials available.'}
                  </p>
                </div>
              )}
            </div>

            {/* Desktop inline details panel */}
            {!isMobile && selectedMaterial && (
              <AnimatePresence>
                <motion.div
                  key="desktop-detail"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.3 }}
                  className="relative w-1/2 md:block"
                >
                  <Card className="bg-opacity-50 sticky top-4 border-gray-700 bg-gray-800 backdrop-blur-md">
                    <div className="p-4">
                      <div className="mb-4 flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-900">
                            {getMaterialTypeIcon(selectedMaterial.type)}
                          </div>
                          <div>
                            <h2 className="text-xl font-semibold text-indigo-300">
                              {selectedMaterial.title}
                            </h2>
                            <p className="text-sm text-gray-400">
                              {selectedMaterial.type.charAt(0).toUpperCase() +
                                selectedMaterial.type.slice(1)}
                            </p>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedMaterial(null)}
                          className="text-gray-400 hover:text-gray-200"
                        >
                          <X className="h-5 w-5" />
                        </Button>
                      </div>

                      <MaterialLinks material={selectedMaterial} />
                    </div>
                  </Card>
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        </motion.div>
      </div>

      <AnimatePresence>
        {isMobile && selectedMaterial && (
          <motion.div
            key="mobile-detail"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.3 }}
            className="bg-opacity-90 fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-gradient-to-br from-indigo-900 via-purple-900 to-pink-800 p-4"
          >
            <Card className="bg-opacity-50 mx-auto w-full max-w-2xl border-gray-700 bg-gray-800 backdrop-blur-md">
              <div className="p-4">
                <div className="mb-4 flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-900">
                      {getMaterialTypeIcon(selectedMaterial.type)}
                    </div>
                    <div>
                      <h2 className="text-xl font-semibold text-indigo-300">
                        {selectedMaterial.title}
                      </h2>
                      <p className="text-sm text-gray-400">
                        {selectedMaterial.type.charAt(0).toUpperCase() +
                          selectedMaterial.type.slice(1)}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedMaterial(null)}
                    className="text-gray-400 hover:text-gray-200"
                  >
                    <X className="h-5 w-5" />
                  </Button>
                </div>

                <MaterialLinks material={selectedMaterial} />
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
