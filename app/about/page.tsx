import type { Metadata } from 'next';
import AboutClient from './about-client';

export const metadata: Metadata = {
  title: 'About NPTELPrep | Free NPTEL Learning Resources',
  description:
    'Learn about NPTELPrep, our mission to provide free NPTEL learning resources, and our course catalog.',
  keywords: [
    'NPTELPrep',
    'NPTEL courses',
    'open source NPTEL',
    'free NPTEL resources',
    'NPTEL learning platform',
  ],
  openGraph: {
    title: 'About NPTELPrep',
    description: 'Learn about NPTELPrep, our mission, and our course catalog.',
    type: 'website',
    url: 'https://nptelprep.in/about',
  },
};

export default function AboutPage() {
  return <AboutClient />;
}
