/* Rises in the landing page's sections as they arrive.

   Marks the root `reveal-ready` so the hidden starting state only applies once
   this has run; elements with `data-reveal` get `is-in` the first time a bit
   of them is on screen, and are then left alone. With reduced motion the CSS
   never hides anything, so this only adds classes that change nothing. */

import { useEffect, type RefObject } from 'react';

export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const targets = Array.from(el.querySelectorAll<HTMLElement>('[data-reveal]'));
    /* Anything already on screen when the page opens shows at once. */
    const vh = window.innerHeight;
    targets.forEach((t) => {
      if (t.getBoundingClientRect().top < vh * 0.9) t.classList.add('is-in');
    });
    el.classList.add('reveal-ready');
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.01 },
    );
    targets.forEach((t) => {
      if (!t.classList.contains('is-in')) io.observe(t);
    });
    return () => io.disconnect();
  }, [root]);
}
