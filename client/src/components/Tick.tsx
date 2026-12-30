import React from 'react';

/** A tick that is drawn by hand: the circle first, then the mark. */
export const Tick: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={`tick ${className}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" pathLength="1" /><path d="m7.5 12.5 3 3 6-6.5" pathLength="1" />
  </svg>
);
