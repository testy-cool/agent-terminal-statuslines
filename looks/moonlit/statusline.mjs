#!/usr/bin/env node
// Moonlit: a rose to lilac bar with a crescent moon at its edge, and stars that come and go in the empty part.
// Claude Code runs this every second (refreshInterval), and each run draws the next frame.

// Claude Code does not send these values. They are made up: connect your own data, or set a value to null to leave it out.
const CUSTOM = {
  name: 'moonlit',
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
const ROSE = [0xe8, 0xa0, 0xbf], LILAC = [0xb9, 0xa0, 0xe8], SOFT = '#d8c3e8';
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

function star(i, tick) {
  const h = Math.sin((i + 1) * 12.9898 + tick * 78.233) * 43758.5453, r = h - Math.floor(h);
  return r > 0.92 ? paint('✧', '#d9c6f0') : r > 0.8 ? paint('⋆', '#8f74a8') : paint('·', '#3f2f4d');
}
// The bar fills in half cells, and the moon sits in the first empty one.
function bar(percent, tick) {
  const W = 24, halves = Math.round(((percent ?? 0) / 100) * W * 2), used = Math.ceil(halves / 2);
  const warm = percent >= 90 ? '#ffb24a' : percent >= 75 ? '#c77dba' : null;
  return Array.from({ length: W }, (_, i) => {
    const h = clamp(halves - i * 2, 0, 2);
    if (h) return paint(h === 2 ? '━' : '╸', warm ?? blend(ROSE, LILAC, used > 1 ? i / (used - 1) : 0));
    return i === used ? paint('☾', '#f3e6ff') : star(i, tick);
  }).join('');
}

function draw(input, now) {
  const cw = input.context_window ?? {}, percent = usedShare(cw), tokens = contextTokens(cw), dir = str(input.workspace?.current_dir) || str(input.cwd);
  const hot = percent >= 90 ? '#ffb24a' : percent >= 75 ? '#ff8fc8' : '#fff0fb';
  const meter = `${bar(percent, Math.floor(now / 1000))}  ${bold(percent === null ? '?%' : `${percent.toFixed(1)}%`, hot)}${tokens === null ? '' : ` ${paint(tok(tokens), SOFT)}`}`;
  const first = [CUSTOM.name ? shaded(`☾ ${CUSTOM.name} ✧`, ROSE, LILAC) : '', bold(str(input.model?.display_name) || 'Claude', '#e6c8ff'), meter];
  const second = [...limits(input.rate_limits ?? {}).map(([name, p]) => `${paint(name, SOFT)} ${bold(`${p}%`, p >= 75 ? '#ffb24a' : '#f3e6ff')}`), dir ? bold(`⌂ ${dir}`, '#e8a0bf') : ''];
  return [first.filter(Boolean).join(bold(' ✦ ', '#b9a0e8')), second.filter(Boolean).join(' ')].filter(Boolean);
}

let text = '';
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, now).join('\n'));
