import { Fragment, useEffect, useRef, useState } from 'react';
import Btn from './Btn';

const CITE = /(\*\*[^*]+\*\*|`[^`\n]+`|\[[^\]\s]+?(?::\d+(?:\s*[-–]\s*\d+)?)?\])/g;

/** Turns [path:line] into links, but only for files that exist. */
function rich(text, exists, onCite) {
  return text.split(CITE).map((part, i) => {
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={i}>{rich(part.slice(2, -2), exists, onCite)}</strong>;
    if (/^`.+`$/.test(part)) return <code key={i}>{part.slice(1, -1)}</code>;
    const cite = part.match(/^\[(.+?)(?::(\d+)(?:\s*[-–]\s*(\d+))?)?\]$/);
    if (cite && exists(cite[1])) return <button key={i} type="button" className="cite" title={cite[1]} onClick={() => onCite(cite[1], Number(cite[2]) || 0, Number(cite[3]) || 0)}>{cite[1].split('/').pop()}{cite[2] && `:${cite[2]}`}</button>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

export function Answer({ text, exists, onCite }) {
  const blocks = [];
  let open = false;
  for (const chunk of text.split(/(```[\s\S]*?(?:```|$))/)) {
    if (chunk.startsWith('```')) {
      blocks.push({ kind: 'code', lines: [chunk.replace(/^```\w*\n?|\n?```$/g, '')] });
      open = false;
      continue;
    }
    for (const line of chunk.split('\n')) {
      if (!line.trim()) { open = false; continue; }
      const kind = /^\s*\d+[.)]\s/.test(line) ? 'ol' : /^\s*[-*•]\s/.test(line) ? 'ul' : 'p';
      const clean = line.replace(/^\s*(?:\d+[.)]|[-*•]|#+)\s+/, '');
      const last = blocks.at(-1);
      if (last?.kind === kind && (kind !== 'p' || open)) last.lines.push(clean); else blocks.push({ kind, lines: [clean] });
      open = true;
    }
  }
  return (
    <div className="answer">
      {blocks.map(({ kind: Kind, lines }, i) => {
        if (Kind === 'code') return <pre key={i}>{lines[0]}</pre>;
        if (Kind === 'p') return <p key={i}>{rich(lines.join(' '), exists, onCite)}</p>;
        return <Kind key={i}>{lines.map((l, j) => <li key={j}>{rich(l, exists, onCite)}</li>)}</Kind>;
      })}
    </div>
  );
}

const STARTERS = ['What does this project do, and where does it start?', 'Which files should I read first?', 'How do the main parts fit together?'];

export default function Ask({ messages, busy, error, ready, exists, onAsk, onCite }) {
  const [text, setText] = useState('');
  const log = useRef(null);
  useEffect(() => {
    const box = log.current, asked = box?.querySelectorAll('.you');
    if (asked?.length) box.scrollTo({ top: asked[asked.length - 1].offsetTop - 16, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [messages.length]);
  const send = async (question) => {
    if (!question.trim() || busy) return;
    setText('');
    if (!(await onAsk(question.trim()))) setText(question);
  };
  return (
    <div className="ask">
      <div className="ask-log" ref={log} role="log" aria-live="polite">
        {messages.length === 0 && !busy && (
          <div>
            <h2>Ask about this code</h2>
            <p className="soft">Answers come from the source files and link to the lines they use.</p>
            <ul className="starters">{STARTERS.map((s) => <li key={s}><button type="button" className="plain" disabled={!ready} onClick={() => send(s)}>{s}</button></li>)}</ul>
          </div>
        )}
        {messages.map((m, i) => (m.role === 'user' ? <p key={i} className="you">{m.content}</p> : <Answer key={i} text={m.content} exists={exists} onCite={onCite} />))}
        {busy && <p className="soft working">Reading the code</p>}
      </div>
      {error && <p className="ask-error" role="alert">{error}</p>}
      <form onSubmit={(e) => { e.preventDefault(); send(text); }}>
        <label htmlFor="ask" className="sr">Your question</label>
        <input id="ask" value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} placeholder={ready ? 'Ask a question' : 'Ready when the files are read'} autoComplete="off" />
        <Btn type="submit" disabled={!ready || busy || !text.trim()}>Ask</Btn>
      </form>
    </div>
  );
}
