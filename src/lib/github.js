import { basename, isAside, isReadable, languageOf } from './languages.js';

export class RepoError extends Error {
  constructor(message, kind = 'failed') {
    super(message);
    this.kind = kind;
  }
}

/** Accepts owner/repo, a GitHub address with or without https, an SSH address, and links to a branch or file. */
export function parseRepoInput(input) {
  const text = input.trim().replace(/^git@github\.com:/i, '').replace(/^(?:git\+)?(?:https?|ssh|git):\/\//i, '').replace(/^(?:[^/@]+@)?(?:www\.)?github\.com\//i, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
  const [owner, name, kind, ref, ...rest] = text.split('/');
  const repo = name?.replace(/\.git$/i, '');
  if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(owner ?? '') || !/^[\w.-]{1,100}$/.test(repo ?? '') || /^\.+$/.test(repo)) return null;
  const linked = (kind === 'tree' || kind === 'blob') && ref;
  return { owner, repo, ref: linked ? decodeURIComponent(ref) : '', file: linked && kind === 'blob' ? rest.map(decodeURIComponent).join('/') : '' };
}

async function api(path, signal, fetcher) {
  let response;
  try {
    response = await fetcher(`https://api.github.com/${path}`, { signal, headers: { Accept: 'application/vnd.github+json' } });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new RepoError('GitHub could not be reached. Check your connection and try again.', 'network');
  }
  if (response.ok) return response.json();
  if (response.status === 404) throw new RepoError('No public repository has that name. Check the spelling. Private repositories cannot be opened.', 'missing');
  if (response.status === 409) throw new RepoError('This repository is empty.', 'empty');
  if (response.status === 403 || response.status === 429) {
    const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
    const minutes = Math.max(1, Math.ceil((reset - Date.now()) / 60000));
    throw new RepoError(`GitHub allows about 30 new repositories an hour from one network, and that limit is used up. ${reset ? `Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.` : 'Try again later.'}`, 'limit');
  }
  throw new RepoError(`GitHub answered with an error (${response.status}). Try again in a moment.`);
}

const encode = (path) => path.split('/').map(encodeURIComponent).join('/');
export const rawUrl = ({ owner, repo, ref }, path) => `https://raw.githubusercontent.com/${owner}/${repo}/${encode(ref)}/${encode(path)}`;
export const pageUrl = ({ owner, repo, ref }, path = '', line = 0) => `https://github.com/${owner}/${repo}${path ? `/blob/${encode(ref)}/${encode(path)}${line ? `#L${line}` : ''}` : ''}`;

/** Name, branch and full file list. Costs two of GitHub's sixty hourly requests. */
export async function loadTree({ owner, repo, ref }, { signal, fetcher = fetch } = {}) {
  const info = await api(`repos/${owner}/${repo}`, signal, fetcher);
  const branch = ref || info.default_branch;
  let tree;
  try {
    tree = await api(`repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, signal, fetcher);
  } catch (error) {
    if (error.kind === 'missing' && ref) throw new RepoError(`The branch or tag “${ref}” was not found in ${owner}/${repo}.`, 'missing');
    throw error;
  }
  return {
    owner: info.owner.login, repo: info.name, ref: branch,
    description: info.description ?? '', stars: info.stargazers_count, licence: info.license?.spdx_id ?? '', pushed: info.pushed_at,
    files: tree.tree.filter((n) => n.type === 'blob').map((n) => ({ path: n.path, size: n.size ?? 0 })),
    truncated: Boolean(tree.truncated),
  };
}

const CONFIG = /(^|\/)(package\.json|(ts|js)config[^/]*\.json|go\.mod)$/;
const MAX_SIZE = 250_000;

/** What to read, in order: settings that explain imports, then source nearest the root, then demos and tests. */
export function readingOrder(files) {
  const depth = (p) => p.split('/').length;
  const good = files.filter((f) => isReadable(f.path) && f.size > 0 && f.size <= MAX_SIZE);
  const configs = good.filter((f) => CONFIG.test(f.path)).sort((a, b) => depth(a.path) - depth(b.path)).slice(0, 80);
  const readme = good.find((f) => /^readme(\.[a-z]+)?$/i.test(f.path));
  const sources = good.filter((f) => languageOf(f.path)).sort((a, b) => isAside(a.path) - isAside(b.path) || depth(a.path) - depth(b.path) || a.path.localeCompare(b.path));
  return { setup: [...configs, ...(readme ? [readme] : [])].map((f) => f.path), sources: sources.map((f) => f.path) };
}

/** Fetches files a few at a time. onFile gets each one as it lands. Returns the paths that failed. */
export async function readFiles(repo, paths, { signal, onFile, fetcher = fetch, atOnce = 14 }) {
  const failed = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(atOnce, paths.length) }, async () => {
    while (next < paths.length) {
      const path = paths[next];
      next += 1;
      try {
        const response = await fetcher(rawUrl(repo, path), { signal });
        if (!response.ok) throw new Error(String(response.status));
        onFile(path, (await response.text()).replace(/\r\n?/g, '\n'));
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        failed.push(path);
        onFile(path, null);
      }
    }
  }));
  return failed;
}
export const isConfig = (path) => CONFIG.test(path) || basename(path) === 'go.mod';
