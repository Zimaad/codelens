import { useEffect, useRef } from 'react';

/** Start an entrance once, when the element first comes into view. */
export function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.disconnect();
    }, { threshold: 0.12 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return ref;
}
