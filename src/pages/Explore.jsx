import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Ask from '../components/Ask';
import { Logo, ThemeButton } from '../components/Bar';
import Btn from '../components/Btn';
import Code from '../components/Code';
import { FileDetails, plural, RepoDetails } from '../components/Details';
import FileTree from '../components/FileTree';
import Links from '../components/Links';
import Plan from '../components/Plan';
import RepoForm from '../components/RepoForm';
import { useRepo } from '../hooks/useRepo';
import { useSize } from '../hooks/useSize';
import { gather, overview } from '../lib/context';
import { pageUrl } from '../lib/github';
import { isReadable, languageOf } from '../lib/languages';
import { layoutPlan } from '../lib/plan';

const VIEWS = ['plan', 'links', 'code'];
const NONE = [];

function Problem({ error, onRetry }) {
  return (
    <main className="problem">
      <h1>This repository did not open.</h1>
      <p>{error.message}</p>
      {error.kind !== 'missing' && <Btn onClick={onRetry}>Try again</Btn>}
      <RepoForm label="Or open another one" />
    </main>
  );
}

function PlanView({ state, partial, base, setBase, selected, onSelect }) {
  const [ref, { width, height }] = useSize();
  const [hover, setHover] = useState(null);
  const { repo, graph, files, stage, done, total } = state;
  const plan = useMemo(() => (repo ? layoutPlan(repo.files, { width, height, base }) : { rooms: [], at: new Map(), leftOut: 0 }), [repo, width, height, base]);
  const out = useCallback((p) => graph?.out.get(p), [graph]);
  const into = useCallback((p) => graph?.into.get(p), [graph]);
  const users = useCallback((p) => graph?.into.get(p)?.length ?? 0, [graph]);
  // Rooms are hatched until their file has been read. `done` changes as files arrive.
  const unread = useMemo(() => (stage === 'ready' && !partial ? null : (p) => (done >= 0 && languageOf(p) !== null && !files.has(p))), [stage, partial, files, done]);
  const point = hover && plan.at.has(hover) ? hover : selected;
  const percent = stage === 'listing' ? 0 : Math.round((done / Math.max(1, total)) * 100);
  const crumbs = base ? base.split('/') : NONE;

  return (
    <div className="plan-view">
      <div className="plan-top">
        <nav aria-label="Folder">
          <button type="button" className="plain" disabled={!base} onClick={() => setBase('')}>{repo?.repo ?? ''}</button>
          {crumbs.map((part, i) => <span key={i}> / <button type="button" className="plain" disabled={i === crumbs.length - 1} onClick={() => setBase(crumbs.slice(0, i + 1).join('/'))}>{part}</button></span>)}
        </nav>
        <p className="legend"><span data-shade="0" /><span data-shade="1" /><span data-shade="2" /><span data-shade="3" /><span data-shade="4" /> Stronger colour: used by more files</p>
      </div>
      <div className="plan-box" ref={ref}>
        {repo && plan.rooms.length === 0 && height > 0 && <p className="empty">There is no code or text to draw here.</p>}
        <Plan plan={plan} width={width} height={height} focus={graph ? point : null} out={out} into={into} users={users} unread={unread} onSelect={onSelect} onFolder={setBase} onHover={setHover} />
        {stage !== 'ready' && (
          <div className="percent" role="progressbar" aria-label="Reading files" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <b>{percent}</b><span>{stage === 'listing' ? 'Asking GitHub for the file list' : `${done.toLocaleString('en')} of ${plural(total, 'file')} read`}</span>
          </div>
        )}
      </div>
      <p className="plan-foot">
        {point && graph
          ? <><code>{point}</code><span className="soft"><i className="key in" /> used by {graph.into.get(point)?.length ?? 0}</span><span className="soft"><i className="key out" /> uses {graph.out.get(point)?.length ?? 0}</span></>
          : <span className="soft">{stage === 'ready' ? `Point at a room to trace its imports. Select a folder’s wall to go inside.${partial ? ' Hatched rooms are not read yet.' : ''}${plan.leftOut ? ` ${plural(plan.leftOut, 'image, lock and generated file')} left out.` : ''}` : 'Rooms fill in as their files are read.'}</span>}
      </p>
    </div>
  );
}

function CodeView({ state, path, line, end, onSelect }) {
  const { sources, repo, graph, fetchFile, stage } = state;
  const [loaded, setLoaded] = useState({ path: '', text: null, error: '' });
  const known = sources.get(path);
  const readable = path && isReadable(path);
  useEffect(() => {
    if (!path || !repo || known !== undefined || !readable) return undefined;
    let live = true;
    fetchFile(path).then((text) => live && setLoaded({ path, text, error: '' })).catch(() => live && setLoaded({ path, text: null, error: 'This file could not be downloaded. Check your connection.' }));
    return () => { live = false; };
  }, [path, repo, known, readable, fetchFile]);

  if (!path) return <p className="empty">Select a file to read it.</p>;
  if (!repo) return <p className="empty">Asking GitHub for the file list…</p>;
  if (!repo.files.some((f) => f.path === path)) return <p className="empty">There is no file called {path} in this repository.</p>;
  if (!readable) return <div className="empty"><p>This is not a text file, or it is generated.</p><Btn className="quiet" href={pageUrl(repo, path)}>View it on GitHub</Btn></div>;
  const text = known ?? (loaded.path === path ? loaded.text : null);
  if (text === null || text === undefined) return <p className="empty" role="status">{(loaded.path === path && loaded.error) || 'Fetching the file…'}</p>;
  return (
    <div className="code-view">
      <div className="plan-top"><code>{path}</code><a className="plain" href={pageUrl(repo, path, line)} target="_blank" rel="noreferrer">GitHub</a></div>
      <Code key={path} path={path} source={text} links={stage === 'ready' ? graph?.out.get(path) : NONE} line={line} end={end} onSelect={onSelect} />
    </div>
  );
}

export default function Explore({ owner, repo: name }) {
  const [params, setParams] = useSearchParams();
  const ref = params.get('ref') ?? '', selected = params.get('file') ?? '', line = Number(params.get('line')) || 0, end = Number(params.get('end')) || 0;
  const view = VIEWS.includes(params.get('view')) ? params.get('view') : 'plan';
  const state = useRepo(owner, name, ref);
  const { repo, graph, files, sources, order, limit, stage } = state;
  const [base, setBase] = useState('');
  const [side, setSide] = useState('details');
  const [pane, setPane] = useState('main');
  const chatKey = `codelens:chat:${owner}/${name}`;
  const [messages, setMessages] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(chatKey) ?? '[]');
    } catch {
      return [];
    }
  });
  const [busy, setBusy] = useState(false);
  const [chatError, setChatError] = useState('');

  const partial = Boolean(order && limit && order.sources.length > limit);
  const paths = useMemo(() => new Set(repo?.files.map((f) => f.path)), [repo]);

  useEffect(() => {
    document.title = `${selected ? `${selected.split('/').pop()}, ` : ''}${owner}/${name} | CodeLens`;
  }, [owner, name, selected]);
  useEffect(() => {
    try {
      sessionStorage.setItem(chatKey, JSON.stringify(messages));
    } catch { /* The conversation just will not survive a refresh. */ }
  }, [messages, chatKey]);

  const go = useCallback((next) => setParams((old) => {
    const now = Object.fromEntries(old);
    delete now.line;
    delete now.end;
    return Object.fromEntries(Object.entries({ ...now, ...next }).filter(([, v]) => v));
  }), [setParams]);
  const select = useCallback((file) => {
    setSide('details');
    go({ file });
  }, [go]);
  const selectFromTree = useCallback((file) => {
    select(file);
    setPane('main');
  }, [select]);
  const open = useCallback((file, at = 0, to = 0) => {
    go({ file, view: 'code', line: at, end: to > at ? to : 0 });
    setPane('main');
  }, [go]);

  const ask = async (question) => {
    const history = messages;
    setMessages([...history, { role: 'user', content: question }]);
    setBusy(true);
    setChatError('');
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, history: history.slice(-6), overview: overview({ repo, files, graph, sources, readme: order.setup.find((p) => /^readme/i.test(p)) }), passages: gather({ question, history, selected, sources, files, graph }) }),
        signal: AbortSignal.timeout(60_000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The question could not be sent. Try again.');
      setMessages([...history, { role: 'user', content: question }, { role: 'assistant', content: result.answer }]);
      return true;
    } catch (error) {
      setMessages(history);
      setChatError(error instanceof TypeError || error.name === 'TimeoutError' ? 'No answer came back. Check your connection and try again.' : error.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const explain = (path) => {
    setSide('ask');
    setPane('ask');
    void ask(`What does ${path} do, and how do other files use it?`);
  };

  const linkPath = selected && graph?.out.has(selected) ? selected : graph?.mostUsed[0]?.path ?? graph?.entries[0]?.path;
  return (
    <div className="explore" data-pane={pane}>
      <header className="bar">
        <Logo />
        <h1><span>{owner}/</span>{name}{ref && <em>{ref}</em>}</h1>
        {stage !== 'error' && (
          <div className="tabs" role="tablist" aria-label="View">
            {VIEWS.map((v) => <button key={v} type="button" role="tab" aria-selected={v === view} onClick={() => { go({ view: v === 'plan' ? '' : v }); setPane('main'); }}>{v}</button>)}
          </div>
        )}
        <ThemeButton />
        <Btn to="/" className="quiet slim">New plan</Btn>
      </header>
      {stage === 'error' ? <Problem error={state.error} onRetry={state.retry} /> : (
        <>
          <aside className="left">{repo ? <FileTree files={repo.files} selected={selected} onSelect={selectFromTree} /> : <div className="tree-wait" aria-hidden="true" />}</aside>
          <main className="centre">
            {view === 'plan' && <PlanView state={state} partial={partial} base={base} setBase={setBase} selected={selected} onSelect={select} />}
            {view === 'links' && (linkPath
              ? <Links path={linkPath} users={graph.into.get(linkPath) ?? NONE} uses={graph.out.get(linkPath) ?? NONE} partial={partial} onSelect={select} onOpen={open} />
              : <p className="empty">{stage === 'ready' ? 'No links between files were found here.' : 'Links appear when the files are read.'}</p>)}
            {view === 'code' && <CodeView state={state} path={selected} line={line} end={end} onSelect={open} />}
          </main>
          <aside className="right">
            <div className="tabs" role="tablist" aria-label="Side panel">
              <button type="button" role="tab" aria-selected={side === 'details'} onClick={() => setSide('details')}>details</button>
              <button type="button" role="tab" aria-selected={side === 'ask'} onClick={() => setSide('ask')}>ask</button>
            </div>
            {side === 'ask'
              ? <Ask messages={messages} busy={busy} error={chatError} ready={Boolean(graph)} exists={(p) => paths.has(p)} onAsk={ask} onCite={open} />
              : repo && (selected && paths.has(selected)
                ? <FileDetails repo={repo} path={selected} size={repo.files.find((f) => f.path === selected).size} file={files.get(selected)} graph={graph} partial={partial} ready={Boolean(graph)} onSelect={select} onOpen={open} onExplain={explain} onClose={() => go({ file: '', view: view === 'code' ? '' : view })} />
                : <RepoDetails state={state} partial={partial} onSelect={select} />)}
          </aside>
          <nav className="dock" aria-label="Panels">
            {[['files', 'Files'], ['main', view === 'plan' ? 'Plan' : view === 'code' ? 'Code' : 'Links'], ['details', 'Details'], ['ask', 'Ask']].map(([id, label]) => (
              <button key={id} type="button" aria-current={pane === id || undefined} onClick={() => { setPane(id); if (id === 'details' || id === 'ask') setSide(id); }}>{label}</button>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}
