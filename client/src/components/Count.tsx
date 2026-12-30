import React, { useLayoutEffect, useRef } from 'react';
import { calm } from '../utils/motion';

/**
 * A total that counts to its new value, so a change is noticed. For office totals only:
 * a dose, a test result or a vital sign must never show a number that is not true, not even briefly.
 */
export const Count: React.FC<{ value: number }> = ({ value }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  useLayoutEffect(() => {
    const el = ref.current!, from = shown.current, start = performance.now();
    if (from === value || calm() || document.hidden) { shown.current = value; return; }
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / 550));
      shown.current = t === 1 ? value : Math.round(from + (value - from) * (1 - (1 - t) ** 3));
      el.textContent = shown.current.toLocaleString();
      if (t < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => { cancelAnimationFrame(frame); el.textContent = value.toLocaleString(); };
  }, [value]);
  return <span ref={ref}>{value.toLocaleString()}</span>;
};
