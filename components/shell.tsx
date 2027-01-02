import type { ReactNode } from 'react';
import { Go } from './go';
import { Mark, Icon, type IconName } from './icon';
export const github = 'https://github.com/theg1239/nptel-quiz';
export function Page({
  children,
  home = false,
  course = false,
}: {
  children: ReactNode;
  home?: boolean;
  course?: boolean;
}) {
  return (
    <>
      <header className="bar">
        <Go className="logo" href="/" soon={!home}>
          <svg className="n" width="29" height="24" viewBox="0 0 34 28" aria-hidden="true">
            <path d="M0 26 7 2h7l7 13 4-13h8l-7 24h-7l-7-13-4 13z" />
          </svg>
          NPTELPrep
        </Go>
        {!home && (
          <Go className="find" href="/#search">
            <Mark name="find" />
            <span>Find a course</span>
          </Go>
        )}
      </header>
      <main className={'wrap ' + (home ? 'home' : course ? 'hasnav' : '')}>{children}</main>
      <Foot home={home} />
    </>
  );
}
export function Foot({ answers = false, home = false }: { answers?: boolean; home?: boolean }) {
  return (
    <footer className="wrap site">
      {/* These pages have no logo or search at the top. */}
      {answers && <Go href="/#search">Find a course</Go>}
      {/* On phones the home page is one screen, with room for one line here. */}
      {!home && <Go href="/guides">Guides</Go>}
      <Go href="/about">About</Go>
      <a href={github} target="_blank" rel="noopener">
        GitHub
      </a>
      <span>
        {answers
          ? 'Past NPTEL assignments, free on NPTELPrep. Not run by NPTEL.'
          : 'Free, and not run by NPTEL.'}
      </span>
    </footer>
  );
}
/** A page that says why there is nothing here and what to do next. */
export function Notice({
  icon,
  title,
  text,
  children,
}: {
  icon: IconName;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <Page>
      <div className="notice">
        <Icon name={icon} color="h0" />
        <h1>{title}</h1>
        <p>{text}</p>
        <div className="acts">{children}</div>
      </div>
    </Page>
  );
}
