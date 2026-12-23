// Rebuilds the plan shown on the landing page: node scripts/sample.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { loadTree, readFiles, readingOrder } from '../src/lib/github.js';
import { buildGraph, readConfigs } from '../src/lib/graph.js';
import { isReadable } from '../src/lib/languages.js';
import { parseFile } from '../src/lib/parse.js';

const repo = await loadTree({ owner: 'pmndrs', repo: 'zustand' });
const order = readingOrder(repo.files), sources = new Map();
await readFiles(repo, [...new Set([...order.setup, ...order.sources])], { onFile: (path, text) => text !== null && sources.set(path, text) });
const files = new Map([...sources].map(([path, text]) => [path, parseFile(path, text)]));
const graph = buildGraph(repo.files.map((f) => f.path), files, readConfigs(sources), repo.repo);
// The question and answer are a saved reply from the app, so they are kept as they are.
const sample = new URL('../src/sample.json', import.meta.url);
const { ask } = existsSync(sample) ? JSON.parse(readFileSync(sample, 'utf8')) : {};
writeFileSync(sample, `${JSON.stringify({
  repo: `${repo.owner}/${repo.repo}`, date: new Date().toISOString().slice(0, 10),
  files: repo.files.filter((f) => isReadable(f.path)).map((f) => [f.path, f.size]),
  lines: Object.fromEntries([...files].filter(([, f]) => f.language).map(([p, f]) => [p, f.lines])),
  links: Object.fromEntries([...graph.out].filter(([, l]) => l.length).map(([p, l]) => [p, l.map((x) => x.path)])),
  cycles: graph.cycles.length, mostUsed: graph.mostUsed, entries: graph.entries, ask,
})}\n`);
console.log(`${files.size} files, ${graph.links} links`);
