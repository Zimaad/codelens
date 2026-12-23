import { isAside } from './languages.js';

const STOP = new Set('the a an and or of to in is are be was it its this that these those for on with from by as at how what where when why which who does do did can could should would will i me my you your we our there here not no if then than into out about any all each every file files code function functions class work works used use using explain show tell find please repo repository project codebase'.split(' '));

/** "useAuthStore" also counts as "auth" and "store". */
const wordsOf = (text) => text.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z][a-z\d]+/g) ?? [];
const stem = (word) => word.replace(/(ing|ed|es|s)$/, '');

/**
 * Picks the parts of the source most likely to answer a question.
 * Scores each file by words shared with its path, its symbols and its text, then takes the best passages.
 */
export function gather({ question, history = [], selected, sources, files, graph, limit = 14000 }) {
  // A follow-up such as "and where is that called?" needs words from the question before it.
  const previous = history.filter((m) => m.role === 'user').at(-1)?.content ?? '';
  const weights = new Map();
  for (const [text, weight] of [[previous, 0.4], [question, 1]]) for (const w of wordsOf(text)) if (!STOP.has(w) && stem(w).length > 1) weights.set(stem(w), weight);
  // A word found in every file says little about which one matters.
  const texts = [...sources].map(([path, text]) => [path, text, text.toLowerCase()]);
  const terms = [...weights].map(([term, weight]) => {
    const seen = texts.filter(([, , lower]) => lower.includes(term)).length;
    return [term, weight * Math.min(1.6, 0.35 + Math.log2((texts.length + 1) / (seen + 1)) / 3)];
  });
  const named = new Set([...sources.keys()].filter((p) => question.includes(p) || (p.includes('.') && question.includes(p.slice(p.lastIndexOf('/') + 1)))));

  const scored = [];
  for (const [path, text, lower] of texts) {
    const file = files.get(path);
    if (!file) continue;
    const inPath = new Set(wordsOf(path).map(stem)), inSymbols = new Set(file.symbols.flatMap((s) => wordsOf(s.name)).map(stem));
    let score = named.has(path) ? 40 : 0;
    if (path === selected) score += 14;
    for (const [term, weight] of terms) {
      if (inPath.has(term)) score += 6 * weight;
      if (inSymbols.has(term)) score += 4 * weight;
      if (lower.includes(term)) score += Math.min(3, lower.split(term).length - 1) * 0.6 * weight;
    }
    if (score > 0) score += Math.log2(1 + (graph.into.get(path)?.length ?? 0)) * 1.1;
    if ((isAside(path) || !file.language) && !named.has(path)) score *= 0.35;
    scored.push([score, path, text]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  // Weak matches only take room from the strong ones.
  let picks = scored.filter(([score]) => score >= Math.max(2, scored[0][0] * 0.3)).slice(0, 5);
  // Nothing matched: general questions are best served by the entry points and core files.
  if (!picks.length) picks = [...graph.entries, ...graph.mostUsed].slice(0, 4).map(({ path }) => [1, path, sources.get(path)]).filter(([, , text]) => text);

  const passages = [];
  let left = limit;
  for (const [i, [, path, text]] of picks.entries()) {
    // A small file is sent whole, since half a file often misses the part that matters.
    const share = Math.min(left, Math.max(5200, Math.floor((left / (picks.length - i)) * 1.3)));
    if (share < 600) break;
    for (const passage of bestPassages(text.split('\n'), terms, share)) {
      passages.push({ path, ...passage });
      left -= passage.text.length;
    }
  }
  return passages;
}

function bestPassages(lines, terms, budget) {
  const cut = (from, to) => {
    let text = '', at = from;
    while (at < to) {
      const line = `${at + 1}| ${lines[at].slice(0, 220)}\n`;
      if (text.length + line.length > budget) break;
      text += line;
      at += 1;
    }
    budget -= text.length;
    return text && { start: from + 1, end: at, text };
  };
  if (lines.reduce((n, l) => n + Math.min(l.length, 220) + 6, 0) <= budget) return [cut(0, lines.length)].filter(Boolean);
  const size = 30, windows = [];
  for (let from = 0; from < lines.length; from += size) {
    const chunk = lines.slice(from, from + size).join('\n').toLowerCase();
    windows.push({ from, score: terms.reduce((n, [t, w]) => n + (chunk.includes(t) ? w : 0), from === 0 ? 0.5 : 0) });
  }
  const chosen = windows.sort((a, b) => b.score - a.score || a.from - b.from).slice(0, Math.max(1, Math.floor(budget / 1300))).sort((a, b) => a.from - b.from);
  return chosen.map(({ from }) => cut(from, Math.min(lines.length, from + size))).filter(Boolean);
}

/** A short factual sheet about the repository, sent with every question. */
export function overview({ repo, files, graph, sources, readme }) {
  const folders = new Map();
  for (const { path } of repo.files) {
    const top = path.includes('/') ? path.split('/').slice(0, 2).join('/') : '(root)';
    folders.set(top, (folders.get(top) ?? 0) + 1);
  }
  return [
    `Repository: ${repo.owner}/${repo.repo}. ${repo.description}`,
    `Files: ${repo.files.length}. Source files read by the app: ${[...files.values()].filter((f) => f.language).length}.`,
    `Entry points: ${graph.entries.map((e) => e.path).join(', ') || 'none found'}`,
    `Most imported: ${graph.mostUsed.map((m) => `${m.path} (${m.users})`).join(', ') || 'none'}`,
    `Circular import groups: ${graph.cycles.length}`,
    `Outside packages: ${graph.external.map((e) => e.name).join(', ') || 'none found'}`,
    `Largest folders: ${[...folders].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([f, n]) => `${f} (${n})`).join(', ')}`,
    `README, shortened: ${(sources.get(readme) ?? '').replace(/<[^>]+>|!?\[[^\]]*\]\([^)]*\)|[#*`>|]/g, ' ').replace(/\s+/g, ' ').slice(0, 900)}`,
  ].join('\n').slice(0, 4000);
}
