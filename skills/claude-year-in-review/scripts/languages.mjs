// Maps a file name to a display language and filters generated or vendored files.
const BY_EXTENSION = {
  ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', cts: 'TypeScript',
  js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript',
  py: 'Python', pyi: 'Python', ipynb: 'Python', rb: 'Ruby', go: 'Go', rs: 'Rust',
  java: 'Java', kt: 'Kotlin', kts: 'Kotlin', scala: 'Scala', swift: 'Swift',
  c: 'C', h: 'C', cc: 'C++', cpp: 'C++', cxx: 'C++', hpp: 'C++', cs: 'C#', fs: 'F#',
  php: 'PHP', lua: 'Lua', dart: 'Dart', ex: 'Elixir', exs: 'Elixir', erl: 'Erlang',
  hs: 'Haskell', ml: 'OCaml', clj: 'Clojure', r: 'R', jl: 'Julia', zig: 'Zig', nim: 'Nim',
  sh: 'Shell', bash: 'Shell', zsh: 'Shell', fish: 'Shell', ps1: 'PowerShell',
  sql: 'SQL', html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'CSS', sass: 'CSS', less: 'CSS',
  vue: 'Vue', svelte: 'Svelte', astro: 'Astro', md: 'Markdown', mdx: 'Markdown',
  json: 'JSON', jsonc: 'JSON', yaml: 'YAML', yml: 'YAML', toml: 'TOML', xml: 'XML',
  tf: 'Terraform', hcl: 'Terraform', sol: 'Solidity', proto: 'Protobuf', graphql: 'GraphQL', gql: 'GraphQL',
};
const BY_NAME = { dockerfile: 'Dockerfile', makefile: 'Makefile', 'cmakelists.txt': 'CMake' };
const GENERATED = /(^|[\\/])(node_modules|vendor|dist|build|out|target|\.next|\.nuxt|coverage|__pycache__|\.venv|venv|site-packages)[\\/]|(\.min\.[a-z]+|\.map|\.lock|-lock\.json|-lock\.yaml|\.snap)$|(^|[\\/])(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|Cargo\.lock|go\.sum|composer\.lock|uv\.lock)$/i;

export function isGenerated(path) {
  return GENERATED.test(path);
}

export function languageOf(path) {
  const name = path.split(/[\\/]/).at(-1).toLowerCase();
  if (BY_NAME[name]) return BY_NAME[name];
  const dot = name.lastIndexOf('.');
  return dot > 0 ? BY_EXTENSION[name.slice(dot + 1)] ?? null : null;
}
