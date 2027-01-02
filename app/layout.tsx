import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { site } from '@/lib/seo';
import { early } from '@/lib/early';
import { formulaFont } from '@/lib/formula-font';
import { standIn } from '@/lib/stand-in';
import { retry, stay } from '@/lib/stay';
import { textSize } from '@/lib/text-size';
import { Ready } from '@/components/ready';
import './globals.css';
// What the layout imports comes with the first page. A page's own code would only be asked for once
// its data has arrived, which is a second wait after a tap on a slow connection.
import '@/app/courses/[course_code]/lectures/lectures';
import '@/app/courses/[course_code]/practice-grid';
import '@/components/course-tools';
import '@/components/home';
import '@/components/question';
import '@/components/quiz';
import '@/components/reader';
import '@/components/tasks';

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: 'NPTELPrep', template: '%s | NPTELPrep' },
  description: 'Practise past NPTEL assignments. Find courses, lecture videos and transcripts.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/n.svg', apple: '/icon-192.png' },
};
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#14161a' },
  ],
};
// Restore a draft saved after WebKit limited history writes, before the router
// replaces the navigation entry state. Reserve room for saved progress before paint.
const saved = `try{
  const draft=window.navigation?.currentEntry?.getState()?.quizAttempt;
  if(draft)history.replaceState({...history.state,quizAttempt:draft},'')
}catch{}
try{
  const d=document.documentElement.dataset;
  if(history.state?.quizAttempt)d.saved='';
  const s=localStorage,c=/^\\/courses\\/(\\d{9})/.exec(location.pathname);
  const has=k=>{try{return JSON.parse(s[k])}catch{}};
  if(has('recentWeek')?.last||has('recentLecture')?.last||/"open":true/.test(s.quizAttempts))d.resume='';
  if(c&&location.pathname==='/courses/'+c[1]+'/lectures'&&!location.search&&has('recentLecture')?.[c[1]])d.resumeLecture='';
  if(c&&(s['answers_'+c[1]]||s.quizAttempts))d.saved=''
}catch{}`;
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: [standIn, formulaFont, textSize, saved, retry, stay, early].join('\n'),
          }}
        />
        <link
          rel="preload"
          href="/source.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <div role="alert" className="script-error" data-nosnippet="">
          This page didn’t finish loading.
          <button className="btn" id="retry-script">
            Try again
          </button>
        </div>
        {children}
        <div role="status" id="offline" className="toast" />
        <Ready />
      </body>
    </html>
  );
}
