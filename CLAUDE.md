# Claude Code Year in Review

When the user asks for their recap, wrapped or year in review, follow the skill in
[skills/claude-year-in-review/SKILL.md](skills/claude-year-in-review/SKILL.md). Write the PNG into the
user's original working directory (not into this clone when it is a temporary checkout) and show it.

## Working on the code

- Node.js ≥ 18, built-in modules only. No dependencies.
- `npm test` runs the tests. The export test needs a local Chromium and skips without one.
- `npm run demo` renders the poster with fictional numbers. Use only fictional numbers in public examples.
- `scripts/history.mjs` must return aggregates only. Never put prompt text, paths or project names in `stats`.
