import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import sample from '../sample.json';
import Icon from './Icon';

// An exploded view of the sample's src directory. Coordinates are in the
// floor plane. The links themselves come from the same graph as the flat plan.
const blocks = [
  // file, x, y, width, depth, height
  ['index', -122, -122, 59, 59, 54],
  ['types.d', -45, -129, 34, 65, 19],
  ['react', -6, -129, 63, 65, 43],
  ['react/shallow', 62, -129, 65, 25, 14],
  ['traditional', -130, -45, 68, 48, 34],
  ['vanilla/shallow', -130, 8, 32, 52, 18],
  ['shallow', -93, 8, 31, 52, 18],
  ['middleware/immer', 69, -99, 58, 40, 20],
  ['vanilla', -40, -40, 80, 80, 82],
  ['middleware/devtools', -116, 77, 76, 58, 44],
  ['middleware/redux', -35, 77, 41, 58, 24],
  ['middleware/combine', 65, -41, 65, 35, 22],
  ['middleware/persist', 65, -1, 65, 57, 40],
  ['middleware/ssrSafe', 25, 77, 35, 60, 19],
  ['middleware', 65, 77, 63, 60, 35],
  ['middleware/subscribeWithSelector', 65, 142, 63, 20, 15],
].map(([file, x, y, w, d, h]) => ({ file, path: `src/${file}.ts`, x, y, w, d, h }));
const byPath = new Map(blocks.map((b) => [b.path, b]));
const tour = ['vanilla', 'middleware', 'index', 'middleware/devtools'].map((name) => `src/${name}.ts`);
const labels = {
  index: [-36, -66, 'end'],
  react: [66, -66, 'start'],
  'middleware/devtools': [28, 125, 'middle'],
  'middleware/persist': [64, 69, 'start'],
};

const project = (x, y, z = 0) => [310 + (x - y) * 1.14, 268 + (x + y) * 0.62 - z];
const top = ({ x, y, w, d, h }) => project(x + w / 2, y + d / 2, h);
const face = (w, d) => `M0 0l${w * 1.14} ${w * 0.62} ${-d * 1.14} ${d * 0.62} ${-w * 1.14} ${-w * 0.62}Z`;

function Block({ block, active, select, preview }) {
  const { x, y, w, d, h, file, path } = block;
  const core = file === 'vanilla';
  const left = `M${-d * 1.14} ${d * 0.62}l${w * 1.14} ${w * 0.62}v${h}l${-w * 1.14} ${-w * 0.62}Z`;
  const right = `M${w * 1.14} ${w * 0.62}l${-d * 1.14} ${d * 0.62}v${h}l${d * 1.14} ${-d * 0.62}Z`;
  return (
    <g transform={`translate(${project(x, y, h)})`}>
      <g className={`building${core ? ' core' : ''}`} role="button" tabIndex="0" aria-label={`Trace ${path}`} aria-pressed={active}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') preview(path); }}
        onPointerLeave={() => preview(null)} onClick={() => select(path)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(path); } }}>
        <path d={left} className="west" />
        <path d={right} className="east" />
        <path d={right} fill="url(#hatch)" stroke="none" />
        <path d={face(w, d)} className="roof" />
        {core && <path transform="translate(0 50)" d="m-18-9-14 9 14 9m36-18 14 9-14 9M7-16-7 16" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" />}
        {!core && w > 42 && d > 32 && <path d="M11 12v17m6-17v11m6-11v20" transform="matrix(1.14 .62 -1.14 .62 0 0)" stroke="currentColor" opacity=".26" strokeWidth="2" />}
      </g>
    </g>
  );
}

function Traces({ focus, connected }) {
  const from = byPath.get(focus);
  const [x, y] = top(from);
  return (
    <g className="atlas-traces" aria-hidden="true">
      {connected.map((block) => {
        const [tx, ty] = top(block);
        const z = Math.min(62, Math.max(from.h, block.h) + 16);
        const bend = project(block.x + block.w / 2, from.y + from.d / 2, z);
        const d = `M${x} ${y}V${y + from.h - z}L${bend} ${tx} ${ty + block.h - z}V${ty}`;
        return (
          <g key={block.path}>
            <path d={d} pathLength="1" />
            <circle cx={tx} cy={ty} r="4" />
          </g>
        );
      })}
      <circle cx={x} cy={y} r="5" />
    </g>
  );
}

export default function Atlas() {
  const [current, setCurrent] = useState(tour[0]);
  const [hover, setHover] = useState(null);
  const [paused, setPaused] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const focus = hover || current;
  const connected = blocks.filter(({ path }) => sample.links[focus]?.includes(path) || sample.links[path]?.includes(focus));
  useEffect(() => {
    if (paused || hover) return undefined;
    const timer = setInterval(() => setCurrent((last) => tour[(tour.indexOf(last) + 1) % tour.length]), 4200);
    return () => clearInterval(timer);
  }, [paused, hover]);
  const select = (path) => { setPaused(true); setCurrent(path); };
  return (
    <figure className="atlas">
      <svg className="city" viewBox="0 0 620 488" aria-label="Interactive map of Zustand source files">
        <defs>
          <pattern id="hatch" width="3" height="3" patternUnits="userSpaceOnUse">
            <path d="M1 0v3" stroke="currentColor" strokeWidth=".5" opacity=".4" />
          </pattern>
          <pattern id="grid" width="68.4" height="37.2" patternUnits="userSpaceOnUse" x="310" y="268">
            <path d="M0 0 68.4 37.2M0 37.2 68.4 0" stroke="currentColor" strokeWidth=".75" />
          </pattern>
          <clipPath id="outside-core">
            <path clipRule="evenodd" d="M0 0H620V488H0Z M310 136.4l91.2 49.6v82L310 317.6 218.8 268v-82Z" />
          </clipPath>
        </defs>
        <g className="draft" aria-hidden="true">
          <rect x="-80" y="-50" width="780" height="600" fill="url(#grid)" />
          <path d="M38 259h12m-6-6v12m512-61h12m-6-6v12M205 418h12m-6-6v12m232-34h12m-6-6v12" stroke="currentColor" />
        </g>
        <g className="footprints" aria-hidden="true">
          {blocks.map(({ file, x, y, w, d }) => <path key={file} d={face(w, d)} transform={`translate(${project(x, y, -6)})`} />)}
        </g>
        {blocks.map((b, i) => <g key={b.file} style={{ '--i': i }} className="assembly">
          <Block block={b} active={focus === b.path} select={select} preview={setHover} />
        </g>)}
        <g clipPath="url(#outside-core)"><Traces key={focus} focus={focus} connected={connected} /></g>
        <g className="callouts" aria-hidden="true">
          {blocks.filter(({ file }) => labels[file]).map((b) => {
            const [dx, dy, anchor] = labels[b.file], [x, y] = top(b);
            return (
              <g key={b.file} transform={`translate(${x} ${y})`}>
                <path d={anchor === 'middle' ? `M0 0v80l${dx} 17v12` : `M0 0v${dy / 2}L${dx} ${dy}h${Math.sign(dx) * 12}`} />
                <circle r="3" />
                <text x={anchor === 'middle' ? dx : dx + Math.sign(dx) * 20} y={dy + 4} textAnchor={anchor}>{b.file.split('/').pop()}.ts</text>
              </g>
            );
          })}
        </g>
      </svg>
      <figcaption>
        <Link to={`/${sample.repo}`}><Icon name="branch" size={15} />{sample.repo}</Link>
        <code key={focus} title={focus}>{focus.split('/').pop()}</code>
        <span className="trace-count" title="Connections in this map"><Icon name="links" size={14} />{connected.length} {connected.length === 1 ? 'link' : 'links'}</span>
        <button type="button" aria-label={paused ? 'Play file tour' : 'Pause file tour'} onClick={() => setPaused(!paused)}><Icon name={paused ? 'play' : 'pause'} size={14} /></button>
      </figcaption>
    </figure>
  );
}
