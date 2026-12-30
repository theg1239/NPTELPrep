import { Go } from '@/components/go';
import { Notice } from '@/components/shell';
export const metadata = { title: 'Page not found', robots: { index: false } };
export default function NotFound() {
  return (
    <Notice
      icon="doc"
      title="There is no page here"
      text="The link may be old, or the address mistyped."
    >
      <Go className="btn" href="/#search">
        Find a course
      </Go>
      <Go className="btn quiet" href="/">
        Go home
      </Go>
    </Notice>
  );
}
