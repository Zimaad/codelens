// Reads a repository the way the app does and prints what it found: node scripts/inspect.mjs owner/repo [limit]
import { loadTree, parseRepoInput, readFiles, readingOrder } from '../src/lib/github.js';
import { buildGraph, makeResolver, readConfigs } from '../src/lib/graph.js';
import { parseFile } from '../src/lib/parse.js';

const target = parseRepoInput(process.argv[2] ?? '');
if (!target) throw new Error('Usage: node scripts/inspect.mjs owner/repo [limit]');
const began = Date.now();
const repo = await loadTree(target);
const order = readingOrder(repo.files);
const sources = new Map();
const onFile = (path, text) => text !== null && sources.set(path, text);
await readFiles(repo, order.setup, { onFile });
const failed = await readFiles(repo, order.sources.slice(0, Number(process.argv[3] ?? 300)).filter((p) => !sources.has(p)), { onFile });
const files = new Map([...sources].map(([path, text]) => [path, parseFile(path, text)]));
const graph = buildGraph(repo.files.map((f) => f.path), files, readConfigs(sources), repo.repo);

// Imports that look local but were not matched to a file: the resolver's misses.
const missed = [], resolve = makeResolver(repo.files.map((f) => f.path), files, readConfigs(sources));
for (const [path, file] of files) {
  for (const item of file.imports) if (/^\.|^(crate|super|self)::|^mod /.test(item.spec) && !resolve(file, item).some(Boolean)) missed.push(`${path}:${item.line} ${item.spec}`);
}
console.log(JSON.stringify({
  repo: `${repo.owner}/${repo.repo}@${repo.ref}`, seconds: (Date.now() - began) / 1000, files: repo.files.length, sources: order.sources.length, read: files.size, failed: failed.length,
  links: graph.links, cycles: graph.cycles.slice(0, 3).map((c) => c.slice(0, 5)), cycleCount: graph.cycles.length, mostUsed: graph.mostUsed, entries: graph.entries, external: graph.external.slice(0, 6).map((e) => e.name),
  symbols: [...files.values()].reduce((n, f) => n + f.symbols.length, 0), missedCount: missed.length, missed: missed.slice(0, 8),
}, null, 1));
