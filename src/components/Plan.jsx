import { memo, useMemo } from 'react';
import { fitLabel } from '../lib/plan';

const middle = (r) => [Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2)];

/** Shade of a room: five steps, by how many files depend on it. */
const shade = (users) => (users >= 12 ? 4 : users >= 6 ? 3 : users >= 3 ? 2 : users >= 1 ? 1 : 0);

const Rooms = memo(function Rooms({ rooms, users, unread, onSelect, onFolder, onHover }) {
  return rooms.map((room) => {
    const { path, name, x, y, w, h, kind, count } = room;
    const style = { left: x, top: y, width: w, height: h, '--d': `${Math.round((x + y) * 0.35)}ms` };
    if (kind === 'folder') {
      return <button key={path} type="button" className="wall" style={style} onClick={() => onFolder?.(path)} title={onFolder ? `Open ${path}` : path} tabIndex={onFolder ? 0 : -1}><span>{name}</span></button>;
    }
    const label = fitLabel(kind === 'closed' ? `${name}/` : name, w, h);
    const n = users(path);
    return (
      <button key={path} type="button" className={`room ${kind}`} data-path={path} data-shade={kind === 'file' ? shade(n) : 0} data-unread={unread?.(path) || undefined} style={style}
        onClick={() => (kind === 'closed' ? onFolder?.(path) : onSelect?.(path))} onPointerEnter={() => onHover?.(path)} onFocus={() => onHover?.(path)}
        aria-label={kind === 'closed' ? `${path}, folder with ${count} files` : `${path}${n ? `, used by ${n}` : ''}`}>
        {label && <span style={label}>{kind === 'closed' ? `${name}/` : name}</span>}
      </button>
    );
  });
});

/** The floor plan. `focus` is the file whose routes are drawn. */
export default function Plan({ plan, width, height, focus, out, into, users, unread, onSelect, onFolder, onHover, children }) {
  const routes = useMemo(() => {
    const from = focus && plan.at.get(focus);
    if (!from) return null;
    const seen = new Set();
    const trace = (links, direction) => (links ?? []).flatMap(({ path }) => {
      const to = plan.at.get(path);
      if (!to || to === from || seen.has(to)) return [];
      seen.add(to);
      const [ax, ay] = middle(from), [bx, by] = middle(to);
      const d = direction === 'out' ? `M${ax} ${ay}H${bx}V${by}` : `M${bx} ${by}V${ay}H${ax}`;
      return [{ key: path, d, direction, x: bx, y: by }];
    });
    return { from, lines: [...trace(out(focus), 'out'), ...trace(into(focus), 'in')] };
  }, [focus, plan, out, into]);

  return (
    <div className="plan" style={{ width, height }} onPointerLeave={() => onHover?.(null)}>
      <Rooms rooms={plan.rooms} users={users} unread={unread} onSelect={onSelect} onFolder={onFolder} onHover={onHover} />
      {routes && (
        <svg className="routes" key={focus} width={width} height={height} aria-hidden="true">
          <rect x={routes.from.x + 1.5} y={routes.from.y + 1.5} width={Math.max(0, routes.from.w - 3)} height={Math.max(0, routes.from.h - 3)} />
          {routes.lines.map((l) => <g key={l.direction + l.key} className={l.direction}><path d={l.d} pathLength="1" /><circle cx={l.x} cy={l.y} r="4" /></g>)}
        </svg>
      )}
      {children}
    </div>
  );
}
