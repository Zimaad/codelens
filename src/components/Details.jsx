import { pageUrl } from '../lib/github';
import { basename, dirname, isScript, languageName } from '../lib/languages';
import Btn from './Btn';

export const plural = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;
const sizeOf = (bytes) => (bytes < 1024 ? `${bytes} bytes` : bytes < 1048576 ? `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

function FileRow({ path, note, onSelect }) {
  return <li><button type="button" className="file-row" onClick={() => onSelect(path)}><b>{basename(path)}</b><span>{dirname(path) || 'top folder'}</span>{note && <em>{note}</em>}</button></li>;
}

function FileList({ title, links, empty, marked = false, onSelect }) {
  return (
    <section>
      <h3>{title}</h3>
      {links.length === 0 ? <p className="soft">{empty}</p> : (
        <>
          <ul>{links.slice(0, 8).map((l) => <FileRow key={l.path} path={l.path} note={marked && l.soft ? 'Types only' : ''} onSelect={onSelect} />)}</ul>
          {links.length > 8 && <details><summary>{links.length - 8} more</summary><ul>{links.slice(8).map((l) => <FileRow key={l.path} path={l.path} onSelect={onSelect} />)}</ul></details>}
        </>
      )}
    </section>
  );
}

export function FileDetails({ repo, path, size, file, graph, partial, ready, onSelect, onOpen, onExplain, onClose }) {
  const cycle = graph?.cycles.find((c) => c.includes(path));
  const isSource = Boolean(file?.language);
  return (
    <div className="details">
      <header>
        <button type="button" className="plain" onClick={onClose}>Back to the repository</button>
        <h2>{basename(path)}</h2>
        <p className="path">{path}</p>
        <p className="soft">{[isSource && languageName(file.language), file && plural(file.lines, 'line'), sizeOf(size)].filter(Boolean).join(', ')}</p>
        <div className="actions"><Btn onClick={() => onOpen(path)}>Read the code</Btn><Btn className="quiet" disabled={!ready} onClick={() => onExplain(path)}>Explain it</Btn><a className="plain" href={pageUrl(repo, path)} target="_blank" rel="noreferrer">GitHub</a></div>
      </header>
      {cycle && (
        <section className="flag">
          <h3>Part of a circle</h3>
          <p>{cycle.length === 2 ? 'These two files import each other.' : `These ${cycle.length} files import each other in a loop.`} A change in one can reach all of them.</p>
          <ul>{cycle.filter((p) => p !== path).slice(0, 6).map((p) => <FileRow key={p} path={p} onSelect={onSelect} />)}</ul>
        </section>
      )}
      {graph && isSource && <FileList title={`Used by ${graph.into.get(path)?.length ?? 0}`} links={graph.into.get(path) ?? []} marked={isScript(file.language)} empty={partial ? 'No file read so far uses it.' : 'No other file uses it.'} onSelect={onSelect} />}
      {graph && isSource && <FileList title={`Uses ${graph.out.get(path)?.length ?? 0}`} links={graph.out.get(path) ?? []} marked={isScript(file.language)} empty="It uses no other file here." onSelect={onSelect} />}
      {file?.symbols.length > 0 && (
        <section>
          <h3>Inside</h3>
          <ul className="outline">{file.symbols.slice(0, 120).map((s) => <li key={`${s.name}${s.line}`} data-kind={s.kind}><button type="button" onClick={() => onOpen(path, s.line)}><code>{s.name}</code><span>{s.kind}</span><span>{s.line}</span></button></li>)}</ul>
        </section>
      )}
    </div>
  );
}

const WHY = {
  package: () => 'Named in package.json',
  top: (n, partial) => `Uses ${plural(n, 'file')}, ${partial ? 'and nothing read so far uses it' : 'and nothing uses it'}`,
  name: () => 'Has a usual name for a starting point',
};

export function RepoDetails({ state, partial, onSelect }) {
  const { repo, graph, files, order, limit, failed, readMore, stage } = state;
  const languages = new Map();
  for (const f of files.values()) if (f.language) languages.set(f.language, (languages.get(f.language) ?? 0) + f.lines);
  const total = [...languages.values()].reduce((a, b) => a + b, 0);
  return (
    <div className="details">
      <header>
        <h2>{repo.repo}</h2>
        {repo.description && <p>{repo.description}</p>}
        <p className="soft">{[plural(repo.files.length, 'file'), total > 0 && `${plural(total, 'line')} read`, repo.licence && repo.licence !== 'NOASSERTION' && repo.licence].filter(Boolean).join(', ')}</p>
        <a className="plain" href={pageUrl(repo)} target="_blank" rel="noreferrer">Open on GitHub</a>
      </header>
      {partial && graph && (
        <section className="flag">
          <h3>Partly read</h3>
          <p>{Math.min(limit, order.sources.length).toLocaleString('en')} of {plural(order.sources.length, 'source file')} are read, closest to the top folder first. Links from the others are not shown yet.</p>
          <Btn className="quiet" disabled={stage === 'reading'} onClick={readMore}>{stage === 'reading' ? 'Reading…' : 'Read more files'}</Btn>
        </section>
      )}
      {repo.truncated && <section className="flag"><h3>List cut short</h3><p>GitHub does not send the full file list for a repository this large, so some files are missing.</p></section>}
      {failed > 0 && <p className="soft pad">{plural(failed, 'file')} could not be downloaded.</p>}
      {graph?.entries.length > 0 && <section><h3>Start here</h3><ul>{graph.entries.map((e) => <FileRow key={e.path} path={e.path} note={WHY[e.why](e.imports, partial)} onSelect={onSelect} />)}</ul></section>}
      {graph?.mostUsed.length > 0 && <section><h3>Handle with care</h3><p className="soft">Many files depend on these. Tests are not counted.</p><ul>{graph.mostUsed.map((m) => <FileRow key={m.path} path={m.path} note={`Used by ${m.users}`} onSelect={onSelect} />)}</ul></section>}
      {graph && graph.links > 0 && (
        <section>
          <h3>Circular imports</h3>
          {graph.cycles.length === 0 ? <p className="soft">None{partial ? ' in the files read so far' : ''}.</p> : (
            <ul>{graph.cycles.slice(0, 5).map((c) => <FileRow key={c[0]} path={c[0]} note={`${plural(c.length, 'file')} in a loop`} onSelect={onSelect} />)}</ul>
          )}
        </section>
      )}
      {languages.size > 0 && (
        <section>
          <h3>Languages</h3>
          <ul className="languages">{[...languages].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, lines]) => <li key={id}><span>{languageName(id)}</span><i style={{ '--share': lines / total }} /><span>{Math.max(1, Math.round((lines / total) * 100))}%</span></li>)}</ul>
        </section>
      )}
      {graph?.external.length > 0 && <section><h3>Outside packages</h3><p>{graph.external.map((e) => e.name).join(', ')}</p></section>}
    </div>
  );
}
