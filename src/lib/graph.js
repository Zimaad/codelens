import { basename, BY_NAME, dirname, isAside, isScript, isTest } from './languages.js';

const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.d.ts', '.vue', '.svelte', '.astro', '.json', '.css', '.scss'];

export function join(base, relative) {
  const parts = base ? base.split('/') : [];
  for (const part of relative.split('/')) {
    if (part === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

function looseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    try {
      const plain = text.replace(/("(?:\\.|[^"\\])*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_, s) => s ?? '').replace(/,(\s*[}\]])/g, '$1');
      return JSON.parse(plain);
    } catch {
      return null;
    }
  }
}

/** Reads package.json, tsconfig.json and go.mod files so that aliases and workspace names resolve. */
export function readConfigs(sources) {
  const packages = new Map(), aliases = [], modules = [], declared = new Map();
  for (const [path, text] of sources) {
    const name = basename(path), dir = dirname(path);
    if (name === 'package.json') {
      const json = looseJson(text);
      if (!json) continue;
      if (json.name) packages.set(json.name, dir);
      const bins = typeof json.bin === 'string' ? [json.bin] : Object.values(json.bin ?? {});
      for (const entry of [json.source, json.module, json.main, ...bins]) if (typeof entry === 'string' && !isAside(path)) declared.set(join(dir, entry), dir);
    } else if (/^(ts|js)config.*\.json$/.test(name)) {
      const options = looseJson(text)?.compilerOptions;
      if (!options?.paths && !options?.baseUrl) continue;
      const base = join(dir, options.baseUrl ?? '.') ?? dir;
      const paths = Object.entries(options.paths ?? {}).filter(([, targets]) => Array.isArray(targets));
      aliases.push({ dir, base, bare: Boolean(options.baseUrl), paths });
    } else if (name === 'go.mod') {
      const module = text.match(/^module\s+(\S+)/m)?.[1];
      if (module) modules.push({ module, dir });
    }
  }
  aliases.sort((a, b) => b.dir.length - a.dir.length);
  modules.sort((a, b) => b.module.length - a.module.length);
  return { packages, aliases, modules, declared };
}

export function makeResolver(paths, files, configs) {
  const all = new Set(paths);
  const byName = new Map(), byDir = new Map();
  for (const path of paths) {
    const add = (map, key) => map.set(key, [...(map.get(key) ?? []), path]);
    add(byName, basename(path));
    if (path.endsWith('.go')) add(byDir, dirname(path));
  }
  /** The file whose path ends with this suffix. Prefers the one nearest the importer. */
  const endingWith = (suffix, from) => {
    const near = (p) => {
      let i = 0;
      while (i < p.length && p[i] === from[i]) i += 1;
      return i;
    };
    return (byName.get(basename(suffix)) ?? []).filter((p) => p === suffix || p.endsWith(`/${suffix}`)).sort((a, b) => near(b) - near(a))[0] ?? null;
  };

  const script = (target) => {
    if (target === null) return null;
    if (all.has(target)) return target;
    for (const e of EXTENSIONS) if (all.has(target + e)) return target + e;
    // TypeScript sources import "./x.js" and mean "./x.ts".
    const stem = target.replace(/\.(m|c)?jsx?$/, '');
    if (stem !== target) for (const e of ['.ts', '.tsx', '.mts', '.cts']) if (all.has(stem + e)) return stem + e;
    for (const e of EXTENSIONS) if (all.has(join(target, `index${e}`))) return join(target, `index${e}`);
    return null;
  };
  const workspace = (spec) => {
    const parts = spec.split('/');
    const name = spec.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
    if (!configs.packages.has(name)) return null;
    const dir = configs.packages.get(name), rest = parts.slice(name.split('/').length).join('/');
    if (rest) return script(join(dir, `src/${rest}`)) ?? script(join(dir, rest));
    return script(join(dir, 'src')) ?? script(join(dir, 'src/main')) ?? script(dir) ?? script(join(dir, 'lib'));
  };

  return function resolve(file, item) {
    const { path, language } = file, { spec } = item, dir = dirname(path);
    if (isScript(language) || language === 'css') {
      const clean = spec.replace(/[?#].*$/, '');
      if (clean.startsWith('.')) return [script(join(dir, clean)) ?? (language === 'css' ? script(join(dir, `${dirname(clean)}/_${basename(clean)}`)) : null)];
      if (language === 'css') return [script(join(dir, clean))];
      for (const alias of configs.aliases) {
        if (alias.dir && !path.startsWith(`${alias.dir}/`)) continue;
        for (const [pattern, targets] of alias.paths) {
          const [before, after] = pattern.split('*');
          const matches = after === undefined ? clean === pattern : clean.startsWith(before) && clean.endsWith(after) && clean.length >= before.length + after.length;
          if (!matches) continue;
          const star = after === undefined ? '' : clean.slice(before.length, clean.length - after.length);
          for (const target of targets) {
            const hit = script(join(alias.base, target.replace('*', star)));
            if (hit) return [hit];
          }
        }
        const bare = alias.bare && script(join(alias.base, clean));
        if (bare) return [bare];
      }
      if (/^[@~]\//.test(clean)) {
        const rest = clean.slice(2);
        const root = path.includes('/src/') || path.startsWith('src/') ? path.slice(0, path.lastIndexOf('src/')) : '';
        return [script(join(`${root}src`, rest)) ?? script(rest)];
      }
      return [workspace(clean)];
    }
    if (language === 'py') {
      const dots = spec.match(/^\.*/)[0].length;
      const inner = spec.slice(dots).split('.').filter(Boolean).join('/');
      let base = null;
      if (dots) base = join(dir, `${'../'.repeat(dots - 1)}${inner}`);
      const find = (target) => (target === null ? null : dots
        ? [`${target}.py`, join(target, '__init__.py'), `${target}.pyi`].find((p) => all.has(p)) ?? null
        : endingWith(`${target}.py`, path) ?? endingWith(`${target}/__init__.py`, path));
      const root = dots ? base : inner;
      // "from package import module" points at the module, when there is one.
      const named = (item.names ?? []).map((n) => find(root === '' ? n : `${root}/${n}`)).filter(Boolean);
      const itself = root ? find(root) : dots ? find('') ?? (all.has(join(dir, '__init__.py')) && base === dir ? join(dir, '__init__.py') : null) : null;
      return named.length ? named : [itself];
    }
    if (language === 'go') {
      const owner = configs.modules.find((m) => spec === m.module || spec.startsWith(`${m.module}/`));
      if (!owner) return [];
      const target = join(owner.dir, spec.slice(owner.module.length));
      const candidates = (byDir.get(target) ?? []).filter((p) => !p.endsWith('_test.go'));
      const name = item.alias ?? files.get(candidates[0])?.package ?? basename(spec);
      const used = new Set(file.uses.filter((u) => u.startsWith(`${name}.`)).map((u) => u.slice(name.length + 1)));
      return candidates.filter((p) => files.get(p)?.symbols.some((s) => s.kind !== 'method' && used.has(s.name)));
    }
    if (language === 'rs') {
      const own = basename(path) === 'mod.rs' || ['lib.rs', 'main.rs'].includes(basename(path)) ? dir : path.replace(/\.rs$/, '');
      const at = (target) => [`${target}.rs`, `${target}/mod.rs`].map((p) => p.replace(/^\//, '')).find((p) => all.has(p)) ?? null;
      if (spec.startsWith('mod ')) return [at(join(own, spec.slice(4)))];
      const parts = spec.split('::');
      let base = own;
      if (parts[0] === 'crate') {
        base = dir;
        while (base && !all.has(`${base}/lib.rs`) && !all.has(`${base}/main.rs`)) base = dirname(base);
        parts.shift();
      } else while (parts[0] === 'super' || parts[0] === 'self') if (parts.shift() === 'super') base = dirname(base);
      for (let n = parts.length; n > 0; n -= 1) {
        const hit = at(join(base, parts.slice(0, n).join('/')));
        if (hit) return [hit];
      }
      // Whatever is left is an item defined in the module itself.
      return [at(base) ?? [join(base, 'lib.rs'), join(base, 'main.rs')].find((p) => all.has(p))];
    }
    if (language === 'java' || language === 'kt') {
      const parts = spec.split('.');
      for (const n of [parts.length, parts.length - 1]) for (const e of ['java', 'kt']) {
        const hit = n > 1 && endingWith(`${parts.slice(0, n).join('/')}.${e}`, path);
        if (hit) return [hit];
      }
      return [];
    }
    if (language === 'c') {
      const near = join(dir, spec);
      return [near && all.has(near) ? near : endingWith(spec.replace(/^(\.\.?\/)+/, ''), path)];
    }
    if (language === 'rb') {
      const target = spec.startsWith('./') ? join(dir, spec) : null;
      return [target ? [target, `${target}.rb`].find((p) => all.has(p)) : endingWith(`lib/${spec}.rb`, path)];
    }
    if (language === 'php') {
      if (spec.startsWith('./')) return [all.has(join(dir, spec)) ? join(dir, spec) : null];
      const parts = spec.split('\\');
      for (let i = 0; i < parts.length - 1; i += 1) {
        const hit = endingWith(`${parts.slice(i).join('/')}.php`, path);
        if (hit) return [hit];
      }
    }
    return [];
  };
}

/** Groups of files that import each other in a circle (Tarjan's algorithm, without recursion). */
export function findCycles(nodes, next) {
  const index = new Map(), low = new Map(), onStack = new Set(), stack = [], cycles = [];
  let count = 0;
  for (const root of nodes) {
    if (index.has(root)) continue;
    const work = [[root, 0]];
    while (work.length) {
      const frame = work[work.length - 1], [node] = frame;
      if (frame[1] === 0) {
        index.set(node, count);
        low.set(node, count);
        count += 1;
        stack.push(node);
        onStack.add(node);
      }
      const targets = next(node);
      if (frame[1] < targets.length) {
        const target = targets[frame[1]];
        frame[1] += 1;
        if (!index.has(target)) work.push([target, 0]);
        else if (onStack.has(target)) low.set(node, Math.min(low.get(node), index.get(target)));
        continue;
      }
      work.pop();
      if (work.length) {
        const parent = work[work.length - 1][0];
        low.set(parent, Math.min(low.get(parent), low.get(node)));
      }
      if (low.get(node) === index.get(node)) {
        const group = [];
        let member;
        do {
          member = stack.pop();
          onStack.delete(member);
          group.push(member);
        } while (member !== node);
        if (group.length > 1) cycles.push(group.reverse());
      }
    }
  }
  return cycles.sort((a, b) => b.length - a.length);
}

const ENTRY_NAME = /(^|\/)(main|index|app|server|cli|__main__|manage|wsgi|asgi|lib|mod)\.[a-z]+$/i;

/**
 * Turns parsed files into links between files.
 * paths: every file in the repo. files: Map of path to parseFile() result.
 * repoName lets gin.go count as the front door of gin.
 */
export function buildGraph(paths, files, configs, repoName = '') {
  const resolve = makeResolver(paths, files, configs);
  const definers = new Map();
  for (const [path, file] of files) {
    const scope = BY_NAME[file.language];
    if (!scope || isTest(path)) continue;
    for (const { name, kind } of file.symbols) {
      if (kind === 'method') continue;
      const key = `${file.language}:${scope === 'folder' ? dirname(path) : ''}:${name}`;
      // Two files defining one name would make the link a guess.
      definers.set(key, definers.has(key) && definers.get(key) !== path ? null : path);
    }
  }
  const out = new Map(), into = new Map(), hard = new Map(), external = new Map();
  for (const [path, file] of files) {
    if (!file.language) continue;
    const links = new Map();
    for (const item of file.imports) {
      const targets = resolve(file, item).filter((t) => t && t !== path);
      if (!targets.length && isScript(file.language) && !/^[.@~]?\//.test(item.spec) && !item.spec.startsWith('.') && !isAside(path)) {
        const name = item.spec.startsWith('@') ? item.spec.split('/').slice(0, 2).join('/') : item.spec.split('/')[0];
        if (!name.includes(':')) external.set(name, (external.get(name) ?? new Set()).add(path));
      }
      for (const target of targets) {
        const known = links.get(target);
        links.set(target, { path: target, line: known?.line ?? item.line, soft: (known?.soft ?? true) && item.soft });
      }
    }
    const scope = BY_NAME[file.language];
    if (scope) for (const [name, line] of file.names) {
      const target = definers.get(`${file.language}:${scope === 'folder' ? dirname(path) : ''}:${name}`);
      if (target && target !== path && !links.has(target)) links.set(target, { path: target, line, soft: true });
    }
    out.set(path, [...links.values()]);
    hard.set(path, [...links.values()].filter((l) => !l.soft).map((l) => l.path));
    for (const link of links.values()) into.set(link.path, [...(into.get(link.path) ?? []), { path, line: link.line, soft: link.soft }]);
  }

  // A Rust file declares its children and they use it back. That is normal, so mod links are not cycles.
  const cycles = findCycles([...hard.keys()].filter((p) => files.get(p).language !== 'rs' && !isTest(p)), (p) => (hard.get(p) ?? []).filter((t) => hard.has(t) && !isTest(t)));

  const users = (path) => (into.get(path) ?? []).filter((l) => !isTest(l.path)).length;
  const own = [...files.keys()].filter((p) => files.get(p).language && files.get(p).language !== 'css' && !isAside(p));
  const mostUsed = own.filter((p) => users(p) > 1).sort((a, b) => users(b) - users(a) || a.length - b.length).slice(0, 6).map((path) => ({ path, users: users(path) }));

  const named = (p) => ENTRY_NAME.test(p) || (repoName && basename(p).replace(/\.[^.]+$/, '').toLowerCase() === repoName.toLowerCase());
  const score = (p) => (configs.declared.has(p) ? 100 : 0) + (named(p) ? 30 : 0) + (users(p) === 0 ? 15 : 0) + Math.min(10, out.get(p)?.length ?? 0) - p.split('/').length * 3;
  const entries = own
    .filter((p) => configs.declared.has(p) || named(p) || (users(p) === 0 && (out.get(p)?.length ?? 0) > 2))
    .sort((a, b) => score(b) - score(a)).slice(0, 5)
    .map((path) => ({ path, why: configs.declared.has(path) ? 'package' : users(path) === 0 && out.get(path)?.length ? 'top' : 'name', imports: out.get(path)?.length ?? 0 }));

  return {
    out, into, cycles, mostUsed, entries,
    external: [...external].map(([name, set]) => ({ name, files: set.size })).sort((a, b) => b.files - a.files).slice(0, 12),
    links: [...out.values()].reduce((n, l) => n + l.length, 0),
  };
}
