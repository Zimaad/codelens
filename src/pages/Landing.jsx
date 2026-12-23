import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Answer } from '../components/Ask';
import { Logo, ThemeButton } from '../components/Bar';
import Btn from '../components/Btn';
import Code from '../components/Code';
import Links from '../components/Links';
import Plan from '../components/Plan';
import RepoForm from '../components/RepoForm';
import Words from '../components/Words';
import { useSize } from '../hooks/useSize';
import { layoutPlan } from '../lib/plan';
import sample from '../sample.json';

const FILES = sample.files.map(([path, size]) => ({ path, size }));
const OUT = new Map(Object.entries(sample.links).map(([path, targets]) => [path, targets.map((t) => ({ path: t }))]));
const INTO = new Map();
for (const [path, targets] of Object.entries(sample.links)) for (const t of targets) INTO.set(t, [...(INTO.get(t) ?? []), { path }]);
const out = (path) => OUT.get(path), into = (path) => INTO.get(path), users = (path) => INTO.get(path)?.length ?? 0;
const TOUR = ['src/vanilla.ts', 'src/middleware.ts', 'src/index.ts', 'src/middleware/devtools.ts'];
const known = new Set(sample.files.map(([path]) => path));
const EXAMPLES = ['pallets/flask', 'gin-gonic/gin', 'excalidraw/excalidraw'];

/** The headline is the biggest room. zustand's own files fill the rest of the floor. */
function heroPlan(width, height) {
  if (!width) return { rooms: [], at: new Map(), hall: {} };
  if (width < 860) {
    const top = height - 300;
    return { ...layoutPlan(FILES.filter((f) => f.path.startsWith('src/')), { y: top, width, height: 300 }), hall: { width, height: top - 4 } };
  }
  const w = Math.round(width * 0.6), h = Math.round(height * 0.7);
  const right = layoutPlan(FILES.filter((f) => f.path.startsWith('src/')), { x: w + 4, width: width - w - 4, height });
  const below = layoutPlan(FILES.filter((f) => !f.path.startsWith('src/')), { y: h + 4, width: w, height: height - h - 4 });
  return { rooms: [...right.rooms, ...below.rooms], at: new Map([...right.at, ...below.at]), hall: { width: w, height: h } };
}

function Hero() {
  const [ref, { width, height }] = useSize();
  const [hover, setHover] = useState(null);
  const [stop, setStop] = useState(0);
  const plan = useMemo(() => heroPlan(width, height), [width, height]);
  useEffect(() => {
    if (hover || matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setInterval(() => setStop((n) => n + 1), 4200);
    return () => clearInterval(timer);
  }, [hover]);
  const onHover = useCallback((path) => setHover(path), []);
  const focus = hover && plan.at.has(hover) ? hover : TOUR[stop % TOUR.length];
  return (
    <section className="hero" ref={ref}>
      <Plan plan={plan} width={width} height={height} focus={focus} out={out} into={into} users={users} onHover={onHover}>
        <div className="hall" style={plan.hall}>
          <Words as="h1" text="See how a codebase fits together." />
          <p>Paste a GitHub repository. CodeLens draws every file as a room, traces the imports between them, and answers questions with links to the lines.</p>
          <RepoForm />
          <p className="examples">Or walk through {EXAMPLES.map((r, i) => <span key={r}>{i > 0 && (i === EXAMPLES.length - 1 ? ' or ' : ', ')}<Link to={`/${r}`}>{r}</Link></span>)}</p>
        </div>
      </Plan>
      <p className="hero-caption" aria-hidden="true"><b>{sample.repo}</b> <code>{focus}</code> <span>used by {users(focus)}, uses {OUT.get(focus)?.length ?? 0}</span></p>
    </section>
  );
}

const FACTS = [
  ['Code it can follow', 'JavaScript, TypeScript, Vue, Svelte, Python, Go, Rust, Java, Kotlin, C, C++, C#, Swift, Ruby, PHP and CSS.'],
  ['Repositories', 'Public ones on GitHub. It reads the 400 source files nearest the top first, and more when you ask.'],
  ['What it can miss', 'Links made while the program runs, such as dependency injection or a path built from a variable.'],
  ['Where your code goes', 'Your browser reads GitHub directly. Code is sent to a language model only when you ask a question.'],
];

export default function Landing() {
  const [walk, setWalk] = useState('src/middleware.ts');
  const [target, setTarget] = useState([66, 81]);
  useEffect(() => { document.title = 'CodeLens: see how a codebase fits together'; }, []);
  return (
    <div className="landing">
      <header className="bar"><Logo /><span className="grow" /><ThemeButton /><Btn to="/pmndrs/zustand" className="quiet slim">See an example</Btn></header>
      <main>
        <Hero />
        <section className="band">
          <div className="band-head">
            <Words text="Know what a change will touch." />
            <p>Pick a file. What depends on it is on the left, what it depends on is on the right. This is zustand. Select any file to walk to it.</p>
          </div>
          <div className="stage"><Links path={walk} users={INTO.get(walk) ?? []} uses={OUT.get(walk) ?? []} onSelect={setWalk} /></div>
        </section>
        <section className="band ask-band">
          <div>
            <Words text="Ask, then check the lines." />
            <p className="you">{sample.ask.question}</p>
            <Answer text={sample.ask.answer} exists={(p) => known.has(p)} onCite={(path, from, to) => path === sample.ask.path && from && setTarget([from, to || from])} />
          </div>
          <div className="stage code-stage"><div className="plan-top"><code>{sample.ask.path}</code></div><Code path={sample.ask.path} source={sample.ask.source} line={target[0]} end={target[1]} /></div>
        </section>
        <section className="band">
          <dl className="facts">{FACTS.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
        </section>
      </main>
      <footer>
        <Words text="Draw yours." />
        <RepoForm />
        <a className="plain" href="https://github.com/Zimaad/codelens" target="_blank" rel="noreferrer">Source on GitHub</a>
      </footer>
    </div>
  );
}
