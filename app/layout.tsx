import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { site } from '@/lib/seo';
import { early } from '@/lib/early';
import { stay } from '@/lib/stay';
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
  if(s.recentWeek&&JSON.parse(s.recentWeek).last||/"open":true/.test(s.quizAttempts))d.resume='';
  if(c&&(s['answers_'+c[1]]||s.quizAttempts))d.saved=''
}catch{}`;
// A failed entry script, or a page cut off half way, cannot reach the React error boundary. Chrome
// leaves a cut off page loading for good, so one that has stopped growing counts as well.
const retry = `{
  const data=document.documentElement.dataset;
  let size=0,stalled;
  const broken=()=>data.scriptError='';
  addEventListener('error',e=>{
    if(e.target instanceof HTMLScriptElement && e.target.src.startsWith(location.origin+'/_next/static/')){
      stalled=false;
      broken()
    }
  },true);
  const watch=setInterval(()=>{
    const now=document.getElementsByTagName('*').length;
    if(now===size&&!('scriptError' in data)){stalled=true;broken()}
    size=now
  },6000);
  document.addEventListener('DOMContentLoaded',()=>{
    clearInterval(watch);
    const page=self[Symbol.for('vinext.navigationRuntime')]?.bootstrap?.rsc;
    if(!document.getElementById('offline')||page&&!page.done)broken();
    else if(stalled)delete data.scriptError
  });
  // On the window, as React holds back clicks on a page it is still waiting for.
  addEventListener('click',e=>{if(e.target.id==='retry-script')location.reload()},true);
  // The next page can be cut off too. The router then shows an error page of its own.
  addEventListener('error',()=>setTimeout(()=>{
    if(document.documentElement.id!=='__next_error__')return;
    try{
      if(Date.now()-sessionStorage.getItem('reloaded')<30000)return;
      sessionStorage.setItem('reloaded',Date.now())
    }catch{return}
    location.reload()
  }))
}`;
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: [saved, retry, stay, early].join('\n') }} />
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
