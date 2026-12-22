import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy';
import { isReadable, isTest, languageOf } from './languages.js';

const LABEL = 19;

function toTree(files, base) {
  const root = { name: '', path: base, children: new Map() };
  for (const { path, size } of files) {
    if (base && !path.startsWith(`${base}/`)) continue;
    let node = root;
    const parts = path.slice(base ? base.length + 1 : 0).split('/');
    parts.forEach((name, i) => {
      if (i === parts.length - 1) node.children.set(name, { name, path, size });
      else {
        if (!node.children.has(`${name}/`)) node.children.set(`${name}/`, { name, path: (node.path ? `${node.path}/` : '') + name, children: new Map() });
        node = node.children.get(`${name}/`);
      }
    });
  }
  const tidy = (node) => {
    if (!node.children) return node;
    let children = [...node.children.values()].map(tidy);
    // src/main/java/com with nothing else on the way is one wall, not four.
    if (node !== root && children.length === 1 && children[0].children) return { ...children[0], name: `${node.name}/${children[0].name}` };
    return { ...node, children };
  };
  return tidy(root);
}

/** Room size. Source code gets the most floor, then tests, then documents and settings. */
const area = ({ path, size }) => Math.max(size, 160) ** 0.62 * (languageOf(path) === null ? 0.3 : isTest(path) ? 0.6 : 1);

const countFiles = (node) => (node.children ? node.children.reduce((n, c) => n + countFiles(c), 0) : 1);

/**
 * Lays files out as rooms inside folder walls. Area follows file size, softened so
 * that one huge file does not swallow the plan. Returns the rooms and a path lookup.
 */
export function layoutPlan(files, { x = 0, y = 0, width, height, base = '' }) {
  const rooms = [], at = new Map();
  const readable = files.filter((f) => isReadable(f.path));
  if (width < 40 || height < 40 || !readable.length) return { rooms, at, leftOut: files.length - readable.length };
  const root = hierarchy(toTree(readable, base)).sum((d) => (d.children ? 0 : area(d))).sort((a, b) => b.value - a.value);
  treemap().tile(treemapSquarify.ratio(1.25)).size([width, height]).round(true)
    .paddingInner((n) => (n.depth === 0 ? 4 : 2)).paddingOuter((n) => (n.depth === 0 ? 0 : 2)).paddingTop((n) => (n.depth === 0 ? 0 : LABEL))(root);
  const visit = (node, closedBy) => {
    const { data } = node, w = node.x1 - node.x0, h = node.y1 - node.y0;
    if (closedBy) {
      if (data.children) node.children.forEach((c) => visit(c, closedBy)); else at.set(data.path, closedBy);
      return;
    }
    if (node.depth === 0) return node.children?.forEach((c) => visit(c));
    const room = { path: data.path, name: data.name, x: x + node.x0, y: y + node.y0, w, h };
    if (!data.children) {
      rooms.push({ ...room, kind: 'file' });
      at.set(data.path, room);
    } else if (w < 64 || h < 52) {
      // Too small to draw the inside, so the door stays shut.
      rooms.push({ ...room, kind: 'closed', count: countFiles(data) });
      node.children.forEach((c) => visit(c, room));
    } else {
      rooms.push({ ...room, kind: 'folder', count: countFiles(data) });
      node.children.forEach((c) => visit(c));
    }
  };
  visit(root);
  return { rooms, at, leftOut: files.length - readable.length };
}

/** Archivo can be set narrow or wide, so a label is stretched to suit its room. */
export function fitLabel(name, w, h) {
  const size = Math.min(17, Math.max(10.5, Math.sqrt(w * h) / 8.5));
  const natural = name.length * size * 0.55;
  const upright = natural * 0.7 > w - 10 && h > w * 1.4 && w > 17;
  const room = (upright ? h : w) - 10;
  if ((upright ? w : h) < size + 3 || room < 24 || (natural * 0.64 > room && room < 56)) return null;
  return { fontSize: size, fontStretch: `${Math.round(Math.max(62, Math.min(125, (room / natural) * 100)))}%`, ...(upright && { writingMode: 'vertical-rl' }) };
}
