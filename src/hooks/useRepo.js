import { useCallback, useEffect, useRef, useState } from 'react';
import { loadTree, rawUrl, readFiles, readingOrder } from '../lib/github';
import { buildGraph, readConfigs } from '../lib/graph';
import { parseFile } from '../lib/parse';

const FIRST = 400, MORE = 600;
/** Repositories opened in this tab, so going back to one is instant and costs no GitHub requests. */
const opened = new Map();

const remember = (repo) => {
  try {
    const key = 'codelens:recent', name = `${repo.owner}/${repo.repo}`;
    const recent = JSON.parse(localStorage.getItem(key) ?? '[]').filter((r) => r !== name);
    localStorage.setItem(key, JSON.stringify([name, ...recent].slice(0, 5)));
  } catch { /* Private browsing: recents are only a convenience. */ }
};

/**
 * Loads a repository. Stages: "listing" (asking GitHub for the file list),
 * "reading" (downloading source), "ready" and "error".
 */
export function useRepo(owner, name, ref) {
  const key = `${owner}/${name}@${ref}`.toLowerCase();
  const [state, setState] = useState(() => opened.get(key) ?? { stage: 'listing', files: new Map(), sources: new Map(), done: 0, total: 0, limit: 0, order: null, repo: null, graph: null, error: null, failed: 0 });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(state);
  const controller = useRef(null);

  const commit = useCallback((patch) => {
    latest.current = { ...latest.current, ...patch };
    setState(latest.current);
  }, []);

  const read = useCallback(async (signal, limit) => {
    const { repo, order, sources, files } = latest.current;
    const wanted = [...new Set([...order.setup, ...order.sources.slice(0, limit)])].filter((p) => !sources.has(p));
    let done = 0, painted = 0;
    commit({ stage: 'reading', done: 0, total: wanted.length });
    const failed = await readFiles(repo, wanted, {
      signal,
      onFile: (path, text) => {
        done += 1;
        if (text !== null) {
          sources.set(path, text);
          files.set(path, parseFile(path, text));
        }
        // Redraw a few times a second, not once per file.
        if (performance.now() - painted > 120 && !signal.aborted) {
          painted = performance.now();
          commit({ done });
        }
      },
    });
    if (signal.aborted) return;
    if (wanted.length && failed.length === wanted.length) throw new Error('None of the files could be downloaded. Check your connection and try again.');
    const graph = buildGraph(repo.files.map((f) => f.path), files, readConfigs(sources), repo.repo);
    commit({ stage: 'ready', graph, limit, failed: failed.length, done, sources: new Map(sources), files: new Map(files) });
    opened.set(key, latest.current);
  }, [commit, key]);

  useEffect(() => {
    if (latest.current.stage === 'ready') return undefined;
    const abort = new AbortController();
    controller.current = abort;
    (async () => {
      try {
        commit({ stage: 'listing', error: null, sources: new Map(), files: new Map() });
        const repo = await loadTree({ owner, repo: name, ref }, { signal: abort.signal });
        if (abort.signal.aborted) return;
        remember(repo);
        commit({ repo, order: readingOrder(repo.files) });
        await read(abort.signal, FIRST);
      } catch (error) {
        if (error.name !== 'AbortError' && !abort.signal.aborted) commit({ stage: 'error', error });
      }
    })();
    return () => abort.abort();
  }, [owner, name, ref, attempt, commit, read]);

  const readMore = useCallback(async () => {
    const abort = new AbortController();
    controller.current = abort;
    try {
      await read(abort.signal, latest.current.limit + MORE);
    } catch (error) {
      if (error.name !== 'AbortError') commit({ stage: 'ready' });
    }
  }, [read, commit]);
  useEffect(() => () => controller.current?.abort(), []);

  /** Text of a file that was not part of the first read, such as a config or a document. */
  const fetchFile = useCallback(async (path) => {
    const { sources, files, repo } = latest.current;
    if (sources.has(path)) return sources.get(path);
    const response = await fetch(rawUrl(repo, path));
    if (!response.ok) throw new Error('This file could not be downloaded.');
    const text = (await response.text()).replace(/\r\n?/g, '\n');
    sources.set(path, text);
    files.set(path, parseFile(path, text));
    return text;
  }, []);

  return { ...state, retry: () => setAttempt((n) => n + 1), readMore, fetchFile };
}
