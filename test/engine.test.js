import assert from 'node:assert/strict';
import test from 'node:test';
import { gather } from '../src/lib/context.js';
import { loadTree, parseRepoInput, readFiles, readingOrder } from '../src/lib/github.js';
import { buildGraph, readConfigs } from '../src/lib/graph.js';
import { parseFile } from '../src/lib/parse.js';
import { colourLines } from '../src/lib/tokens.js';

function analyse(repo) {
  const sources = new Map(Object.entries(repo));
  const files = new Map([...sources].map(([path, text]) => [path, parseFile(path, text)]));
  const graph = buildGraph([...sources.keys()], files, readConfigs(sources));
  return { sources, files, graph, links: (path) => (graph.out.get(path) ?? []).map((l) => l.path).sort() };
}

test('repository addresses in every common form', () => {
  const zustand = { owner: 'pmndrs', repo: 'zustand', ref: '', file: '' };
  for (const input of ['pmndrs/zustand', 'https://github.com/pmndrs/zustand', 'github.com/pmndrs/zustand/', 'http://www.github.com/pmndrs/zustand.git', 'git@github.com:pmndrs/zustand.git', ' https://github.com/pmndrs/zustand?tab=readme ', 'https://github.com/pmndrs/zustand/issues']) assert.deepEqual(parseRepoInput(input), zustand, input);
  assert.deepEqual(parseRepoInput('https://github.com/a/b/blob/dev/src/x%20y.ts#L4'), { owner: 'a', repo: 'b', ref: 'dev', file: 'src/x y.ts' });
  for (const input of ['', 'zustand', 'https://gitlab.com/a/b', 'a/..', 'not a repo']) assert.equal(parseRepoInput(input), null, input);
});

test('JavaScript imports, exports, aliases, workspaces and .js to .ts', () => {
  const { links, graph } = analyse({
    'tsconfig.json': '{ // comment\n "compilerOptions": { "paths": { "@/*": ["./src/*"], }, }, }',
    'packages/ui/package.json': '{"name":"@acme/ui","main":"dist/index.js"}', 'packages/ui/src/index.ts': '',
    'src/main.ts': "import a from './a'\nimport {\n  b,\n} from './b.js'\nimport '@/side'\nimport { Button } from '@acme/ui'\nimport React from 'react'\nconst lazy = () => import('./lazy')\n// import x from './ghost'\nconst url = 'https://x.dev'; import z from './z'",
    'src/a.ts': '', 'src/b.ts': '', 'src/side/index.tsx': '', 'src/lazy.tsx': '', 'src/ghost.ts': '', 'src/z.ts': '',
  });
  assert.deepEqual(links('src/main.ts'), ['packages/ui/src/index.ts', 'src/a.ts', 'src/b.ts', 'src/lazy.tsx', 'src/side/index.tsx', 'src/z.ts']);
  assert.deepEqual(graph.external, [{ name: 'react', files: 1 }]);
  assert.equal(graph.out.get('src/main.ts').find((l) => l.path === 'src/b.ts').line, 2);
});

test('circular imports are found, and type-only ones are not counted', () => {
  assert.deepEqual(analyse({ 'a.ts': "import './b'", 'b.ts': "import './c'", 'c.ts': "import './a'", 'd.ts': "import './a'" }).graph.cycles, [['a.ts', 'b.ts', 'c.ts']]);
  assert.deepEqual(analyse({ 'a.ts': "import { b } from './b'", 'b.ts': "import type { A } from './a'" }).graph.cycles, []);
});

test('Python relative, absolute, package and deferred imports', () => {
  const { links, graph } = analyse({
    'src/app/__init__.py': 'from .core import run\nfrom . import tools', 'src/app/core.py': 'import os\nfrom app.tools import x\nif TYPE_CHECKING:\n    from . import run',
    'src/app/tools.py': '', 'src/app/sub/deep.py': 'from ..core import run\nfrom app import core as c',
  });
  assert.deepEqual(links('src/app/__init__.py'), ['src/app/core.py', 'src/app/tools.py']);
  assert.deepEqual(links('src/app/core.py').includes('src/app/tools.py'), true);
  assert.deepEqual(links('src/app/sub/deep.py'), ['src/app/core.py']);
  assert.deepEqual(graph.cycles, []);
});

test('Go links to the file that defines what is used', () => {
  const { links } = analyse({
    'go.mod': 'module example.com/app\n', 'main.go': 'package main\nimport (\n\t"fmt"\n\t"example.com/app/db"\n)\nfunc main() { db.Open(); helper() }',
    'util.go': 'package main\nfunc helper() {}', 'db/open.go': 'package db\nfunc Open() {}', 'db/close.go': 'package db\nfunc Close() {}',
  });
  assert.deepEqual(links('main.go'), ['db/open.go', 'util.go']);
});

test('Rust, Java, C, Ruby and PHP', () => {
  assert.deepEqual(analyse({ 'src/main.rs': 'mod net;\nuse crate::net::http::{Client, Server};', 'src/net/mod.rs': 'pub mod http;', 'src/net/http.rs': '' }).links('src/main.rs'), ['src/net/http.rs', 'src/net/mod.rs']);
  assert.deepEqual(analyse({ 'src/com/a/Main.java': 'package com.a;\nimport com.b.Tool;\nclass Main { Side s; }', 'src/com/b/Tool.java': 'public class Tool {}', 'src/com/a/Side.java': 'class Side {}' }).links('src/com/a/Main.java'), ['src/com/a/Side.java', 'src/com/b/Tool.java']);
  assert.deepEqual(analyse({ 'src/a.c': '#include "util/b.h"\n#include <stdio.h>', 'include/util/b.h': '' }).links('src/a.c'), ['include/util/b.h']);
  assert.deepEqual(analyse({ 'lib/a.rb': "require_relative 'b'", 'lib/b.rb': '' }).links('lib/a.rb'), ['lib/b.rb']);
  assert.deepEqual(analyse({ 'src/A.php': '<?php\nuse App\\Http\\Kernel;', 'src/Http/Kernel.php': '' }).links('src/A.php'), ['src/Http/Kernel.php']);
});

test('symbols carry the right line, and comments are ignored', () => {
  const file = parseFile('x.ts', '/* function no() {} */\n\nexport function yes() {}\nexport const make = async (a: string): Promise<void> => {}\nexport interface Shape {}\nexport const SIZE = 4\n');
  assert.deepEqual(file.symbols, [{ name: 'yes', kind: 'function', line: 3 }, { name: 'make', kind: 'function', line: 4 }, { name: 'Shape', kind: 'type', line: 5 }, { name: 'SIZE', kind: 'value', line: 6 }]);
  assert.equal(file.lines, 6);
});

test('colouring keeps every character on its line', () => {
  const source = "const a = 'x' // hi\n/* two\nlines */ return `t\n${1}`\n\tend";
  assert.equal(colourLines(source, 'a.js').map((l) => l.map((t) => t[1]).join('')).join('\n'), source);
});

test('reading order puts settings and shallow source first, and drops generated files', () => {
  const files = ['test/a.test.ts', 'src/deep/er/z.ts', 'src/a.ts', 'package.json', 'dist/a.js', 'yarn.lock', 'logo.png', 'README.md'].map((path) => ({ path, size: 10 }));
  assert.deepEqual(readingOrder(files), { setup: ['package.json', 'README.md'], sources: ['src/a.ts', 'src/deep/er/z.ts', 'test/a.test.ts'] });
});

test('GitHub problems become messages people can act on', async () => {
  const reply = (status, headers = {}) => async () => new Response('{}', { status, headers });
  await assert.rejects(loadTree({ owner: 'a', repo: 'b' }, { fetcher: reply(404) }), { kind: 'missing' });
  await assert.rejects(loadTree({ owner: 'a', repo: 'b' }, { fetcher: reply(403, { 'x-ratelimit-reset': String(Date.now() / 1000 + 600) }) }), /Try again in (10|11) minutes/);
  await assert.rejects(loadTree({ owner: 'a', repo: 'b' }, { fetcher: async () => { throw new TypeError('x'); } }), { kind: 'network' });
  const seen = [];
  const failed = await readFiles({ owner: 'a', repo: 'b', ref: 'main' }, ['ok.ts', 'bad.ts'], { atOnce: 1, fetcher: async (url) => new Response('a\r\nb', { status: url.endsWith('bad.ts') ? 500 : 200 }), onFile: (p, t) => seen.push([p, t]) });
  assert.deepEqual([failed, seen], [['bad.ts'], [['ok.ts', 'a\nb'], ['bad.ts', null]]]);
});

test('questions bring the matching code, within the limit', () => {
  const long = Array.from({ length: 400 }, (_, i) => `const filler${i} = ${i}`);
  long[300] = 'export function verifyPassword(hash) {}';
  const { sources, files, graph } = analyse({ 'src/auth.ts': long.join('\n'), 'src/colours.ts': 'export const red = 1', 'src/main.ts': "import './auth'" });
  const passages = gather({ question: 'How are passwords verified?', sources, files, graph, limit: 3000 });
  assert.ok(passages.some((p) => p.path === 'src/auth.ts' && p.text.includes('301| export function verifyPassword')));
  assert.ok(passages.reduce((n, p) => n + p.text.length, 0) <= 3000);
  assert.ok(gather({ question: 'zzz qqq', sources, files, graph }).length > 0);
});
