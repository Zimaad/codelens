import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { languageName } from '../lib/languages';
import { useReveal } from '../hooks/useReveal';
import Icon from './Icon';

const projects = [
  ['FastAPI', 'fastapi/fastapi', 'py', '#448cf1', 'layers'],
  ['Express', 'expressjs/express', 'js', '#f5b929', 'nodes'],
  ['Vue', 'vuejs/core', 'ts', '#39bd8d', 'modules'],
  ['Gin', 'gin-gonic/gin', 'go', '#25b8d2', 'steps'],
  ['Excalidraw', 'excalidraw/excalidraw', 'ts', '#a08bef', 'canvas'],
  ['ripgrep', 'BurntSushi/ripgrep', 'rs', '#fa7543', 'search'],
];

// Each tile is drawn around the centre of its top face.
function Tile({ x, y, size, height, accent, order }) {
  const half = size / 2;
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={accent ? 'tile accent' : 'tile'} style={{ '--order': order }}>
        <path className="west" d={`M-${size} 0 0 ${half}v${height}l-${size} -${half}Z`} />
        <path className="east" d={`M${size} 0 0 ${half}v${height}l${size} -${half}Z`} />
        <path className="roof" d={`M-${size} 0 0 -${half} ${size} 0 0 ${half}Z`} />
        {size > 30 && <path d="M-29 8v3m4-1v3m4-1v3" strokeWidth="1.5" />}
      </g>
    </g>
  );
}

function Sculpture({ shape }) {
  return (
    <svg viewBox="0 0 144 126" aria-hidden="true" className="sculpture" strokeLinejoin="round">
      <g className="guides">
        <path d="M8 47l122 61M14 108l122-61M72 4v116" strokeDasharray="2 4" />
        <path d="M10 86h8m-4-4v8m101-66h8m-4-4v8" />
      </g>
      {shape === 'layers' && <>
        <path className="guides" d="M32 38v47m80-47v47" strokeDasharray="3 3" />
        {[0, 1, 2].map((i) => <Tile key={i} x={72} y={82 - i * 24} size={40} height={9} accent={i === 2} order={i} />)}
      </>}
      {shape === 'nodes' && <>
        <path className="wire" pathLength="1" d="M37 71V46l35 17 35-17v25M72 29v61" />
        <Tile x={72} y={26} size={19} height={18} accent order={0} />
        <Tile x={37} y={66} size={19} height={18} order={1} />
        <Tile x={107} y={66} size={19} height={18} order={2} />
        <Tile x={72} y={87} size={19} height={18} order={3} />
      </>}
      {shape === 'modules' && <>
        {[0, 1, 2, 3].map((i) => <Tile key={i} x={[72, 46, 98, 72][i]} y={[37, 50, 50, 63][i]} size={23} height={34} order={i} />)}
        <Tile x={72} y={26} size={23} height={20} order={4} accent />
      </>}
      {shape === 'steps' && [0, 1, 2].map((i) => (
        <Tile key={i} x={98 - i * 26} y={30 + i * 26} size={23} height={50 - i * 13} accent={i === 0} order={2 - i} />
      ))}
      {shape === 'canvas' && <>
        <Tile x={72} y={76} size={48} height={10} order={0} />
        <path className="guides" d="M47 35v40m50-40v40M72 48v40" strokeDasharray="3 3" />
        <Tile x={47} y={42} size={22} height={8} order={1} />
        <Tile x={97} y={42} size={22} height={8} order={2} />
        <Tile x={72} y={54} size={22} height={8} order={3} accent />
      </>}
      {shape === 'search' && <>
        <Tile x={72} y={78} size={44} height={9} order={0} />
        <path className="wire" pathLength="1" d="M72 36v44" />
        <Tile x={72} y={32} size={28} height={24} order={1} accent />
      </>}
    </svg>
  );
}

export default function Projects() {
  const reveal = useReveal();
  const list = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const row = list.current;
    const check = () => {
      const start = row.scrollLeft < 2;
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2;
      setEdges((last) => last.start === start && last.end === end ? last : { start, end });
    };
    const observer = new ResizeObserver(check);
    observer.observe(row);
    row.addEventListener('scroll', check);
    return () => { observer.disconnect(); row.removeEventListener('scroll', check); };
  }, []);

  const move = (direction) => {
    const row = list.current;
    const step = row.children[1].offsetLeft - row.children[0].offsetLeft;
    row.scrollBy({ left: direction * step });
  };

  return (
    <section id="projects" aria-labelledby="project-heading" ref={reveal}>
      <div className="project-heading">
        <h2 id="project-heading">Explore open source</h2>
        <button type="button" aria-label="Previous projects" disabled={edges.start} onClick={() => move(-1)}><Icon name="arrow" /></button>
        <button type="button" aria-label="Next projects" disabled={edges.end} onClick={() => move(1)}><Icon name="arrow" /></button>
      </div>
      <ul className="projects" ref={list}>
        {projects.map(([name, repo, lang, color, shape], i) => (
          <li key={repo} style={{ '--color': color, '--i': i }}>
            <Link to={`/${repo}`}>
              <strong>{name}<Icon name="external" size={16} /></strong>
              <code>{repo}</code>
              <span>{languageName(lang)}</span>
              <Sculpture shape={shape} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
