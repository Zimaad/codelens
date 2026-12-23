import { extension } from './languages.js';

const HASH = new Set(['py', 'pyi', 'rb', 'sh', 'bash', 'yml', 'yaml', 'toml', 'r', 'ex', 'exs', 'dockerfile', 'makefile', 'ps1']);
const PLAIN = new Set(['md', 'mdx', 'txt', 'rst']);
const KEYWORDS = new Set(('abstract as async await break case catch class const continue crate def default defer del do elif else enum except export extends extern false final finally fn for foreach from func function global go goto if impl implements import in include instanceof interface internal is lambda let local loop match mod module mut namespace new nil None not null of or and override package pass private protected pub public raise range readonly ref require return self static struct super switch template this throw trait true True False try type typedef typeof undefined union unless unsafe until use using var virtual void when where while with yield chan select map string int bool float number any fun val object end then begin rescue ensure').split(' '));

/**
 * Splits source into [type, text] pairs. Types: comment, string, word, number, other.
 * It is a scanner, not a parser: enough for colouring code and for ignoring comments.
 */
export function tokenize(source, path) {
  const ext = extension(path);
  if (PLAIN.has(ext)) return [['other', source]];
  const hash = HASH.has(ext);
  const python = ext === 'py' || ext === 'pyi';
  const markup = ['html', 'htm', 'xml', 'vue', 'svelte', 'astro'].includes(ext);
  const pattern = new RegExp([
    python ? '(?<comment>#[^\\n]*)' : hash ? '(?<comment>#[^\\n]*)' : `(?<comment>\\/\\*[\\s\\S]*?(?:\\*\\/|$)|(?<!:)\\/\\/[^\\n]*${markup ? '|<!--[\\s\\S]*?(?:-->|$)' : ''}${ext === 'php' ? '|(?<=^|\\s)#(?!\\[)[^\\n]*' : ''})`,
    `(?<string>${python ? '"""[\\s\\S]*?(?:"""|$)|\'\'\'[\\s\\S]*?(?:\'\'\'|$)|' : ''}"(?:\\\\.|[^"\\\\\\n])*"${ext === 'rs' ? '|\'(?:\\\\.|[^\'\\\\\\n])\'' : '|\'(?:\\\\.|[^\'\\\\\\n])*\''}|\`(?:\\\\.|[^\`\\\\])*\`)`,
    '(?<word>[A-Za-z_$][\\w$]*)',
    '(?<number>\\b\\d[\\w.]*)',
  ].join('|'), 'g');
  const out = [];
  let last = 0;
  for (const match of source.matchAll(pattern)) {
    if (match.index > last) out.push(['other', source.slice(last, match.index)]);
    out.push([Object.keys(match.groups).find((k) => match.groups[k] !== undefined), match[0]]);
    last = match.index + match[0].length;
  }
  if (last < source.length) out.push(['other', source.slice(last)]);
  return out;
}

/** The source with comments blanked out. Line numbers do not move. */
export const withoutComments = (source, path) => tokenize(source, path)
  .map(([type, text]) => (type === 'comment' ? text.replace(/[^\n]/g, ' ') : text)).join('');

/** Coloured tokens per line, for the code view. */
export function colourLines(source, path) {
  const lines = [[]];
  for (const [type, text] of tokenize(source, path)) {
    const kind = type === 'word' ? (KEYWORDS.has(text) ? 'keyword' : 'other') : type;
    text.split('\n').forEach((part, i) => {
      if (i) lines.push([]);
      if (part) lines[lines.length - 1].push([kind, part]);
    });
  }
  return lines;
}
