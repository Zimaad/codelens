import { memo, useEffect, useMemo, useRef } from 'react';
import { basename } from '../lib/languages';
import { colourLines } from '../lib/tokens';

const CHUNK = 80;

const Lines = memo(function Lines({ lines, from, links, target, onSelect }) {
  // Chunks off screen are skipped by the browser, so long files stay quick.
  return (
    <div className="chunk" style={{ containIntrinsicSize: `auto ${lines.length * 21}px` }}>
      {lines.map((tokens, i) => {
        const n = from + i + 1, link = links.get(n);
        return (
          <div key={n} id={`L${n}`} className="line" data-target={target?.[0] <= n && n <= target?.[1] ? true : undefined}>
            <span className="n">{n}</span>
            <code>{tokens.map(([kind, text], j) => (kind === 'other' ? text : <i key={j} className={`t-${kind}`}>{text}</i>))}</code>
            {link && <button type="button" className="jump" onClick={() => onSelect(link)} title={link}>{basename(link)}</button>}
          </div>
        );
      })}
    </div>
  );
});

/** Source with line numbers. Imports of files in this repository can be followed. */
export default function Code({ path, source, links, line, end, onSelect }) {
  const ref = useRef(null);
  const lines = useMemo(() => colourLines(source, path), [source, path]);
  const byLine = useMemo(() => new Map((links ?? []).map((l) => [l.line, l.path])), [links]);
  const target = useMemo(() => (line ? [line, end || line] : null), [line, end]);

  useEffect(() => {
    if (!line) {
      ref.current.scrollTop = 0;
      return undefined;
    }
    // Moves this box only. scrollIntoView would drag the whole page along with it.
    const find = () => {
      const box = ref.current, row = box?.querySelector(`#L${line}`);
      if (row) box.scrollTop += row.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight * 0.3;
    };
    find();
    // Skipped chunks get their true height only once they are near, so aim twice.
    const frame = requestAnimationFrame(() => requestAnimationFrame(find));
    return () => cancelAnimationFrame(frame);
  }, [path, line]);

  const chunks = [];
  for (let i = 0; i < lines.length; i += CHUNK) chunks.push(<Lines key={i} lines={lines.slice(i, i + CHUNK)} from={i} links={byLine} target={target} onSelect={onSelect} />);
  return <div className="code" ref={ref} tabIndex={0} role="region" aria-label={`Source of ${path}`}>{chunks}</div>;
}
