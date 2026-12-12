// Cards that fade and slide up a little as they scroll into view, once each. Only opacity and transform change
// (no layout shift), and the hidden state only exists while the observer is working: the list gets the
// `reveal-on` class from here, so with no JavaScript, no IntersectionObserver or prefers-reduced-motion the
// cards are simply visible. A card that shows up because of a filter or a new sort is shown at once if it is
// already on screen (filters stay instant); one below the fold still reveals when scrolled to.
import { useEffect, useLayoutEffect, useRef } from 'react';

const STAGGER_MS = 60;
const MAX_STAGGER = 5;

export function useReveal(listRef, dep) {
  const io = useRef(null);
  const first = useRef(true);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (!io.current) {
      io.current = new IntersectionObserver((entries) => {
        // the cards that come in together are staggered left to right, top to bottom
        const shown = entries.filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
        shown.forEach((e, i) => {
          e.target.style.transitionDelay = `${Math.min(i, MAX_STAGGER) * STAGGER_MS}ms`;
          e.target.classList.add('is-in');
          io.current.unobserve(e.target);
        });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    }
    list.classList.add('reveal-on');
    const h = window.innerHeight;
    for (const item of list.children) {
      if (item.classList.contains('is-in')) continue;
      const r = item.getBoundingClientRect();
      if (!first.current && r.top < h && r.bottom > 0) item.classList.add('is-in', 'is-instant');
      else io.current.observe(item);
    }
    first.current = false;
  }, [listRef, dep]);

  useEffect(() => () => io.current?.disconnect(), []);
}
