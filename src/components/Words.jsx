import { Fragment } from 'react';
import { useReveal } from '../hooks/useReveal';

/** A heading whose words rise into place when it scrolls into view. */
export default function Words({ as: Tag = 'h2', text, className = '' }) {
  const ref = useReveal();
  let index = 0;
  return (
    <Tag ref={ref} aria-label={text.replaceAll('\n', ' ')} className={`words ${className}`}>
      {text.split('\n').map((line, row) => (
        <span key={row} className="phrase">
          {line.split(' ').map((word, i) => <Fragment key={i}>{i > 0 && ' '}<span className="w"><span style={{ '--i': index++ }}>{word}</span></span></Fragment>)}
        </span>
      ))}
    </Tag>
  );
}
