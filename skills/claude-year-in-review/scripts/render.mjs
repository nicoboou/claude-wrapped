// Fills the poster template and exports it to PNG with a local headless Chromium.
import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

export const WIDTH = 1080, HEIGHT = 1920;

const full = n => n.toLocaleString('en-US');
const pad = n => String(n).padStart(2, '0');
const plural = (n, word) => word + (n === 1 ? '' : 's');

export function compact(n) {
  if (n < 10000) return full(n);
  const units = ['', 'K', 'M', 'B', 'T'];
  let power = Math.min(units.length - 1, Math.floor(Math.log10(n) / 3));
  let value = n / 1000 ** power;
  const digits = value >= 100 ? 0 : 1;
  if (Number(value.toFixed(digits)) >= 1000 && power < units.length - 1) { power++; value /= 1000; }
  return Number(value.toFixed(value >= 100 ? 0 : 1)) + units[power];
}

function escape(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function histogram(hours) {
  if (hours.length !== 24 || !hours.every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error('Expected 24 hourly counts.');
  const max = Math.max(...hours, 1);
  const w = 990 / 24, base = 230;
  const bars = hours.map((count, hour) => {
    const h = Math.max(count ? 4 : 2, 210 * count / max);
    const fill = count === max ? 'var(--accent)' : count ? 'var(--bar)' : 'var(--line)';
    const label = hour % 3 === 0 ? `<text x="${hour * w + w / 2}" y="268" text-anchor="middle">${pad(hour)}</text>` : '';
    return `<rect data-hour="${hour}" data-count="${count}" x="${hour * w + 4}" y="${base - h}" width="${w - 8}" height="${h}" rx="5" fill="${fill}"/>${label}`;
  });
  return `<svg viewBox="0 0 990 280" role="img" aria-label="Prompts by local hour">${bars.join('')}</svg>`;
}

// Deterministic generative art: rings of tokens, denser when the year was busier.
export function orbit(totalTokens, prompts) {
  const rings = 7, dots = [];
  const density = Math.min(1, Math.log10(Math.max(totalTokens, prompts * 1000, 10)) / 11);
  let seed = (totalTokens % 2147483647) || 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let ring = 0; ring < rings; ring++) {
    const r = 46 + ring * 34, count = Math.round((10 + ring * 9) * (0.45 + density));
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + ring * 0.37 + random() * 0.08;
      const size = 2.2 + random() * 4.5 * (1 - ring / rings);
      const hot = random() < 0.16 + density * 0.2;
      dots.push(`<circle cx="${(270 + Math.cos(angle) * r).toFixed(1)}" cy="${(270 + Math.sin(angle) * r).toFixed(1)}" r="${size.toFixed(1)}" fill="${hot ? 'var(--accent)' : 'var(--ink)'}" opacity="${(hot ? 0.95 : 0.18 + random() * 0.35).toFixed(2)}"/>`);
    }
  }
  return `<svg viewBox="0 0 540 540" aria-hidden="true"><circle cx="270" cy="270" r="26" fill="var(--accent)"/>${dots.join('')}</svg>`;
}

function zoneLabel(zone) {
  if (!zone || zone === 'UTC' || zone === 'local time') return zone || 'local time';
  return zone.split('/').at(-1).replaceAll('_', ' ') + ' time';
}

const asset = name => new URL('../assets/' + name, import.meta.url);

export async function poster(stats) {
  const { hours, peak, prompts, totalTokens, tokens, added, removed } = stats;
  if (hours.reduce((a, b) => a + b, 0) !== prompts) throw new Error('The hourly chart disagrees with the prompt count.');
  const [template, sans, mono] = await Promise.all([
    readFile(asset('poster.html'), 'utf8'),
    readFile(asset('dm-sans.woff2'), 'base64'), readFile(asset('space-mono.woff2'), 'base64'),
  ]);
  const end = stats.through.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const topTool = stats.tools[0]?.[1] ?? 1;
  const toolRows = stats.tools.length
    ? stats.tools.map(([name, count], i) => `<li><span class="name">${escape(name)}</span><span class="track"><i style="width:${(100 * count / topTool).toFixed(1)}%" class="${i ? '' : 'hot'}"></i></span><span class="count">${escape(compact(count))}</span></li>`).join('')
    : '<li class="empty">No tool calls recorded.</li>';
  const values = {
    year: stats.year, date: `Jan 1 – ${end}`,
    intro: totalTokens ? 'This year, Claude and you went through' : 'This year, you sent Claude',
    amount: compact(totalTokens || prompts),
    unit: totalTokens ? plural(totalTokens, 'token') : plural(prompts, 'prompt'),
    usage: totalTokens
      ? `${compact(tokens.output)} written by Claude · ${compact(tokens.read)} read from cache`
      : 'Token counts unavailable in local history.',
    prompts: compact(prompts), promptLabel: plural(prompts, 'prompt'),
    sessions: compact(stats.sessions), sessionLabel: plural(stats.sessions, 'session'),
    days: full(stats.days), dayLabel: 'active ' + plural(stats.days, 'day'),
    streak: full(stats.streak), streakLabel: `${plural(stats.streak, 'day')} longest streak`,
    projects: full(stats.projects), projectLabel: plural(stats.projects, 'project'),
    model: stats.model ?? '—', modelLabel: 'favorite model',
    codeHidden: added + removed ? '' : 'hidden', missingHidden: added + removed ? 'hidden' : '',
    added: compact(added), removedSigned: removed ? '−' + compact(removed) : '0',
    language: stats.topLanguage ?? '', share: (stats.share * 100).toFixed(0),
    toolCalls: compact(stats.toolCalls), toolLabel: plural(stats.toolCalls, 'tool call'),
    peak: peak === 0 ? 'Midnight' : peak === 12 ? 'Noon' : `${pad(peak)}:00`,
    peakLabel: `${full(hours[peak])} ${plural(hours[peak], 'prompt')} between ${pad(peak)}:00 and ${pad((peak + 1) % 24)}:00`,
    zone: zoneLabel(stats.timeZone),
  };
  const markup = { sans, mono, histogram: histogram(hours), orbit: orbit(totalTokens, prompts), toolRows };
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (Object.hasOwn(markup, key)) return markup[key];
    if (!Object.hasOwn(values, key)) throw new Error('Unknown poster field ' + key);
    return escape(values[key]);
  });
}

export function findBrowser(explicit) {
  if (explicit) {
    if (existsSync(explicit)) return resolve(explicit);
    throw new Error('The path given to --browser does not exist.');
  }
  const candidates = [process.env.CHROME_PATH, process.env.PUPPETEER_EXECUTABLE_PATH].filter(Boolean);
  if (process.platform === 'darwin') {
    for (const app of ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser', 'Arc']) {
      candidates.push(`/Applications/${app}.app/Contents/MacOS/${app}`, join(homedir(), `Applications/${app}.app/Contents/MacOS/${app}`));
    }
  } else if (process.platform === 'win32') {
    for (const root of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)) {
      candidates.push(join(root, 'Google/Chrome/Application/chrome.exe'), join(root, 'Microsoft/Edge/Application/msedge.exe'), join(root, 'BraveSoftware/Brave-Browser/Application/brave.exe'));
    }
  }
  for (const dir of (process.env.PATH ?? '').split(delimiter).filter(isAbsolute)) {
    for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser', 'chrome.exe', 'msedge.exe']) candidates.push(join(dir, name));
  }
  // Playwright browser caches, including the one used by many CI and cloud images.
  for (const root of [process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers', join(homedir(), '.cache/ms-playwright'), join(homedir(), 'Library/Caches/ms-playwright'), process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'ms-playwright')].filter(Boolean)) {
    let entries = [];
    try { entries = readdirSync(root).filter(name => name.startsWith('chromium-')).sort().reverse(); } catch { continue; }
    for (const entry of entries) {
      candidates.push(join(root, entry, 'chrome-linux64/chrome'), join(root, entry, 'chrome-linux/chrome'),
        join(root, entry, 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'), join(root, entry, 'chrome-win/chrome.exe'));
    }
  }
  const path = candidates.find(file => existsSync(file));
  if (!path) throw new Error('A Chromium browser (Chrome, Edge, Brave or Chromium) is needed for the PNG. Pass --browser /path/to/browser.');
  return path;
}

export function checkOutput(output) {
  if (extname(output).toLowerCase() !== '.png') throw new Error('The output path must end in .png.');
  if (existsSync(output)) throw new Error(`${output} already exists. Choose another --output path.`);
}

export function validatePng(png) {
  const ok = png.length > 20000 && png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
    png.readUInt32BE(16) === WIDTH && png.readUInt32BE(20) === HEIGHT &&
    png.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'));
  if (!ok) throw new Error('The browser produced an incomplete poster. Try another --browser.');
}

export async function render(stats, output, browser) {
  checkOutput(output);
  const html = await poster(stats);
  const dir = await mkdtemp(join(tmpdir(), 'claude-year-'));
  const page = join(dir, 'poster.html'), shot = join(dir, 'poster.png');
  try {
    await writeFile(page, html, { mode: 0o600 });
    const args = [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      '--disable-extensions', '--disable-background-networking', '--disable-sync', '--disable-component-update',
      '--force-device-scale-factor=1', `--window-size=${WIDTH},${HEIGHT}`, '--virtual-time-budget=2000',
      `--user-data-dir=${join(dir, 'profile')}`, `--screenshot=${shot}`,
    ];
    if (process.platform === 'linux' && process.getuid?.() === 0) args.push('--no-sandbox');
    args.push(pathToFileURL(page).href);
    try {
      await promisify(execFile)(browser, args, { windowsHide: true, timeout: 90000 });
    } catch (error) {
      throw new Error(`Headless export failed (${error.code ?? 'browser error'}). Try --browser with another Chromium.`);
    }
    const png = await readFile(shot);
    validatePng(png);
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, png, { flag: 'wx' });
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
