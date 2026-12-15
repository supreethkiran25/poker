import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function Sheet({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const active = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (active instanceof HTMLElement) active.focus({ preventScroll: true });
    };
  }, []);

  return <dialog ref={ref} className="club-sheet" aria-label={title} onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2>{title}</h2><button type="button" className="club-icon" aria-label="Close" onClick={onClose}><X size={20}/></button></header>
    {children}
  </dialog>;
}
