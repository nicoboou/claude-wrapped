import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { collect, longestStreak, dayKey, modelName, toolName } from '../skills/claude-year-in-review/scripts/history.mjs';
import { compact, histogram } from '../skills/claude-year-in-review/scripts/render.mjs';
import { languageOf, isGenerated } from '../skills/claude-year-in-review/scripts/languages.mjs';

const roots = [];
after(() => Promise.all(roots.map(dir => rm(dir, { recursive: true, force: true }))));

const at = (month, day, hour, minute = 0) => new Date(2025, month - 1, day, hour, minute).toISOString();
const jsonl = records => records.map(r => JSON.stringify(r)).join('\n') + '\n';
const SECRET = 'TOP-SECRET-PROJECT';

function prompt(uuid, time, text, extra = {}) {
  return { type: 'user', uuid, timestamp: time, sessionId: 's1', cwd: `/home/me/${SECRET}`, userType: 'external', isSidechain: false,
    message: { role: 'user', content: text }, ...extra };
}
function reply(id, time, block, usage = { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 50 }) {
  return { type: 'assistant', uuid: id + Math.random(), requestId: 'req_' + id, timestamp: time, sessionId: 's1',
    message: { id, model: 'claude-opus-4-5-20251101', role: 'assistant', content: [block], usage } };
}
function toolResult(id, time, result) {
  return { type: 'user', uuid: 'r-' + id, timestamp: time, sessionId: 's1', toolUseResult: result,
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } };
}

async function profile(files, history) {
  const home = await mkdtemp(join(tmpdir(), 'cyr-test-'));
  roots.push(home);
  for (const [name, records] of Object.entries(files)) {
    const path = join(home, 'projects', name);
    await mkdir(join(path, '..'), { recursive: true });
    await writeFile(path, jsonl(records));
  }
  if (history) await writeFile(join(home, 'history.jsonl'), jsonl(history));
  return home;
}

const session = [
  prompt('p1', at(3, 3, 9, 15), `Fix the login bug in ${SECRET}`),
  reply('msg_1', at(3, 3, 9, 16), { type: 'thinking', thinking: '...' }),
  reply('msg_1', at(3, 3, 9, 16), { type: 'tool_use', id: 'tu_1', name: 'Edit', input: {} }),
  toolResult('tu_1', at(3, 3, 9, 17), { filePath: `/home/me/${SECRET}/src/app.ts`, structuredPatch: [{ lines: [' a', '-b', '+c', '+d'] }] }),
  reply('msg_2', at(3, 3, 9, 18), { type: 'tool_use', id: 'tu_2', name: 'Write', input: {} }),
  toolResult('tu_2', at(3, 3, 9, 18), { type: 'create', filePath: '/x/new.py', content: 'a\nb\nc\n', structuredPatch: [] }),
  reply('msg_3', at(3, 3, 9, 19), { type: 'tool_use', id: 'tu_3', name: 'Write', input: {} }),
  toolResult('tu_3', at(3, 3, 9, 19), { type: 'create', filePath: '/x/node_modules/lib/index.js', content: 'x\n'.repeat(500) }),
  reply('msg_4', at(3, 3, 9, 20), { type: 'tool_use', id: 'tu_4', name: 'mcp__private_server__query', input: {} }),
  prompt('p2', at(3, 4, 22, 5), [{ type: 'text', text: 'and now the tests' }]),
  prompt('n1', at(3, 4, 22, 6), '<command-name>/clear</command-name>'),
  prompt('n2', at(3, 4, 22, 6), 'Caveat: local command output'),
  prompt('n3', at(3, 4, 22, 7), 'meta', { isMeta: true }),
  prompt('n4', at(3, 4, 22, 7), 'sidechain', { isSidechain: true }),
  prompt('old', new Date(2024, 11, 31, 23, 0).toISOString(), 'last year'),
];

test('reads tokens, prompts, edits and tools without leaking private text', async () => {
  // The resumed file repeats the first records: they must not count twice.
  const home = await profile({ 'proj-a/one.jsonl': session, 'proj-a/two.jsonl': session.slice(0, 4), 'proj-a/broken.jsonl': ['not json'] });
  const { stats, warnings } = await collect(home, 2025, { now: new Date(2026, 0, 1).getTime() });
  assert.equal(stats.prompts, 2);
  assert.equal(stats.responses, 4);
  assert.deepEqual(stats.tokens, { input: 40, write: 400, read: 4000, output: 200 });
  assert.equal(stats.totalTokens, 4640);
  assert.equal(stats.hours[9], 1);
  assert.equal(stats.hours[22], 1);
  assert.equal(stats.days, 2);
  assert.equal(stats.streak, 2);
  assert.equal(stats.added, 5);
  assert.equal(stats.removed, 1);
  assert.equal(stats.topLanguage, 'Python');
  assert.deepEqual(stats.tools, [['Write', 2], ['Edit', 1], ['MCP tools', 1]]);
  assert.equal(stats.model, 'Opus 4.5');
  assert.equal(stats.projects, 1);
  assert.equal(stats.sessions, 1);
  assert.deepEqual(warnings, []);
  const serialized = JSON.stringify(stats);
  for (const secret of [SECRET, 'login bug', 'private_server', '/home/me']) assert.ok(!serialized.includes(secret), secret);
});

test('counts sub-agent transcripts for tokens but not as prompts', async () => {
  const sub = [{ ...prompt('sp', at(5, 1, 10), 'delegated task'), isSidechain: true }, reply('msg_sub', at(5, 1, 10), { type: 'text', text: 'done' })];
  const home = await profile({ 'p/s1.jsonl': [prompt('p', at(5, 1, 10), 'go')], 'p/s1/subagents/agent-1.jsonl': sub });
  const { stats } = await collect(home, 2025, { now: new Date(2026, 0, 1).getTime() });
  assert.equal(stats.prompts, 1);
  assert.equal(stats.totalTokens, 1160);
});

test('uses history.jsonl when transcripts were cleaned up', async () => {
  const history = [
    { display: 'first', timestamp: new Date(2025, 0, 2, 8).getTime(), project: '/a' },
    { display: 'second', timestamp: new Date(2025, 0, 3, 8).getTime(), project: '/b' },
    { display: '/model', timestamp: new Date(2025, 0, 3, 9).getTime(), project: '/b' },
  ];
  const home = await profile({ 'p/s.jsonl': [prompt('p', at(6, 1, 14), 'hi')] }, history);
  const { stats, warnings } = await collect(home, 2025, { now: new Date(2026, 0, 1).getTime() });
  assert.equal(stats.prompts, 2);
  assert.equal(stats.activitySource, 'history');
  assert.equal(stats.hours[8], 2);
  assert.equal(warnings.length, 1);
});

test('reports a missing profile', async () => {
  const home = await mkdtemp(join(tmpdir(), 'cyr-empty-'));
  roots.push(home);
  const { stats, warnings } = await collect(home, 2025);
  assert.equal(stats.prompts, 0);
  assert.match(warnings[0], /No transcripts/);
});

test('helpers', () => {
  assert.equal(modelName('claude-opus-4-5-20251101'), 'Opus 4.5');
  assert.equal(modelName('claude-sonnet-4-20250514'), 'Sonnet 4');
  assert.equal(modelName('claude-3-5-sonnet-20241022'), 'Sonnet 3.5');
  assert.equal(modelName('claude-haiku-5-5'), 'Haiku 5.5');
  assert.equal(modelName('gpt-4'), null);
  assert.equal(toolName('mcp__github__create_issue'), 'MCP tools');
  assert.equal(toolName('Task'), 'Subagents');
  const days = [new Date(2025, 1, 27), new Date(2025, 1, 28), new Date(2025, 2, 1), new Date(2025, 2, 3)].map(dayKey);
  assert.equal(longestStreak(new Set(days)), 3);
  assert.equal(compact(9999), '9,999');
  assert.equal(compact(1_534_795_087), '1.5B');
  assert.equal(compact(999_960), '1M');
  assert.equal(languageOf('/a/Dockerfile'), 'Dockerfile');
  assert.equal(languageOf('/a/b.tsx'), 'TypeScript');
  assert.equal(languageOf('/a/README'), null);
  assert.ok(isGenerated('/a/pnpm-lock.yaml'));
  assert.ok(isGenerated('/a/dist/x.js'));
  assert.ok(!isGenerated('/a/src/distance.js'));
  const svg = histogram([...Array(23).fill(0), 5]);
  assert.equal((svg.match(/<rect/g) ?? []).length, 24);
  assert.throws(() => histogram([1, 2]));
});
