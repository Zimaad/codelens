import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { basename, dirname } from '../lib/languages';

const MAX_RESULTS = 200;

function toTree(files) {
  const root = { folders: new Map(), files: [] };
  for (const { path } of files) {
    let node = root, at = '';
    for (const part of dirname(path).split('/').filter(Boolean)) {
      at = at ? `${at}/${part}` : part;
      if (!node.folders.has(part)) node.folders.set(part, { path: at, folders: new Map(), files: [] });
      node = node.folders.get(part);
    }
    node.files.push(path);
  }
  return root;
}

function Branch({ node, depth, open, toggle, selected, onSelect }) {
  const folders = [...node.folders].sort(([a], [b]) => a.localeCompare(b));
  return (
    <ul>
      {folders.map(([name, child]) => (
        <li key={child.path}>
          <button type="button" className="leaf folder" style={{ '--depth': depth }} aria-expanded={open.has(child.path)} onClick={() => toggle(child.path)}>{name}</button>
          {open.has(child.path) && <Branch node={child} depth={depth + 1} open={open} toggle={toggle} selected={selected} onSelect={onSelect} />}
        </li>
      ))}
      {[...node.files].sort((a, b) => a.localeCompare(b)).map((path) => (
        <li key={path}><button type="button" className="leaf" style={{ '--depth': depth }} data-leaf={path} aria-current={path === selected || undefined} onClick={() => onSelect(path)}>{basename(path)}</button></li>
      ))}
    </ul>
  );
}

/** Every part of the search must appear in the path. Matches in the file name come first. */
function search(files, text) {
  const parts = text.toLowerCase().split(/\s+/).filter(Boolean);
  return files.map((f) => f.path).filter((p) => parts.every((t) => p.toLowerCase().includes(t)))
    .sort((a, b) => parts.some((t) => basename(b).toLowerCase().includes(t)) - parts.some((t) => basename(a).toLowerCase().includes(t)) || a.length - b.length);
}

export default memo(function FileTree({ files, selected, onSelect }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(() => new Set(files.length < 60 ? files.map((f) => dirname(f.path)) : ['src', 'lib', 'app', 'packages']));
  const box = useRef(null), input = useRef(null);
  const tree = useMemo(() => toTree(files), [files]);
  const results = useMemo(() => (text.trim() ? search(files, text) : null), [files, text]);

  // Opens the folders around the selected file, whatever it was selected from.
  const [shown, setShown] = useState(null);
  if (selected && selected !== shown) {
    setShown(selected);
    const parts = dirname(selected).split('/').filter(Boolean);
    setOpen(new Set([...open, ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))]));
  }
  useEffect(() => {
    if (selected) box.current?.querySelector(`[data-leaf="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  useEffect(() => {
    const focus = (event) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
      event.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', focus);
    return () => window.removeEventListener('keydown', focus);
  }, []);

  const toggle = (path) => setOpen((old) => {
    const next = new Set(old);
    if (!next.delete(path)) next.add(path);
    return next;
  });

  return (
    <nav className="tree" aria-label="Files">
      <div className="tree-search">
        <label htmlFor="file-search" className="sr">Find a file</label>
        <input id="file-search" ref={input} type="search" value={text} placeholder="Find a file ( / )" onChange={(e) => setText(e.target.value)} autoComplete="off" spellCheck="false"
          onKeyDown={(e) => { if (e.key === 'Enter' && results?.length) onSelect(results[0]); if (e.key === 'Escape') setText(''); }} />
      </div>
      <div className="tree-list" ref={box}>
        {results ? (
          results.length === 0 ? <p className="soft">No file matches “{text}”.</p> : (
            <ul>
              {results.slice(0, MAX_RESULTS).map((path) => <li key={path}><button type="button" className="leaf result" aria-current={path === selected || undefined} onClick={() => onSelect(path)}>{basename(path)}<span>{dirname(path)}</span></button></li>)}
              {results.length > MAX_RESULTS && <li className="soft">{results.length - MAX_RESULTS} more. Type more to narrow it.</li>}
            </ul>
          )
        ) : <Branch node={tree} depth={0} open={open} toggle={toggle} selected={selected} onSelect={onSelect} />}
      </div>
    </nav>
  );
});
