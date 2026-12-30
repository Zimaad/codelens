import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Answer } from '../components/Ask';
import Atlas from '../components/Atlas';
import { Logo, ThemeButton } from '../components/Bar';
import Btn from '../components/Btn';
import Code from '../components/Code';
import Icon from '../components/Icon';
import Links from '../components/Links';
import Plan from '../components/Plan';
import Projects from '../components/Projects';
import RepoForm from '../components/RepoForm';
import Words from '../components/Words';
import { useReveal } from '../hooks/useReveal';
import { useSize } from '../hooks/useSize';
import { layoutPlan } from '../lib/plan';
import sample from '../sample.json';
import './landing.css';

const FILES = sample.files.map(([path, size]) => ({ path, size }));
const OUT = new Map(Object.entries(sample.links).map(([path, targets]) => [path, targets.map((t) => ({ path: t }))]));
const INTO = new Map();
for (const [path, targets] of Object.entries(sample.links)) for (const t of targets) INTO.set(t, [...(INTO.get(t) ?? []), { path }]);
const out = (path) => OUT.get(path), into = (path) => INTO.get(path), users = (path) => INTO.get(path)?.length ?? 0;
const known = new Set(sample.files.map(([path]) => path));
const EXAMPLES = ['pallets/flask', 'gin-gonic/gin', 'excalidraw/excalidraw'];
const SOURCE = 'https://github.com/Zimaad/codelens';
const connections = Object.values(sample.links).reduce((sum, links) => sum + links.length, 0);

function Hero() {
  return (
    <section className="hero">
      <div className="hall">
        <div className="eyebrow"><Icon name="branch" size={16} />Repository explorer</div>
        <Words as="h1" text={'See how code\nfits together.'} />
        <p>Turn any public GitHub repository into an interactive map. Trace dependencies and get answers linked to the exact lines of code.</p>
        <RepoForm />
        <div className="examples">Try an example
          {EXAMPLES.map((r) => <Link key={r} to={`/${r}`} title={r}>{r.split('/')[1]}</Link>)}
        </div>
      </div>
      <Atlas />
    </section>
  );
}

const FEATURES = [
  ['map', 'Map the codebase', 'See files and folders laid out by size and usage.', 'File map'],
  ['links', 'Trace dependencies', 'Follow imports to see what a change affects.', 'Links'],
  ['ask', 'Ask questions', 'Check each answer against the source code.', 'Ask'],
];

function MapDemo() {
  const reveal = useReveal();
  const [ref, { width, height }] = useSize();
  const [hover, setHover] = useState(null);
  const [selected, setSelected] = useState('src/vanilla.ts');
  const [base, setBase] = useState(() => matchMedia('(max-width: 600px)').matches ? 'src' : '');
  const plan = useMemo(() => layoutPlan(FILES, { width, height, base }), [width, height, base]);
  const focus = hover || selected;
  return (
    <div className="map-demo" ref={reveal}>
      <div className="plan-top">
        <button type="button" className="plain" disabled={!base} onClick={() => { setBase(''); setHover(null); }}>{sample.repo}</button>
        <code>{base || '/'}</code>
      </div>
      <div ref={ref} className="plan-box">
        <Plan plan={plan} width={width} height={height} focus={focus} out={out} into={into} users={users} onHover={setHover} onSelect={setSelected}
          onFolder={(path) => { setBase(path); setHover(null); setSelected(''); }} />
      </div>
      <p className="plan-foot">{focus ? <><code>{focus}</code><span className="soft"><i className="key in" /> used by {users(focus)}</span><span className="soft"><i className="key out" /> uses {out(focus)?.length ?? 0}</span></> : 'Select a file to trace its imports.'}</p>
    </div>
  );
}

function Demo() {
  const [feature, setFeature] = useState('map');
  const [walk, setWalk] = useState('src/middleware.ts');
  const [target, setTarget] = useState([66, 81]);
  return (
    <section id="how" aria-label="How it works">
      <div className="demo-heading">
        <Words text="Inside Zustand" />
        <span>{FILES.length} files</span>
        <span>{connections} connections</span>
        <Btn to={`/${sample.repo}`} className="quiet slim">Open demo <Icon name="arrow" size={16} /></Btn>
      </div>
      <div className="features">
        {FEATURES.map(([id, name, description, short]) => (
          <button type="button" key={id} onClick={() => setFeature(id)} aria-pressed={feature === id} aria-controls="demo">
            <Icon name={id} size={23} />
            <span><strong>{name}</strong>{description}</span>
            <strong className="compact">{short}</strong>
          </button>
        ))}
      </div>
      <div id="demo" className="stage">
        {feature === 'map' && <MapDemo />}
        {feature === 'links' && <>
          <Words text="Know what a change will touch." />
          <p>Choose a file to follow its connections in Zustand.</p>
          <Links path={walk} users={into(walk) ?? []} uses={out(walk) ?? []} onSelect={setWalk} />
        </>}
        {feature === 'ask' && <div className="ask-band">
          <div>
            <Words text="Ask, then check the lines." />
            <p className="you">{sample.ask.question}</p>
            <Answer text={sample.ask.answer} exists={(p) => known.has(p)} onCite={(path, from, to) => path === sample.ask.path && from && setTarget([from, to || from])} />
          </div>
          <div className="code-stage"><div className="plan-top"><code>{sample.ask.path}</code></div><Code path={sample.ask.path} source={sample.ask.source} line={target[0]} end={target[1]} /></div>
        </div>}
      </div>
    </section>
  );
}

const FACTS = [
  ['Which languages are supported?', 'JavaScript, TypeScript, Vue, Svelte, Python, Go, Rust, Java, Kotlin, C, C++, C#, Swift, Ruby, PHP and CSS.'],
  ['Which repositories can I explore?', 'Any public GitHub repository. CodeLens reads the first 400 source files closest to the root folder. You can load more inside the explorer.'],
  ['Does the map show every dependency?', 'CodeLens follows imports in source files. It can miss connections made at runtime, such as dependency injection or a path built from a variable.'],
  ['Where does the code go?', 'Your browser reads GitHub directly. Code is sent to a language model only when you ask a question.'],
];

export default function Landing() {
  useEffect(() => { document.title = 'CodeLens: see how a codebase fits together'; }, []);
  return (
    <div className="landing">
      <header className="bar">
        <Logo /><span className="grow" />
        <a className="wide-nav" href="#projects">Projects</a>
        <a href="#how">How it works</a>
        <a className="wide-nav" href="#faq">FAQ</a>
        <a href={SOURCE} target="_blank" rel="noreferrer" aria-label="CodeLens on GitHub"><Icon name="github" size={18} /><span>GitHub</span><Icon name="external" size={14} /></a>
        <ThemeButton />
      </header>
      <main>
        <Hero />
        <Projects />
        <Demo />
        <section className="facts" id="faq">
          <Words text="Common questions" />
          <div>{FACTS.map(([name, text]) => <details key={name}><summary>{name}</summary><p>{text}</p></details>)}</div>
        </section>
      </main>
      <footer>
        <Words text="Explore a repository." />
        <RepoForm />
        <div><Logo /><a href={SOURCE} target="_blank" rel="noreferrer">Source on GitHub <Icon name="external" size={14} /></a></div>
      </footer>
    </div>
  );
}
