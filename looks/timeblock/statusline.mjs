#!/usr/bin/env node
// Timeblock: a bar of slots in blocks of four, and one silver slot that drifts along the open ones toward the fill.
// Claude Code runs this every second (refreshInterval), and each run draws the next frame.

// Claude Code does not send these values. They are made up: connect your own data, or set a value to null to leave it out.
const CUSTOM = {
  name: 'timeblock',
  reserve: 16.5,                                     // the % of the window that Claude Code keeps free before it compacts
  limits: [{ name: 'fable', used_percentage: 41 }],
};

const R = '\x1b[0m', B = '\x1b[1m';
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// A name can hold control characters, which would reach the terminal, so they are dropped.
const str = (v) => (typeof v === 'string' ? v.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)?|\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '') : '');
const hex = (h) => `\x1b[38;2;${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(';')}m`;
const paint = (text, h) => `${hex(h)}${text}${R}`, bold = (text, h) => `${B}${hex(h)}${text}${R}`;
const blend = (a, b, t) => '#' + a.map((v, i) => Math.round(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('');
// A name in bold that shades from one color to the other, letter by letter.
const shaded = (text, a, b) => [...text].map((ch, i, all) => `${B}${hex(blend(a, b, all.length > 1 ? i / (all.length - 1) : 0))}${ch}`).join('') + R;
const tok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}K` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));
const LIGHT = [0x8f, 0xb0, 0xff], WHITE = [0xf4, 0xf7, 0xff], SOFT = '#8b9bc4', CREAM = '#f4f7ff', SILVER = '#dfe8ff', NAVY = '#4a6fd6';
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

function bar(percent, tick) {
  const W = 24, filled = Math.round(((percent ?? 0) / 100) * W), open = W - filled;
  const warm = percent >= 90 ? '#ff6b4a' : percent >= 75 ? '#ff9f6e' : null;
  const grain = open > 0 ? W - 1 - (tick % open) : -1; // starts at the far end and moves one slot a second
  return Array.from({ length: W }, (_, i) => (i < filled ? paint('▰', warm ?? (Math.floor(i / 4) % 2 ? '#2f4aa8' : NAVY)) : paint('▱', i === grain ? SILVER : '#26346e'))).join('');
}

function draw(input, now) {
  const cw = input.context_window ?? {}, percent = usedShare(cw), tokens = contextTokens(cw), tick = Math.floor(now / 1000), dir = str(input.workspace?.current_dir) || str(input.cwd);
  const hot = percent >= 90 ? '#ff6b4a' : percent >= 75 ? '#ff9f6e' : CREAM;
  const meter = `${bar(percent, tick)}  ${bold(percent === null ? '?%' : `${percent.toFixed(1)}%`, hot)}${tokens === null ? '' : ` ${paint(tok(tokens), SOFT)}`}`;
  // A clock face whose hand goes round every four seconds.
  const first = [`${bold('◴◷◶◵'[tick % 4], SILVER)}${CUSTOM.name ? ` ${shaded(CUSTOM.name, LIGHT, WHITE)}` : ''}`, bold(str(input.model?.display_name) || 'Claude', CREAM), meter];
  const second = [...limits(input.rate_limits ?? {}).map(([name, p]) => `${paint(name, SOFT)} ${bold(`${p}%`, p >= 75 ? '#ff9f6e' : CREAM)}`), dir ? bold(`⌂ ${dir}`, SILVER) : ''];
  return [first.join(bold(' · ', NAVY)), second.filter(Boolean).join(' ')].filter(Boolean);
}

let text = '';
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, now).join('\n'));
