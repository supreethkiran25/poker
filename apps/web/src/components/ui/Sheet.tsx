import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { isMobileLayout } from '../../utils/mobileNavigation.js';

export function Sheet({ title, children, onClose, dismissible = true }: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  const closeRequest = useRef(onClose);
  const drag = useRef<number>();
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const active = document.activeElement;
    const mobile = isMobileLayout();
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const previousOverflow = root.style.overflow;
    const setHeight = () => {
      const visibleHeight = viewport?.height ?? innerHeight;
      dialog.style.setProperty('--sheet-viewport', `${visibleHeight}px`);
      const bottom = Math.max(0, innerHeight - visibleHeight - (viewport?.offsetTop ?? 0));
      dialog.style.setProperty('--sheet-keyboard-offset', `${bottom}px`);
    };
    const marker = history.state?.pokerSheet ?? crypto.randomUUID();
    const onBack = (event: PopStateEvent) => {
      if (event.state?.pokerSheet === marker) return;
      event.stopImmediatePropagation();
      closeRef.current();
    };
    let closing = false;
    if (mobile) {
      if (!history.state?.pokerSheet) history.pushState({ ...history.state, pokerSheet: marker }, '', location.href);
      window.addEventListener('popstate', onBack, true);
      root.style.overflow = 'hidden';
      setHeight();
      viewport?.addEventListener('resize', setHeight);
    }
    closeRequest.current = () => {
      if (!mobile || history.state?.pokerSheet !== marker) return closeRef.current();
      if (!closing) {
        closing = true;
        history.back();
      }
    };
    dialog.showModal();
    return () => {
      dialog.close();
      if (mobile) {
        root.style.overflow = previousOverflow;
        window.removeEventListener('popstate', onBack, true);
        viewport?.removeEventListener('resize', setHeight);
        queueMicrotask(() => {
          if (history.state?.pokerSheet === marker && !document.querySelector('dialog[open]')) {
            const state = { ...history.state };
            delete state.pokerSheet;
            history.replaceState(state, '');
          }
        });
      }
      if (active instanceof HTMLElement) active.focus({ preventScroll: true });
    };
  }, []);

  return <dialog ref={ref} className="club-sheet" aria-label={title} onCancel={event => { event.preventDefault(); closeRequest.current(); }}>
    <header data-swipe={dismissible} onPointerDown={event => {
      if (!dismissible || !isMobileLayout() || event.pointerType !== 'touch' ||
          (event.target as HTMLElement).closest('button') || ref.current?.scrollTop) return;
      drag.current = event.clientY;
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerCancel={() => { drag.current = undefined; }} onPointerUp={event => {
      const start = drag.current;
      drag.current = undefined;
      if (start !== undefined && event.clientY - start > 70) closeRequest.current();
    }}><h2>{title}</h2><button type="button" className="club-icon" aria-label="Close" onClick={() => closeRequest.current()}><X size={20}/></button></header>
    {children}
  </dialog>;
}
