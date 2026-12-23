import { Fragment, useEffect, useRef } from 'react';

/** A heading whose words rise into place when it scrolls into view. */
export default function Words({ as: Tag = 'h2', text, className = '' }) {
  const ref = useRef(null);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-in');
      observer.disconnect();
    }, { threshold: 0.2 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`words ${className}`}>
      {text.split(' ').map((word, i) => <Fragment key={i}>{i > 0 && ' '}<span className="w"><span style={{ '--i': i }}>{word}</span></span></Fragment>)}
    </Tag>
  );
}
