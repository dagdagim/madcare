import React, { useLayoutEffect, useRef } from 'react';
import { ChevronLeft } from 'lucide-react';
import { calm, EASE } from '../utils/motion';

const show = (el: HTMLElement | null) => {
  if (!el) return;
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
};

/**
 * A list with the chosen record beside it. On a phone there is no room for both, so choosing a row
 * moves to the record, and a button moves back. Rows are buttons that carry aria-current.
 * Without a record a phone shows only the list.
 * `record` is the id of the chosen record: when it changes, the new record comes in from the side of the list.
 */
export const ListDetail: React.FC<{ list: React.ReactNode; children: React.ReactNode; wide?: boolean; record?: string }> = ({ list, children, wide, record }) => {
  const listRef = useRef<HTMLDivElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const shown = useRef(record);
  useLayoutEffect(() => {
    if (shown.current && record && shown.current !== record && !calm()) detailRef.current?.lastElementChild?.animate([{ opacity: 0.2, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE });
    shown.current = record;
  }, [record]);
  const opened = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button[aria-current]') && !matchMedia('(min-width: 1024px)').matches) requestAnimationFrame(() => show(detailRef.current));
  };
  return (
    <div className={`grid gap-5 items-start ${wide ? 'lg:grid-cols-[22rem_minmax(0,1fr)]' : 'lg:grid-cols-[20rem_minmax(0,1fr)]'}`}>
      <div ref={listRef} tabIndex={-1} className="min-w-0 scroll-mt-16 !outline-none" onClick={opened}>{list}</div>
      <div ref={detailRef} tabIndex={-1} className={`min-w-0 scroll-mt-16 max-lg:min-h-[85vh] !outline-none ${record ? '' : 'max-lg:hidden'}`}>
        <button type="button" className="lg:hidden flex items-center gap-1 -ml-1 mb-1 min-h-[44px] pr-3 text-sm font-semibold text-brand-700" onClick={() => show(listRef.current)}><ChevronLeft className="w-5 h-5" />Back to the list</button>
        {children}
      </div>
    </div>
  );
};
