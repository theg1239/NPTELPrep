import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { site } from '@/lib/seo';
import { stay } from '@/lib/stay';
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
        <script dangerouslySetInnerHTML={{ __html: saved + retry + '\n' + stay }} />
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
      </body>
    </html>
  );
}
