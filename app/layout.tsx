import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { site } from '@/lib/seo';
import './globals.css';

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
// Runs before the first paint. Saved progress lives only in the browser, so the served page
// cannot know about it. This keeps room for what is about to appear.
const saved = `try{let d=document.documentElement.dataset;if(history.state?.quizAttempt)d.saved='';let s=localStorage,c=/^\\/courses\\/(\\d{9})/.exec(location.pathname);if(s.recentWeek&&JSON.parse(s.recentWeek).last)d.resume='';if(c&&(s['answers_'+c[1]]||s.quizAttempts))d.saved=''}catch{}`;
// A failed entry script cannot reach the React error boundary.
const retry = `addEventListener('error',e=>{
  if(e.target instanceof HTMLScriptElement && e.target.src.startsWith(location.origin+'/_next/static/')){
    document.documentElement.dataset.scriptError='';
    const bind=()=>document.getElementById('retry-script').onclick=()=>location.reload();
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);
    else bind()
  }
},true)`;
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: saved + retry }} />
        <link
          rel="preload"
          href="/source.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <div role="alert" className="script-error">
          This page didn’t finish loading.
          <button className="btn" id="retry-script">
            Try again
          </button>
        </div>
        {children}
      </body>
    </html>
  );
}
