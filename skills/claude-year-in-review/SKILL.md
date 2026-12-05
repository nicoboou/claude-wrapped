---
name: claude-year-in-review
description: Generate a shareable "Claude Code Year in Review" PNG poster (tokens, prompts, streaks, code shipped, top tools, busiest hour) from the user's local Claude Code history in ~/.claude. Use when the user asks for their Claude Code wrapped, year in review, annual recap, usage stats poster or yearly summary.
allowed-tools: Bash(node:*), Bash(npx:*), Bash(git clone:*), Read
---

# Claude Code Year in Review

Make one 1080 × 1920 PNG from the local Claude Code history of this computer. All reading happens locally. The poster shows only aggregate numbers.

## Steps

1. **Choose the year.** Use the year the user asks for. If they do not say, use the current year (January 1 to today, local time).
2. **Choose the output path.** Write into the user's current working directory, not into a temporary clone: `<cwd>/claude-year-in-review-YYYY.png`. If that file exists, add a suffix such as `-2`.
3. **Find the script.** It is `scripts/review.mjs`, next to this `SKILL.md`. If this skill is not on disk (for example, the user pasted the GitHub link), clone the repository to a temporary folder first:

   ```sh
   git clone --depth 1 https://github.com/nicoboou/claude-year-in-review.git "${TMPDIR:-/tmp}/claude-year-in-review"
   ```

4. **Run it** with Node.js 18 or later:

   ```sh
   node <skill-dir>/scripts/review.mjs --output "<absolute-output-path>" [--year YYYY]
   ```

   - The script reads `CLAUDE_CONFIG_DIR` or `~/.claude`. Use `--claude-home DIR` if the user names another folder.
   - It finds Chrome, Edge, Brave, Chromium or a Playwright Chromium on its own. If it cannot, ask the user for the browser path and pass `--browser PATH`.
   - A large history can take a minute. Let it finish.
5. **Show the result.** Open the PNG with the Read tool so the user sees it, and give the file path. Summarize the headline numbers in the user's language.
6. **Explain warnings.** If the script prints a warning, explain it in one sentence. The most common one: Claude Code deletes transcripts older than `cleanupPeriodDays` (30 days by default), so older months can be missing. Suggest adding `"cleanupPeriodDays": 3650` to `~/.claude/settings.json` for next year.

## Rules

- Never print, quote or upload prompt text, file paths or project names from the history.
- Do not present token counts as a bill. They are local counts and can differ from billing.
- If no history is found, say which folder was read and ask where the user's Claude Code history is.
- `--demo` renders fictional numbers. Use it only for examples, never as the user's recap.
