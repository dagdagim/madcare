import { useLayoutEffect, useRef } from 'react';

/** People can ask their phone or computer for less movement. Then nothing here moves. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/**
 * A list whose rows travel to their new place, and where a row that has just arrived is tinted for a moment.
 * Change `scope` when the person searches or picks another tab: then it is a different list, and nothing should move.
 */
export const useRows = <T extends HTMLElement>(scope: string, tint = '#cfe8e6') => {
  const ref = useRef<T>(null);
  const last = useRef<{ scope: string; tops: Map<Element, number> }>();
  useLayoutEffect(() => {
    const rows = [...(ref.current?.children || [])] as HTMLElement[];
    const tops = new Map<Element, number>(rows.map(r => [r, r.offsetTop]));
    const before = last.current;
    last.current = { scope, tops };
    if (!before || before.scope !== scope || !before.tops.size || rows.length > 150 || document.hidden || calm()) return;
    rows.forEach(r => {
      const from = before.tops.get(r), to = tops.get(r)!;
      if (from === undefined) r.animate([{ backgroundColor: tint, opacity: 0 }, { backgroundColor: tint, opacity: 1, offset: 0.15 }, { backgroundColor: 'transparent' }], { duration: 1500, easing: 'ease-out' });
      else if (from !== to) r.animate([{ transform: `translateY(${from - to}px)` }, { transform: 'none' }], { duration: 280, easing: EASE });
    });
  });
  return ref;
};

/** Something that React has just removed fades out as a lifeless copy, so closing never waits for an animation. */
export const fadeAway = (el: HTMLElement | null) => {
  if (!el || calm() || document.hidden) return;
  const copy = el.cloneNode(true) as HTMLElement;
  [copy, ...copy.querySelectorAll('*')].forEach(x => ['id', 'role', 'aria-label', 'data-print', 'name', 'form'].forEach(a => x.removeAttribute(a)));
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.setAttribute('data-noprint', '');
  copy.classList.add('leaving');
  document.body.append(copy);
  // Scroll positions are not copied, so the inside of a long dialog would jump.
  const from = el.querySelectorAll('.overflow-y-auto');
  copy.querySelectorAll('.overflow-y-auto').forEach((x, i) => { x.scrollTop = from[i]?.scrollTop || 0; });
  setTimeout(() => copy.remove(), 150);
  queueMicrotask(() => { if (el.isConnected) copy.remove(); }); // Development mode closes and reopens everything once. Nothing really left.
};

const CHOSEN = ['aria-pressed', 'aria-selected', 'aria-current'];
const isOn = (value: string | null) => value === 'true' || value === 'page';
const groupOf = (el: Element, attribute: string) => (attribute === 'aria-current' ? el.closest('nav, ul') : el.parentElement);

/** Slides the "chosen" mark from the old button to the new one. The buttons keep their normal colours before and after. */
const glide = (from: Element, to: HTMLElement) => {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  if (!a.width || !b.width) return;
  const kind = to.matches('[role="tab"], [data-mark="line"]') ? 'line' : to.closest('li') && to.getAttribute('aria-current') === 'true' ? 'row' : 'pill';
  const transition = to.style.transition;
  to.style.transition = 'none'; // Read the final colour, not one halfway through a change.
  const style = getComputedStyle(to);
  to.style.setProperty('--mark', kind === 'pill' ? style.backgroundColor : '#11706c');
  to.dataset.glide = kind;
  const move = to.animate(
    [{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${kind === 'row' ? 1 : a.width / b.width}, ${kind === 'line' ? 1 : a.height / b.height})` }, { transform: 'none' }],
    { duration: 240, easing: EASE, pseudoElement: '::before' }
  );
  const end = () => {
    delete to.dataset.glide;
    void to.offsetWidth;
    to.style.transition = transition;
  };
  move.onfinish = end;
  move.oncancel = end;
};

/** Watches every tab, filter, list and menu in the app, so no page has to ask for the sliding mark. */
export const watchChoices = () =>
  new MutationObserver(changes => {
    if (calm() || document.hidden) return;
    const on: Array<[HTMLElement, string]> = [], off: Array<[HTMLElement, string]> = [];
    changes.forEach(c => {
      const el = c.target as HTMLElement, now = isOn(el.getAttribute(c.attributeName!));
      if (now !== isOn(c.oldValue)) (now ? on : off).push([el, c.attributeName!]);
    });
    on.forEach(([el, attribute]) => {
      const group = groupOf(el, attribute);
      const old = off.find(([o, a]) => a === attribute && o.isConnected && groupOf(o, a) === group);
      if (old && el.getAttribute('role') !== 'option') glide(old[0], el);
    });
  }).observe(document.body, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: CHOSEN });
