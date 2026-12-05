// Reads local Claude Code transcripts and returns aggregate statistics only.
// No prompt text, file path, project name or account detail leaves this module.
import { createReadStream, existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { languageOf, isGenerated } from './languages.mjs';

const NOISE = /^(<command-|<local-command|<bash-|<user-memory-input|<system-reminder|<task-notification|Caveat:|\[Request interrupted)/;

async function* walk(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.isFile() && entry.name.endsWith('.jsonl')) yield path;
  }
}

async function* lines(file) {
  const rl = createInterface({ input: createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line || line[0] !== '{') continue;
    try { yield JSON.parse(line); } catch { /* a partial line from a live session */ }
  }
}

export function dayKey(date) {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function longestStreak(days) {
  const sorted = [...days].sort((a, b) => a - b);
  let best = 0, run = 0, previous = null;
  for (const key of sorted) {
    const date = new Date(Math.floor(key / 10000), Math.floor(key / 100) % 100 - 1, key % 100);
    if (previous) {
      const next = new Date(previous); next.setDate(next.getDate() + 1);
      run = dayKey(next) === key ? run + 1 : 1;
    } else run = 1;
    best = Math.max(best, run);
    previous = date;
  }
  return best;
}

export function modelName(id) {
  const family = /(opus|sonnet|haiku|fable)/i.exec(id)?.[1];
  if (!family) return null;
  const numbers = id.replace(/\d{8}/g, '').match(/(?<=[-.])\d{1,2}(?=[-.]|$)/g) ?? [];
  return family[0].toUpperCase() + family.slice(1).toLowerCase() + (numbers.length ? ' ' + numbers.slice(0, 2).join('.') : '');
}

export function toolName(name) {
  if (name.startsWith('mcp__')) return 'MCP tools';
  if (name === 'Task' || name === 'Agent') return 'Subagents';
  return name;
}

function promptText(record) {
  if (record.type !== 'user' || record.isSidechain || record.isMeta || record.isCompactSummary) return null;
  if (record.userType && record.userType !== 'external') return null;
  const content = record.message?.content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content) || content.some(block => block?.type === 'tool_result')) return null;
  const text = content.filter(block => block?.type === 'text').map(block => block.text).join('\n');
  return text || (content.some(block => block?.type === 'image') ? '[image]' : null);
}

function countPatch(result, add) {
  const file = result.filePath;
  if (typeof file !== 'string' || isGenerated(file)) return;
  const language = languageOf(file);
  if (!language) return;
  let added = 0, removed = 0;
  if (Array.isArray(result.structuredPatch) && result.structuredPatch.length) {
    for (const hunk of result.structuredPatch) {
      for (const line of hunk?.lines ?? []) {
        if (line.startsWith('+')) added++;
        else if (line.startsWith('-')) removed++;
      }
    }
  } else if (result.type === 'create' && typeof result.content === 'string') {
    added = result.content.split('\n').length - (result.content.endsWith('\n') ? 1 : 0);
  }
  if (added || removed) add(language, added, removed);
}

export async function collect(home, year, { now = Date.now(), onProgress } = {}) {
  const start = new Date(year, 0, 1).getTime();
  const end = Math.min(new Date(year + 1, 0, 1).getTime(), now);
  const inYear = ts => { const t = Date.parse(ts); return t >= start && t < end ? t : null; };
  const warnings = [];

  const responses = new Map();     // message id -> usage
  const prompts = new Map();       // record uuid -> time
  const tools = new Map(), toolSeen = new Set();
  const edits = new Set(), languages = new Map();
  const sessions = new Set(), projects = new Set();
  let added = 0, removed = 0, broken = 0;

  const projectsDir = join(home, 'projects');
  if (!existsSync(projectsDir)) warnings.push(`No transcripts found in ${projectsDir}.`);
  const files = [];
  for await (const file of walk(projectsDir)) files.push(file);

  for (const [index, file] of files.entries()) {
    onProgress?.(index + 1, files.length);
    try {
      for await (const record of lines(file)) {
        const time = record.timestamp ? inYear(record.timestamp) : null;
        if (time === null) continue;
        const message = record.message;
        if (record.type === 'assistant' && message?.usage) {
          const key = (message.id ?? record.uuid) + ':' + (record.requestId ?? '');
          const u = message.usage, previous = responses.get(key);
          const usage = {
            input: u.input_tokens ?? 0, write: u.cache_creation_input_tokens ?? 0,
            read: u.cache_read_input_tokens ?? 0, output: u.output_tokens ?? 0,
            model: message.model,
          };
          if (previous) for (const field of ['input', 'write', 'read', 'output']) usage[field] = Math.max(usage[field], previous[field]);
          responses.set(key, usage);
          for (const block of Array.isArray(message.content) ? message.content : []) {
            if (block?.type !== 'tool_use' || !block.name || toolSeen.has(block.id)) continue;
            toolSeen.add(block.id);
            const name = toolName(block.name);
            tools.set(name, (tools.get(name) ?? 0) + 1);
          }
        }
        if (record.type === 'user' && record.toolUseResult && typeof record.toolUseResult === 'object') {
          const id = message?.content?.[0]?.tool_use_id ?? record.uuid;
          if (!edits.has(id)) {
            edits.add(id);
            countPatch(record.toolUseResult, (language, a, r) => {
              added += a; removed += r;
              languages.set(language, (languages.get(language) ?? 0) + a);
            });
          }
        }
        const text = promptText(record);
        if (text !== null && !NOISE.test(text.trimStart()) && record.uuid && !prompts.has(record.uuid)) {
          prompts.set(record.uuid, time);
          if (record.sessionId) sessions.add(record.sessionId);
          if (record.cwd) projects.add(record.cwd);
        }
      }
    } catch {
      broken++;
    }
  }
  if (broken) warnings.push(`${broken} transcript file(s) could not be read and were skipped.`);

  // ~/.claude/history.jsonl keeps the prompt log longer than the transcripts in some setups.
  const typed = [];
  const historyFile = join(home, 'history.jsonl');
  if (existsSync(historyFile)) {
    for await (const entry of lines(historyFile)) {
      const t = typeof entry.timestamp === 'number' ? entry.timestamp : Date.parse(entry.timestamp);
      if (!(t >= start && t < end) || typeof entry.display !== 'string' || entry.display.startsWith('/')) continue;
      typed.push(t);
      if (entry.project) projects.add(entry.project);
    }
  }
  let times = [...prompts.values()], activitySource = 'transcripts';
  if (typed.length > times.length) {
    times = typed; activitySource = 'history';
    warnings.push('Transcripts hold fewer prompts than ~/.claude/history.jsonl. The activity sections use the prompt history.');
  }

  const hours = Array(24).fill(0), days = new Set();
  for (const t of times) {
    const date = new Date(t);
    hours[date.getHours()]++;
    days.add(dayKey(date));
  }
  const tokens = { input: 0, write: 0, read: 0, output: 0 };
  const models = new Map();
  for (const usage of responses.values()) {
    for (const field of Object.keys(tokens)) tokens[field] += usage[field];
    const name = usage.model && usage.model !== '<synthetic>' ? modelName(usage.model) : null;
    if (name) models.set(name, (models.get(name) ?? 0) + 1);
  }
  const rank = map => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const peak = hours.indexOf(Math.max(...hours));
  const topLanguage = rank(languages)[0];

  return {
    warnings,
    stats: {
      year, through: new Date(end - 1), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time',
      tokens, totalTokens: tokens.input + tokens.write + tokens.read + tokens.output, responses: responses.size,
      prompts: times.length, activitySource, hours, peak, days: days.size, streak: longestStreak(days),
      sessions: sessions.size, projects: projects.size,
      added, removed,
      topLanguage: topLanguage?.[0] ?? null, share: topLanguage && added ? topLanguage[1] / added : 0,
      tools: rank(tools).slice(0, 4), toolCalls: [...tools.values()].reduce((a, b) => a + b, 0),
      model: rank(models)[0]?.[0] ?? null,
    },
  };
}
