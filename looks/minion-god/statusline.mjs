#!/usr/bin/env node
// Minion God: a gold context bar over two lines, with stars that come and go in its empty part.
// Claude Code runs this every second (refreshInterval), and each run draws the next frame.

// Claude Code does not send these values. They are made up: connect your own data, or set a value to null to leave it out.
const CUSTOM = {
  name: 'MINION-GOD',
  reserve: 16.5,                                     // the % of the window that Claude Code keeps free before it compacts
  limits: [{ name: 'fable', used_percentage: 41 }],
  workers: 12, branch: 'main', lastCommit: '4m ago', swept: '2h ago',
};

const R = '\x1b[0m', B = '\x1b[1m';
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// A name can hold control characters, which would reach the terminal, so they are dropped.
const str = (v) => (typeof v === 'string' ? v.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)?|\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '') : '');
const rgb = (r, g, b) => `\x1b[38;2;${r};${g};${b}m`;
const GOLD = rgb(255, 204, 51), PALE = rgb(255, 240, 200), DIM = rgb(130, 115, 80), STAR = rgb(110, 100, 75);
const STAR_LIT = rgb(200, 180, 120), EMBER = rgb(255, 140, 40), WRATH = rgb(235, 60, 50);
const tok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(0)}k` : String(n));
// The share of the context in use, where 100% is the point at which Claude Code compacts.
function usedShare(cw) {
  const left = num(cw.remaining_percentage);
  return left === null ? null : clamp(100 - ((left - CUSTOM.reserve) / (100 - CUSTOM.reserve)) * 100, 0, 100);
}
// The tokens of the last call.
function contextTokens(cw) {
  const u = cw.current_usage;
  return u ? (num(u.input_tokens) ?? 0) + (num(u.cache_read_input_tokens) ?? 0) + (num(u.cache_creation_input_tokens) ?? 0) : null;
}
// The 5-hour and weekly limits, and any limits of your own.
function limits(rl) {
  return [['5h', rl.five_hour?.used_percentage], ['7d', rl.seven_day?.used_percentage], ...(CUSTOM.limits ?? []).filter(Boolean).map((x) => [x.name, x.used_percentage])]
    .filter(([, p]) => num(p) !== null).map(([name, p]) => [name, Math.floor(clamp(p, 0, 100))]);
}

// Gold that brightens toward the end of the fill.
const goldAt = (t) => rgb(...[[150, 255], [110, 230], [30, 140]].map(([lo, hi]) => Math.round(lo + (hi - lo) * t)));
// A few empty cells light up each second, and the second decides which.
function twinkle(i, tick) {
  const h = Math.sin((i + 1) * 12.9898 + tick * 78.233) * 43758.5453, r = h - Math.floor(h);
  return r > 0.9 ? `${STAR_LIT}✦` : r > 0.6 ? `${STAR}·` : `${STAR} `;
}
const heat = (used) => (used >= 80 ? WRATH : used >= 65 ? EMBER : GOLD);
function bar(used, tick) {
  const W = 20, filled = Math.round((used / 100) * W);
  let out = '';
  for (let i = 0; i < W; i++) out += i < filled ? `${used >= 65 ? heat(used) : goldAt(filled > 1 ? i / (filled - 1) : 1)}━` : twinkle(i, tick);
  return `${DIM}⟨${out}${DIM}⟩${R}`;
}

function draw(input, now) {
  const cw = input.context_window ?? {}, tick = Math.floor(now / 1000), share = usedShare(cw), used = share === null ? null : Math.round(share), tokens = contextTokens(cw);
  const ctx = used === null ? bar(0, tick)
    : `${bar(used, tick)} ${heat(used)}${used}%${R}${tokens === null ? '' : ` ${DIM}${tok(tokens)}${R}`}${used >= 80 ? ` ${WRATH}${B}⚡ compact soon${R}` : ''}`;
  const lim = limits(input.rate_limits ?? {}).map(([name, p]) => `${DIM}${name} ${p < 50 ? PALE : p < 75 ? EMBER : WRATH}${p}%${R}`).join(' ');
  const first = [CUSTOM.name ? `${GOLD}${B}☉ ${CUSTOM.name}${R}` : '', `${PALE}${str(input.model?.display_name) || 'Claude'}${R}`, ctx, lim];
  const second = [
    num(CUSTOM.workers) === null ? '' : `${DIM}rules over ${PALE}${CUSTOM.workers}${DIM} agents${R}`,
    [CUSTOM.branch ? `${GOLD}${CUSTOM.branch}${R}` : '', CUSTOM.lastCommit ? `${DIM}last commit ${CUSTOM.lastCommit}${R}` : ''].filter(Boolean).join(' '),
    CUSTOM.swept ? `${DIM}brain swept ${CUSTOM.swept}${R}` : '',
  ];
  return [first, second].map((row) => row.filter(Boolean).join(`${DIM} · ${R}`)).filter(Boolean);
}

let text = '';
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, now).join('\n'));
