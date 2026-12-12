import { useEffect, type RefObject } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Progressive scroll-reveal observer for editorial panels, podium rows, and sprint cards.
 * Honors prefers-reduced-motion by showing every element immediately with zero transition.
 */
export function useScrollReveal(containerRef: RefObject<HTMLElement | null>, depsKey: string) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (nodes.length === 0) return;

    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(REDUCED_MOTION_QUERY).matches;

    if (reduced || typeof IntersectionObserver === 'undefined') {
      for (const node of nodes) node.classList.add('in');
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.1, rootMargin: '0px 0px -32px 0px' },
    );

    for (const node of nodes) {
      if (!node.classList.contains('in')) observer.observe(node);
    }

    return () => observer.disconnect();
  }, [containerRef, depsKey]);
}
