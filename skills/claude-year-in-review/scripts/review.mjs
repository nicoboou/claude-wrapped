#!/usr/bin/env node
// Command line entry point: reads local Claude Code history and writes one PNG poster.
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { collect } from './history.mjs';
import { demoStats } from './demo.mjs';
import { checkOutput, findBrowser, render } from './render.mjs';

const HELP = `Claude Code Year in Review

Usage: npx github:nicoboou/claude-year-in-review [options]
       node skills/claude-year-in-review/scripts/review.mjs [options]

  --year YYYY          Calendar year (default: this year, Jan 1 to today)
  --output FILE.png    Output file (default: ./claude-year-in-review-YYYY.png)
  --claude-home DIR    Claude config folder (default: CLAUDE_CONFIG_DIR or ~/.claude)
  --browser PATH       Chrome, Edge, Brave or Chromium executable
  --json               Also print the aggregate statistics as JSON
  --demo               Render the poster with fictional numbers
  -h, --help           Show this help

The poster holds only aggregate numbers. Prompts, paths and project names stay on your machine.`;

async function main() {
  const { values } = parseArgs({ options: {
    year: { type: 'string' }, output: { type: 'string' }, 'claude-home': { type: 'string' },
    browser: { type: 'string' }, json: { type: 'boolean' }, demo: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help) return console.log(HELP);

  const now = new Date();
  const year = Number(values.year ?? now.getFullYear());
  if (!Number.isInteger(year) || year < 2024 || year > now.getFullYear()) {
    throw new Error('Use --year with a year between 2024 and this year.');
  }
  const output = resolve(values.output || `claude-year-in-review-${year}${values.demo ? '-demo' : ''}.png`);
  checkOutput(output);
  const browser = findBrowser(values.browser);

  let stats;
  if (values.demo) {
    stats = demoStats(year);
  } else {
    const home = resolve(values['claude-home'] || process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'));
    const result = await collect(home, year, {
      now: now.getTime(),
      onProgress: (i, n) => { if (process.stderr.isTTY) process.stderr.write(`\rReading transcripts ${i}/${n}`); },
    });
    if (process.stderr.isTTY) process.stderr.write('\n');
    for (const warning of result.warnings) console.warn('Warning: ' + warning);
    stats = result.stats;
    if (!stats.prompts && !stats.totalTokens) {
      throw new Error(`No Claude Code activity found for ${year} in ${home}. Use --claude-home if your history is elsewhere.`);
    }
  }
  if (values.json) console.log(JSON.stringify({ ...stats, through: stats.through.toISOString() }, null, 2));
  await render(stats, output, browser);
  console.log(`${stats.prompts.toLocaleString('en-US')} prompts · ${stats.totalTokens.toLocaleString('en-US')} tokens · ${stats.days} active days`);
  console.log(output);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
