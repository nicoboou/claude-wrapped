<div align="center">

# Claude Code · Year in Review

**How many tokens did you and Claude go through this year?**
**What time of day do you prompt the most? How much code did you ship together?**

Turn your local Claude Code history into one shareable 1080 × 1920 poster.
One prompt. No install. Nothing leaves your machine.

[![Tests](https://github.com/nicoboou/claude-year-in-review/actions/workflows/test.yml/badge.svg)](https://github.com/nicoboou/claude-year-in-review/actions/workflows/test.yml)
![Node ≥ 18](https://img.shields.io/badge/node-%E2%89%A518-3c873a)
![Zero dependencies](https://img.shields.io/badge/dependencies-0-e07b55)
[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

<img src="docs/preview.png" width="420" alt="Example poster: 1.5B tokens, 4,074 prompts, 1,284 sessions, 231 active days, a 37-day streak, 318K lines added, top tools and a 24-hour activity chart">

<sub><i>Example made with fictional numbers.</i></sub>

</div>

---

## ⚡ One prompt

Open **Claude Code** on the computer you use every day and paste this:

```text
Use https://github.com/nicoboou/claude-year-in-review to generate my Claude Code Year in Review from my local history and show me the PNG.
```

<details>
<summary>🇫🇷 En français</summary>

```text
Utilise https://github.com/nicoboou/claude-year-in-review pour générer mon bilan Claude Code de l'année à partir de mon historique local et montre-moi le PNG.
```

</details>

Claude clones the repository to a temporary folder, reads the [skill](skills/claude-year-in-review/SKILL.md), runs the generator and shows you the poster. The PNG goes into your current folder as `claude-year-in-review-YYYY.png`.

Want another year? Add *"for 2025"* to the prompt.

## 🖥️ Or one command

No Claude session needed. You need Node.js 18+ and Chrome, Edge, Brave or Chromium.

```sh
npx github:nicoboou/claude-year-in-review
```

Or from a clone:

```sh
git clone --depth 1 https://github.com/nicoboou/claude-year-in-review.git
cd claude-year-in-review
npm run review
```

| Option | What it does |
| --- | --- |
| `--year YYYY` | Choose a calendar year. Default: this year, from January 1 to today. |
| `--output FILE.png` | Choose the output file. The tool never overwrites a file. |
| `--claude-home DIR` | Read another Claude folder. Default: `CLAUDE_CONFIG_DIR` or `~/.claude`. |
| `--browser PATH` | Use a specific Chromium executable. |
| `--json` | Also print the aggregate numbers as JSON. |
| `--demo` | Render the poster with fictional numbers. |

## 🔌 Keep it as a skill

Install it once as a Claude Code plugin, then ask for your recap from any project:

```text
/plugin marketplace add nicoboou/claude-year-in-review
/plugin install claude-year-in-review@claude-year-in-review
```

Then just say: *"Generate my Claude Code year in review."*

## 📊 What is on the poster

| Section | How it is counted |
| --- | --- |
| **Tokens** | Input + cache writes + cache reads + output, for each unique API response. Claude Code writes one line per content block and copies history when you resume a session; the tool removes these duplicates by message ID. Sub-agent transcripts count. |
| **Prompts** | Messages you typed. Slash commands, command output, tool results, system and sub-agent messages do not count. |
| **Sessions · Projects** | Distinct sessions and working folders with at least one prompt this year. Only the count is kept. |
| **Active days · Streak** | Local calendar days with a prompt, and the longest run of consecutive days. |
| **Favorite model** | The model behind the most responses. |
| **Code shipped** | Lines added and removed by Claude's successful `Edit`, `MultiEdit` and `Write` calls, by language. Lock files, `node_modules`, `dist`, minified files and the like are excluded. Your manual edits and shell writes are not in the transcripts. |
| **Toolbox** | Claude's most used tools. All MCP tools are grouped as *MCP tools* so no server name appears. |
| **Busiest hour** | Your prompts by local hour, in your time zone. |

## 🔒 Privacy

- The generator reads `~/.claude/projects/**/*.jsonl` and `~/.claude/history.jsonl` **on your computer only**. It makes no network request.
- The poster contains **aggregate numbers only**: no prompt text, no file path, no project name, no MCP server name, no account detail. A test checks this.
- The PNG is rendered by your local browser in a temporary profile, which is deleted afterwards.
- Token counts are local counts. They can differ from your bill or your plan usage.

## ⚠️ Missing months?

Claude Code deletes transcripts older than `cleanupPeriodDays` — **30 days by default**. If your poster looks too small, that is the reason. When the transcripts hold fewer prompts than `~/.claude/history.jsonl`, the activity sections use that file instead, and the tool prints a warning.

To keep a full year next time, add this to `~/.claude/settings.json`:

```json
{ "cleanupPeriodDays": 3650 }
```

## 🧪 Development

```sh
npm test        # synthetic histories + PNG export (skipped without a Chromium)
npm run demo    # render the poster with fictional numbers
```

```
.claude-plugin/          plugin + marketplace manifests
skills/claude-year-in-review/
├── SKILL.md             instructions Claude follows
├── scripts/
│   ├── review.mjs       CLI entry point
│   ├── history.mjs      transcript reader → aggregate stats
│   ├── languages.mjs    file extension → language, generated-file filter
│   ├── render.mjs       HTML template → PNG with headless Chromium
│   └── demo.mjs         fictional stats for the preview
└── assets/              poster template + fonts (SIL OFL)
test/                    node:test suites
```

Zero dependencies: only built-in Node.js modules.

## Credits

Inspired by [anisayari/codex-year-in-review](https://github.com/anisayari/codex-year-in-review), the same idea for OpenAI Codex. This version is a new implementation for Claude Code.
Fonts: [DM Sans](skills/claude-year-in-review/assets/OFL-DM-Sans.txt) and [Space Mono](skills/claude-year-in-review/assets/OFL-Space-Mono.txt), SIL Open Font License 1.1.

This is an independent community project. It is not affiliated with or endorsed by Anthropic. Claude and Claude Code are trademarks of Anthropic.
