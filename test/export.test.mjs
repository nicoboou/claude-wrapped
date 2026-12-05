import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { findBrowser, poster, WIDTH, HEIGHT } from '../skills/claude-year-in-review/scripts/render.mjs';
import { demoStats } from '../skills/claude-year-in-review/scripts/demo.mjs';

const cli = fileURLToPath(new URL('../skills/claude-year-in-review/scripts/review.mjs', import.meta.url));
let browser = null;
try { browser = findBrowser(); } catch { /* no local Chromium */ }

test('poster HTML has every field filled', async () => {
  const html = await poster(demoStats(2025));
  assert.doesNotMatch(html, /\{\{\w+\}\}/);
  assert.match(html, /1\.5B/);
  assert.equal((html.match(/data-hour=/g) ?? []).length, 24);
});

test('CLI renders a complete PNG', { skip: !browser && 'no Chromium found' }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'cyr-export-'));
  try {
    const output = join(dir, 'poster.png');
    const { stdout } = await promisify(execFile)(process.execPath, [cli, '--demo', '--year', '2025', '--output', output], { timeout: 120000 });
    assert.match(stdout, /poster\.png/);
    const png = await readFile(output);
    assert.equal(png.readUInt32BE(16), WIDTH);
    assert.equal(png.readUInt32BE(20), HEIGHT);
    await assert.rejects(promisify(execFile)(process.execPath, [cli, '--demo', '--year', '2025', '--output', output]), /already exists/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
