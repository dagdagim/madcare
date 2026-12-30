import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { fadeAway } from '../utils/motion';

interface Props {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}

export const Modal: React.FC<Props> = ({ title, onClose, children, footer, wide }) => {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Read before a field in the dialog takes the focus, so closing goes back to the button that opened it.
  const [before] = useState(() => document.activeElement as HTMLElement | null);

  useLayoutEffect(() => {
    const veil = ref.current!.parentElement;
    return () => fadeAway(veil);
  }, []);

  useEffect(() => {
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus(); // A field with autoFocus keeps it.
    const onKey = (e: KeyboardEvent) => {
      const open = document.querySelectorAll('[role="dialog"]');
      if (open[open.length - 1] !== ref.current) return; // Only the dialog on top answers.
      if (e.key === 'Escape') return closeRef.current();
      if (e.key !== 'Tab') return;
      const stops = [...ref.current!.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')].filter(x => x.offsetParent);
      const first = stops[0], last = stops[stops.length - 1];
      if (e.shiftKey ? document.activeElement === first || document.activeElement === ref.current : document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);

  // The dialog lives at the end of the page, so a form in it is never inside another form. React still passes
  // submit events up to the component that opened the dialog, so they stop here.
  return createPortal(
    <div onSubmit={e => e.stopPropagation()} className="veil fixed inset-0 z-50 bg-deep-navy/50 flex items-end sm:items-center justify-center sm:p-4" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`sheet bg-white w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} rounded-t-3xl sm:rounded-3xl shadow-modal max-h-[92vh] flex flex-col !outline-none`}>
        <div className="flex items-center justify-between gap-4 px-5 py-2 border-b border-border-gray" data-noprint>
          <h2 className="text-base font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="-mr-2 p-3 rounded-xl hover:bg-soft-gray"><X className="w-5 h-5" /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
        {footer && <div className="px-5 py-3.5 border-t border-border-gray flex flex-wrap justify-end gap-2" data-noprint>{footer}</div>}
      </div>
    </div>,
    document.body
  );
};
