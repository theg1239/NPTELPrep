'use client';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { focusWithoutRing } from './controls';
import { Mark } from './icon';
export function Sheet({
  title,
  children,
  submit,
  busyText = 'Saving…',
  onSubmit,
  close,
}: {
  title: string;
  children: ReactNode;
  /** Without it the sheet only has its Close button. */
  submit: string | undefined;
  busyText?: string;
  onSubmit: (form: FormData) => Promise<string | void> | string | void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    shownAt = useRef(0);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const dismiss = useRef(close);
  useEffect(() => {
    dismiss.current = close;
  }, [close]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const opener = document.activeElement,
      ringed = !!opener?.matches(':focus-visible');
    el.showModal();
    shownAt.current = performance.now();
    // Safari would draw a focus ring around the Close button after a tap.
    heading.current?.focus();
    const marker = crypto.randomUUID();
    // A page returned to with Back still says where it was scrolled to then, and the router would go
    // there again when the sheet closes.
    const state: Record<string, unknown> = { ...history.state };
    delete state['__vinext_scrollX'];
    delete state['__vinext_scrollY'];
    // `Ready` goes to this place when the sheet has led to another page and Back is pressed there.
    history.replaceState({ ...state, place: window.scrollY }, '');
    history.pushState({ ...state, sheet: marker }, '');
    function back() {
      el?.close();
      dismiss.current();
    }
    function keepVisible() {
      el?.querySelector<HTMLElement>('input:focus,textarea:focus,select:focus')?.scrollIntoView({
        block: 'center',
      });
    }
    const viewport = window.visualViewport;
    window.addEventListener('popstate', back);
    viewport?.addEventListener('resize', keepVisible);
    return () => {
      window.removeEventListener('popstate', back);
      viewport?.removeEventListener('resize', keepVisible);
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected) {
        if (ringed) opener.focus({ preventScroll: true, focusVisible: true });
        else focusWithoutRing(opener);
      }
      if (history.state?.sheet === marker) history.back();
    };
  }, []);
  return (
    <dialog
      aria-labelledby="sheet-title"
      ref={ref}
      onCancel={e => {
        e.preventDefault();
        close();
      }}
      onClickCapture={e => {
        // The second half of a double tap on what opened the sheet.
        if (performance.now() - shownAt.current > 400) return;
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <form
        onSubmit={async e => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError('');
          try {
            const message = await onSubmit(new FormData(e.currentTarget));
            if (message) setError(message);
            else close();
          } catch {
            setError('Could not send. Try again.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="dh">
          <h2 id="sheet-title" ref={heading} tabIndex={-1}>
            {title}
          </h2>
          <button className="ib" type="button" aria-label="Close" onClick={close}>
            <Mark name="no" />
          </button>
        </div>
        {children}
        {error && (
          <p role="alert" className="none">
            {error}
          </p>
        )}
        {submit && (
          <div className="df">
            <button className="btn" aria-disabled={busy}>
              {busy ? busyText : submit}
            </button>
          </div>
        )}
      </form>
    </dialog>
  );
}
export function value(data: FormData, key: string) {
  const v = data.get(key);
  return typeof v === 'string' ? v.trim() : '';
}
export function Toast({ message, clear }: { message: string; clear: () => void }) {
  const [shown, show] = useState('');
  // Screen readers miss words that arrive with their box, or while a sheet still covers the page.
  useEffect(() => {
    const timer = setTimeout(() => show(message), message ? 100 : 0);
    return () => clearTimeout(timer);
  }, [message]);
  const done = useEffectEvent(clear);
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => done(), 2600);
      return () => clearTimeout(timer);
    }
  }, [message]);
  return (
    <div role="status" className={shown ? 'toast up' : 'toast'}>
      {shown}
    </div>
  );
}
