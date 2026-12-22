import { BY_NAME, isScript, languageOf } from './languages.js';
import { withoutComments } from './tokens.js';

const lineStarts = (text) => {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return starts;
};
function lineAt(starts, index) {
  let low = 0, high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (starts[mid] <= index) low = mid; else high = mid - 1;
  }
  return low + 1;
}

// Each rule is [kind, pattern]. The first group is the name.
const JS = [
  ['function', /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s+([\w$]+)/gm],
  ['class', /^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([\w$]+)/gm],
  ['type', /^(?:export\s+)?(?:declare\s+)?(?:interface|type|enum|const enum)\s+([\w$]+)/gm],
  ['function', /^(?:export\s+)?(?:const|let|var)\s+([\w$]+)[^=\n]*=\s*(?:async\s*)?(?:function\b|(?:\([^)]*\)|[\w$]+)\s*(?::[^=\n]+)?=>|(?:React\.)?(?:memo|forwardRef)\b)/gm],
  ['value', /^export\s+(?:const|let|var)\s+([\w$]+)/gm],
];
const SYMBOLS = {
  js: JS, ts: JS, vue: JS, svelte: JS, astro: JS,
  py: [['function', /^(?:async\s+)?def\s+(\w+)/gm], ['class', /^class\s+(\w+)/gm], ['method', /^ {4}(?:async\s+)?def\s+((?!__(?!init__))\w+)/gm]],
  go: [['function', /^func\s+(\w+)/gm], ['method', /^func\s+\([^)]*\)\s*(\w+)/gm], ['type', /^type\s+(\w+)/gm]],
  rs: [['function', /^(?:pub(?:\([^)]*\))?\s+)?(?:const\s+|async\s+|unsafe\s+)*fn\s+(\w+)/gm], ['type', /^(?:pub(?:\([^)]*\))?\s+)?(?:struct|enum|trait|type|union)\s+(\w+)/gm], ['method', /^ {4}(?:pub(?:\([^)]*\))?\s+)?(?:const\s+|async\s+|unsafe\s+)*fn\s+(\w+)/gm]],
  java: [['type', /^\s*(?:(?:public|private|protected|static|final|abstract|sealed)\s+)*(?:class|interface|enum|record|@interface)\s+(\w+)/gm], ['method', /^(?: {4}|\t)(?:(?:public|private|protected|static|final|abstract|synchronized|default)\s+)+(?:<[^>]+>\s+)?[\w<>[\],.? ]+\s+(\w+)\s*\(/gm]],
  kt: [['type', /^(?:(?:public|private|internal|open|abstract|sealed|data|enum|value)\s+)*(?:class|interface|object)\s+(\w+)/gm], ['function', /^\s{0,4}(?:(?:public|private|internal|override|suspend|inline|open|operator)\s+)*fun\s+(?:<[^>]+>\s+)?(?:[\w<>?]+\.)?(\w+)/gm]],
  c: [['type', /^(?:typedef\s+)?(?:struct|class|enum(?:\s+class)?|union)\s+(\w+)\s*[{:]/gm], ['function', /^(?!(?:return|else|typedef)\b)[A-Za-z_][\w\s*&:<>,]*?[\s*&](\w+)\s*\([^;{}]*\)\s*(?:const\s*)?\{/gm]],
  rb: [['class', /^\s*(?:class|module)\s+([\w:]+)/gm], ['method', /^\s*def\s+((?:self\.)?[\w?!]+)/gm]],
  php: [['class', /^\s*(?:(?:abstract|final|readonly)\s+)*(?:class|interface|trait|enum)\s+(\w+)/gm], ['function', /^\s*(?:(?:public|private|protected|static|final|abstract)\s+)*function\s+&?(\w+)/gm]],
  cs: [['type', /^\s*(?:(?:public|private|protected|internal|static|sealed|abstract|partial|readonly)\s+)*(?:class|interface|struct|enum|record)\s+(\w+)/gm]],
  swift: [['type', /^\s*(?:(?:public|private|internal|open|final|fileprivate)\s+)*(?:class|struct|enum|protocol|actor|extension)\s+(\w+)/gm], ['function', /^\s{0,4}(?:(?:public|private|internal|open|final|static|override|fileprivate)\s+)*func\s+(\w+)/gm]],
};

/**
 * The imports in a file. "soft" marks ones that do not run on load: type-only imports,
 * and Python imports inside a function or a TYPE_CHECKING block.
 */
function importsOf(code, language) {
  const found = [];
  const add = (pattern, make) => {
    for (const m of code.matchAll(pattern)) {
      const item = make ? make(m) : { spec: m[1] };
      for (const one of [item].flat()) if (one?.spec) found.push({ soft: false, index: m.index, ...one });
    }
  };
  if (isScript(language)) {
    add(/\b(?:import|export)\s+(type\s+)?(?:[\w$*\s{},]+?\s+from\s*)['"]([^'"\n]+)['"]/g, (m) => ({ spec: m[2], soft: Boolean(m[1]) }));
    add(/(?:^|[;\n])\s*import\s*['"]([^'"\n]+)['"]/g);
    add(/\b(?:require|import)\s*\(\s*['"]([^'"\n]+)['"]/g);
  } else if (language === 'py') {
    add(/^([ \t]*)from[ \t]+([.\w]+)[ \t]+import[ \t]+(\([^)]*\)|[^\n]+)/gm, (m) => ({ spec: m[2], soft: m[1] !== '', names: m[3].replace(/[()\\]/g, ' ').split(',').map((n) => n.trim().split(/\s+/)[0]).filter(Boolean) }));
    add(/^([ \t]*)import[ \t]+([\w., \t]+)/gm, (m) => m[2].split(',').map((n) => ({ spec: n.trim().split(/\s+/)[0], soft: m[1] !== '' })));
  } else if (language === 'go') {
    const line = /(?:([\w.]+)\s+)?"([^"\n]+)"/g;
    add(/^import\s+(?:\(([^)]*)\)|((?:[\w.]+\s+)?"[^"\n]+"))/gm, (m) => [...(m[1] ?? m[2]).matchAll(line)].map((l) => ({ spec: l[2], alias: l[1] })));
  } else if (language === 'rs') {
    add(/^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm, (m) => ({ spec: `mod ${m[1]}` }));
    add(/^\s*(?:pub(?:\([^)]*\))?\s+)?use\s+((?:crate|super|self)::[^;]+);/gm, (m) => {
      const head = m[1].replace(/\s+/g, '');
      const brace = head.indexOf('{');
      if (brace === -1) return { spec: head };
      return head.slice(brace + 1, -1).split(',').map((part) => ({ spec: head.slice(0, brace) + part.replace(/[{}].*/, '') }));
    });
  } else if (language === 'java' || language === 'kt') {
    add(/^\s*import\s+(?:static\s+)?([\w.]+)/gm);
  } else if (language === 'c') {
    add(/^\s*#\s*include\s*"([^"\n]+)"/gm);
  } else if (language === 'rb') {
    add(/^\s*require_relative\s*\(?\s*['"]([^'"\n]+)['"]/gm, (m) => ({ spec: `./${m[1]}` }));
    add(/^\s*require\s*\(?\s*['"]([^'"\n]+)['"]/gm);
  } else if (language === 'php') {
    add(/^\s*use\s+(?:function\s+|const\s+)?\\?([\w\\]+)/gm);
    add(/\b(?:require|include)(?:_once)?\s*\(?\s*(?:__DIR__\s*\.\s*)?['"]\/?([^'"\n]+\.php)['"]/g, (m) => ({ spec: `./${m[1]}` }));
  } else if (language === 'css') {
    add(/@(?:import|use|forward)\s+(?:url\()?['"]?([^'")\s;]+)/g);
  }
  return found;
}

/** Names a file mentions that another file might define, with the first line of each. */
function namesIn(code, language, starts) {
  const names = new Map();
  if (!BY_NAME[language]) return names;
  const pattern = language === 'go' ? /(?<![.\w"])(?:([A-Z]\w*)|(?<=[*\]])([a-z]\w*)|([a-z]\w*)(?=[({]))/g : /(?<![.\w"@])([A-Z]\w*)/g;
  for (const match of code.matchAll(pattern)) {
    const name = match[1] ?? match[2] ?? match[3];
    if (!names.has(name)) names.set(name, lineAt(starts, match.index));
  }
  return names;
}

/** Everything the app knows about one file, from its text alone. */
export function parseFile(path, source) {
  const language = languageOf(path);
  const code = language ? withoutComments(source, path) : source;
  const starts = lineStarts(source);
  const symbols = [];
  const seen = new Set();
  for (const [kind, pattern] of SYMBOLS[language] ?? []) {
    for (const match of code.matchAll(pattern)) {
      const line = lineAt(starts, match.index + match[0].lastIndexOf(match[1]));
      if (seen.has(`${match[1]}:${line}`)) continue;
      seen.add(`${match[1]}:${line}`);
      symbols.push({ name: match[1], kind, line });
    }
  }
  symbols.sort((a, b) => a.line - b.line);
  return {
    path, language, lines: source === '' ? 0 : starts.length - (source.endsWith('\n') ? 1 : 0), symbols,
    imports: importsOf(code, language).map(({ index, ...item }) => ({ ...item, line: lineAt(starts, index + (code.slice(index).search(/\S/) || 0)) })),
    // Go files name packages, not files, so which symbols they use decides what they link to.
    uses: language === 'go' ? [...new Set([...code.matchAll(/\b([a-z]\w*)\.([A-Z]\w*)/g)].map((m) => `${m[1]}.${m[2]}`))] : [],
    names: namesIn(code, language, starts),
    package: language === 'go' ? (code.match(/^package\s+(\w+)/m)?.[1] ?? '') : '',
  };
}
