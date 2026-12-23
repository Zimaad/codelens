const LANGUAGES = {
  js: ['JavaScript', 'js jsx mjs cjs'],
  ts: ['TypeScript', 'ts tsx mts cts'],
  vue: ['Vue', 'vue'],
  svelte: ['Svelte', 'svelte'],
  astro: ['Astro', 'astro'],
  py: ['Python', 'py pyi'],
  go: ['Go', 'go'],
  rs: ['Rust', 'rs'],
  java: ['Java', 'java'],
  kt: ['Kotlin', 'kt kts'],
  c: ['C and C++', 'c h cc cpp cxx hpp hh'],
  rb: ['Ruby', 'rb'],
  php: ['PHP', 'php'],
  cs: ['C#', 'cs'],
  swift: ['Swift', 'swift'],
  css: ['CSS', 'css scss sass less'],
};
const TEXT = 'html htm md mdx txt rst json jsonc yml yaml toml ini cfg conf xml sql graphql gql sh bash ps1 bat dockerfile makefile prisma proto lua r dart ex exs erl hs scala clj zig nim mod';

const byExtension = new Map();
for (const [id, [, extensions]] of Object.entries(LANGUAGES)) for (const e of extensions.split(' ')) byExtension.set(e, id);
const textExtensions = new Set(TEXT.split(' '));

export const languageName = (id) => LANGUAGES[id]?.[0] ?? 'Other';
/**
 * Languages where files use each other without an import. Those links come from names:
 * within one folder for Go, Java and Kotlin, and across the repository for C# and Swift.
 */
export const BY_NAME = { go: 'folder', java: 'folder', kt: 'folder', cs: 'repo', swift: 'repo' };
export const isScript = (id) => ['js', 'ts', 'vue', 'svelte', 'astro'].includes(id);

export const basename = (path) => path.slice(path.lastIndexOf('/') + 1);
export const dirname = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
export const extension = (path) => {
  const name = basename(path).toLowerCase();
  return name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : name;
};
export const languageOf = (path) => byExtension.get(extension(path)) ?? null;

const SKIP = /(^|\/)(node_modules|vendor|third_party|dist|build|out|\.next|coverage|__snapshots__|\.git|\.yarn)\/|\.min\.(js|css)$|\.(bundle|generated)\.|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|composer\.lock|Cargo\.lock|poetry\.lock|uv\.lock|go\.sum|bun\.lockb?)$|\.lock$/i;
/** Generated, vendored and lock files would drown out the code people wrote. */
export const isSkipped = (path) => SKIP.test(path);
export const isReadable = (path) => !isSkipped(path) && (languageOf(path) !== null || textExtensions.has(extension(path)));
export const isTest = (path) => /(^|\/)(tests?|__tests__|spec|specs|e2e|testdata|fixtures)\/|[._-](test|spec)\.[a-z]+$|(^|\/)\w+Test\/|(^|\/)test_[^/]+\.py$|_test\.(go|py|rb)$/i.test(path);
/** Demos and docs matter less than the thing itself when choosing what to read first. */
export const isAside = (path) => isTest(path) || /(^|\/)(examples?|demos?|[\w-]*docs?|website|benchmarks?|bench|samples?|playground|stories)\//i.test(path);
