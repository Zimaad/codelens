import { useLayoutEffect, useRef, useState } from 'react';
import { basename, dirname } from '../lib/languages';

const SHOWN = 8;

function Column({ title, empty, links, side, onSelect }) {
  const [all, setAll] = useState(false);
  const shown = all ? links : links.slice(0, SHOWN);
  return (
    <section className="links-col" data-side={side}>
      <h3>{title}</h3>
      {links.length === 0 && <p className="soft">{empty}</p>}
      <ul>
        {shown.map((l) => (
          <li key={l.path}><button type="button" className="card" data-card={side} onClick={() => onSelect(l.path)}><b>{basename(l.path)}</b><span>{dirname(l.path) || 'top folder'}</span></button></li>
        ))}
      </ul>
      {links.length > SHOWN && <button type="button" className="plain" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${links.length}`}</button>}
    </section>
  );
}

/** One file with what uses it on the left and what it uses on the right. Clicking walks along. */
export default function Links({ path, users, uses, partial, onSelect, onOpen }) {
  const ref = useRef(null);
  const [lines, setLines] = useState({ width: 0, height: 0, paths: [] });

  useLayoutEffect(() => {
    const box = ref.current;
    const draw = () => {
      const origin = box.getBoundingClientRect();
      const centre = box.querySelector('.links-self').getBoundingClientRect();
      const paths = centre.width < origin.width * 0.6 ? [...box.querySelectorAll('[data-card]')].map((card) => {
        const c = card.getBoundingClientRect(), left = card.dataset.card === 'users';
        const ax = (left ? c.right : centre.right) - origin.left, ay = (left ? c.top + c.height / 2 : centre.top + centre.height / 2) - origin.top;
        const bx = (left ? centre.left : c.left) - origin.left, by = (left ? centre.top + centre.height / 2 : c.top + c.height / 2) - origin.top;
        const mid = (ax + bx) / 2;
        return { d: `M${ax} ${ay}H${mid}V${by}H${bx}`, side: left ? 'in' : 'out' };
      }) : [];
      setLines({ width: box.scrollWidth, height: box.scrollHeight, paths });
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(box);
    for (const child of box.children) observer.observe(child);
    return () => observer.disconnect();
  }, [path]);

  return (
    <div className="links" ref={ref}>
      <svg className="routes" key={path} width={lines.width} height={lines.height} aria-hidden="true">{lines.paths.map((l, i) => <g key={i} className={l.side}><path d={l.d} pathLength="1" /></g>)}</svg>
      <Column key={`a${path}`} side="users" title={`Used by ${users.length}`} links={users} empty={partial ? 'No file read so far uses it.' : 'No other file uses it.'} onSelect={onSelect} />
      <div className="links-self"><b>{basename(path)}</b><span>{dirname(path) || 'top folder'}</span>{onOpen && <button type="button" className="plain" onClick={() => onOpen(path)}>Read the code</button>}</div>
      <Column key={`b${path}`} side="uses" title={`Uses ${uses.length}`} links={uses} empty="It uses no other file here." onSelect={onSelect} />
    </div>
  );
}
