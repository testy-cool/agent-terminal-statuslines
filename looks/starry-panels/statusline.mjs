#!/usr/bin/env node
// Starry panels: two framed panels, with gold bars whose empty part holds stars that come and go.
// What runs out (context, limits) is on the left and the rest on the right. Under 112 terminal columns they become one frame.
// Claude Code runs this every second (refreshInterval), and each run draws the next frame.

// Claude Code does not send these values. They are made up: connect your own data, or set a value to null to leave it out.
const CUSTOM = {
  name: 'MINION-GOD',
  reserve: 16.5,                                      // the % of the window that Claude Code keeps free before it compacts
  history: [4, 6, 9, 13, 17, 22, 26, 31, 35, 38, 12, 15, 19, 23, 27, 30, 33, 36, 39, 41, 43, 45, 47, 49], // context % per turn
  limits: [{ name: 'Fable week', used_percentage: 41, resets_at: 1796310000 }],
  workers: 12, branch: 'main', lastCommit: '4m ago', swept: '2h ago',
};

const R = '\x1b[0m', B = '\x1b[1m', ANSI = /\x1b\[[0-9;]*m/g;
const rgb = (...c) => `\x1b[38;2;${c.join(';')}m`;
const GOLD = rgb(255, 204, 51), LIVE = rgb(200, 200, 200), LABEL = rgb(120, 120, 120), CHROME = rgb(80, 80, 88), CALM = rgb(54, 54, 54);
const STAR = rgb(200, 180, 120), DUST = rgb(110, 100, 75), EMBER = rgb(255, 140, 40), WRATH = rgb(235, 60, 50);
const DOT = ` ${CHROME}·${R} `;
const lab = (x) => `${LABEL}${x}${R}`, val = (x) => `${LIVE}${x}${R}`;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// A name can hold control characters, which would reach the terminal, so they are dropped.
// The emoji selector is dropped too, because terminals disagree on the width it gives.
const str = (v) => (typeof v === 'string' ? v.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)?|\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\ufe0f]/gu, '') : '');
// Terminal columns of a character: marks take none, East Asian letters and emoji take two.
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]|\p{Emoji_Presentation}/u;
const colsOf = (ch) => (/\p{M}/u.test(ch) ? 0 : WIDE.test(ch) ? 2 : 1);
const vis = (s) => [...s.replace(ANSI, '')].reduce((n, ch) => n + colsOf(ch), 0);
const two = (n) => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Cut a coloured string to w columns.
function cut(s, w) {
  if (vis(s) <= w) return s;
  let out = '', n = 0;
  for (const part of s.split(/(\x1b\[[0-9;]*m)/)) {
    if (part.startsWith('\x1b[')) { out += part; continue; }
    for (const ch of part) { if (n + colsOf(ch) > w - 1) return `${out}${R}…`; out += ch; n += colsOf(ch); }
  }
  return out + R;
}

const mix = (a, b, u) => rgb(...a.map((v, i) => Math.round(v + (b[i] - v) * clamp(u, 0, 1))));
const level = (pct, warn, crit) => (pct >= crit ? WRATH : pct >= warn ? EMBER : null);
const tok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

// Gold that brightens along the fill, and a few empty cells that light up each second. The seed keeps the bars out of step.
function bar(pct, cells, color, tick, seed) {
  const full = Math.round((pct / 100) * cells);
  let out = '';
  for (let i = 0; i < cells; i++) {
    if (i < full) { out += `${color ?? mix([150, 110, 30], [255, 230, 140], full > 1 ? i / (full - 1) : 1)}━`; continue; }
    const h = Math.sin((i + 1) * 12.9898 + (tick + seed * 7) * 78.233) * 43758.5453, r = h - Math.floor(h);
    out += r > 0.9 ? `${STAR}✦` : r > 0.6 ? `${DUST}·` : ' ';
  }
  return `${DUST}⟨${out}${DUST}⟩${R}`;
}

// The context over the last turns, two turns to a cell, as one row of a two-row graph.
const heat = (x) => (x < 0.5 ? mix([150, 110, 30], [255, 220, 110], x * 2) : x < 0.75 ? mix([255, 220, 110], [255, 140, 40], (x - 0.5) * 4) : mix([255, 140, 40], [235, 60, 50], (x - 0.75) * 4));
function graph(history, lo, hi) {
  const CELLS = 12, LEFT = [0, 0x40, 0x44, 0x46, 0x47], RIGHT = [0, 0x80, 0xa0, 0xb0, 0xb8];
  const last = history.slice(-CELLS * 2), all = [...Array(CELLS * 2 - last.length).fill(null), ...last];
  const lvl = (v) => (v === null || v <= lo ? 0 : Math.min(4, Math.ceil(((v - lo) / (hi - lo)) * 4)));
  let out = '';
  for (let i = 0; i < all.length; i += 2) {
    const a = lvl(all[i]), b = lvl(all[i + 1]);
    out += `${a || b ? heat(Math.max(all[i] ?? 0, all[i + 1] ?? 0) / 100) : CALM}${String.fromCharCode(0x2800 | LEFT[a] | RIGHT[b])}${R}`;
  }
  return out;
}

// A limit's average rate since its window opened, and when it runs out if that comes before its reset.
function outlook(x, now) {
  const hours = x.name === '5-hour', len = hours ? 18e6 : 6048e5, unit = hours ? 36e5 : 864e5, past = len - (x.reset - now);
  if (x.reset === null || past < (hours ? unit : unit / 2) || past > len || !(x.used > 0) || x.used >= 100) return [];
  const rate = (x.used / past) * unit, left = ((100 - x.used) * past) / x.used;
  const notes = [lab(`${rate < 9.95 ? rate.toFixed(1) : Math.round(rate)}%/${hours ? 'hour' : 'day'}`)];
  if (left < x.reset - now) {
    const d = new Date(now + left), day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
    notes.push(`${left < 864e5 ? WRATH : EMBER}over ${day} ${two(d.getHours())}:${two(d.getMinutes())}${R}`);
  }
  return notes;
}

function facts(input, now) {
  const cw = input.context_window ?? {}, u = cw.current_usage ?? {}, rl = input.rate_limits ?? {};
  const read = num(u.cache_read_input_tokens) ?? 0, tokens = (num(u.input_tokens) ?? 0) + read + (num(u.cache_creation_input_tokens) ?? 0);
  const limit = (name, x) => (num(x?.used_percentage) === null ? null
    : { name: str(name) || 'limit', used: clamp(x.used_percentage, 0, 100), pct: Math.floor(clamp(x.used_percentage, 0, 100)), reset: num(x.resets_at) > 0 && x.resets_at < 1e11 ? x.resets_at * 1000 : null });
  const reserve = clamp(num(CUSTOM.reserve) ?? 0, 0, 99);
  // 100% of the context is the point at which Claude Code compacts.
  const left = num(cw.remaining_percentage), dir = str(input.workspace?.current_dir) || str(input.cwd), parts = dir.split(/^[a-z]:|^\\\\/i.test(dir) ? /[\\/]/ : '/');
  return {
    now, tokens, cache: tokens > 0 ? Math.round((100 * read) / tokens) : null,
    pct: left === null ? null : Math.floor(clamp(100 - ((left - reserve) / (100 - reserve)) * 100, 0, 100) + 1e-9),
    limits: [limit('5-hour', rl.five_hour), limit('week', rl.seven_day), ...(CUSTOM.limits ?? []).filter(Boolean).map((x) => limit(x.name, x))].filter(Boolean),
    model: str(input.model?.display_name) || 'Claude', effort: str(input.effort?.level),
    folder: parts.length > 3 ? `…/${parts.slice(-2).join('/')}` : dir,
  };
}

// Shorten a name in the middle, so names that differ at the end stay apart.
function short(name, w) {
  if (vis(name) <= w) return name;
  const take = (chars, n) => { let out = [], c = 0; for (const ch of chars) { c += colsOf(ch); if (c > n) break; out.push(ch); } return out; };
  const tail = Math.floor((w - 1) / 2), chars = [...name];
  return `${take(chars, w - 1 - tail).join('')}…${take(chars.reverse(), tail).reverse().join('')}`;
}

// One framed panel: text set into the two borders, and rows of a left part and a right part.
function panel(w, col, top, body, bottom) {
  const inner = w - 4;
  const row = (l = '', r = '') => {
    const left = cut(l, r ? Math.max(0, inner - vis(r) - 2) : inner);
    return `${col}│${R} ${left}${' '.repeat(Math.max(0, inner - vis(left) - vis(r)))}${r} ${col}│${R}`;
  };
  const border = (a, z, [l, r]) => {
    const right = r ? cut(r, Math.max(1, w - (l ? 16 : 6))) : '', rw = right ? vis(right) + 3 : 0;
    const left = l ? cut(l, Math.max(1, w - 6 - rw)) : '', lw = left ? vis(left) + 3 : 0;
    return `${col}${a}${left ? `─${R} ${left} ${col}` : ''}${'─'.repeat(Math.max(1, w - 2 - lw - rw))}${R}${right ? ` ${right} ${col}─` : col}${z}${R}`;
  };
  const rows = body.flatMap(([l, r = '']) => (!r || vis(l) + vis(r) + 2 <= inner ? [row(l, r)] : [row(l), row('', cut(r, inner))]));
  return { blank: row(), lines: [border('╭', '╮', top), ...rows, border('╰', '╯', bottom)] };
}

const limitLevel = (x) => (x.name === '5-hour' ? level(x.pct, 70, 90) : level(x.pct, 50, 80));
const contextLevel = (f) => (f.pct === null ? null : level(f.pct, 65, 80));

function leftPanel(g, w) {
  const inner = w - 4, f = { ...g, limits: g.limits.map((x) => ({ ...x, name: short(x.name, clamp(inner - 50, 14, 24)) })) }, pad = Math.max(7, ...f.limits.map((x) => vis(x.name))), tick = Math.floor(f.now / 1000);
  const notes = [f.pct >= 80 ? `${WRATH}${B}compact soon${R}` : '', f.tokens ? `${val(tok(f.tokens))} ${lab('tokens')}` : ''].filter(Boolean);
  const all = [notes, ...f.limits.map((x) => outlook(x, f.now))];
  // The bars give way to the longest notes. When too little is left for a bar, the rate goes before the run-out time.
  const keep = (n, k) => (k === 1 ? n.slice(-1) : n.slice(0, k));
  const size = (k) => inner - pad - 8 - Math.max(0, ...all.map((n, i) => (i ? keep(n, k) : n.slice(0, k)).reduce((c, t) => c + 2 + vis(t), 0)));
  const most = [2, 1, 0].find((k) => size(k) >= 5) ?? 0, cells = clamp(size(most), 5, 16);
  const gauge = (name, pct, color, seed) => `${lab(name + ' '.repeat(pad - vis(name)))} ${bar(pct ?? 0, cells, color, tick, seed)} ${pct === null ? lab('—') : `${B}${color ?? LIVE}${String(pct).padStart(3)}%${R}`}`;
  const line = (head, notes) => notes.reduce((l, n) => (vis(l) + 2 + vis(n) <= inner ? `${l}  ${n}` : l), head);
  const rows = [line(gauge('context', f.pct, contextLevel(f), 0), notes), ...f.limits.map((x, i) => line(gauge(x.name, x.pct, limitLevel(x), i + 1), keep(all[i + 1], most)))];
  if (!f.limits.length) rows.push(lab('no usage data'));
  const levels = [contextLevel(f), ...f.limits.map(limitLevel)];
  const head = [CUSTOM.name ? `${GOLD}${B}☉ ${CUSTOM.name}${R}` : '', val(f.model), f.effort ? lab(f.effort) : ''].filter(Boolean).join(' ');
  return panel(w, levels.find((c) => c === WRATH) ?? levels.find((c) => c === EMBER) ?? CHROME, [head, f.cache === null ? '' : lab(`cache ${f.cache}%`)], rows.map((x) => [x]), ['', '']);
}

// When the limits reset. Limits that reset together are said once, and what does not fit is left out.
function resets(f, w) {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], seen = [];
  for (const x of f.limits) if (x.reset !== null && !seen.some((y) => Math.abs(y.reset - x.reset) < 6e4)) seen.push(x);
  return seen.map((x) => {
    const d = new Date(x.reset), hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
    return lab(`${x.name === 'week' || seen.length === 1 ? '' : `${short(x.name, 14)} `}reset ${x.name === '5-hour' ? hm : `${MON[d.getMonth()]} ${d.getDate()} ${hm}`}`);
  }).reduce((l, r) => (vis(l) + vis(r) + 12 <= w ? (l ? l + DOT + r : r) : l), '');
}

function rightPanel(f, w) {
  const g = (lo, hi) => (CUSTOM.history ? graph(CUSTOM.history, lo, hi) : '');
  const body = [
    [num(CUSTOM.workers) === null ? '' : `${lab('rules over')} ${val(CUSTOM.workers)} ${lab('agents')}`, g(50, 100)],
    [CUSTOM.swept ? lab(`brain swept ${CUSTOM.swept}`) : '', g(0, 50)],
    [[CUSTOM.branch ? `${GOLD}${CUSTOM.branch}${R}` : '', CUSTOM.lastCommit ? lab(`last commit ${CUSTOM.lastCommit}`) : ''].filter(Boolean).join(' ')],
  ].filter(([l, r]) => l || r);
  return panel(w, CHROME, ['', resets(f, w)], body, [f.folder ? val(f.folder) : '', '']);
}

function draw(input, columns, now) {
  const f = facts(input, now), width = clamp((columns || 84) - 4, 34, 120);
  if (width < 108) {
    const a = leftPanel(f, width).lines, b = rightPanel(f, width).lines;
    return [...a.slice(0, -1), b[0].replace('╭', '├').replace(/╮(?!.*╮)/, '┤'), ...b.slice(1)];
  }
  const rw = Math.max(53, Math.floor(width * 0.46)), a = leftPanel(f, width - 1 - rw), b = rightPanel(f, rw);
  const n = Math.max(a.lines.length, b.lines.length);
  const fill = (p) => [...p.lines.slice(0, -1), ...Array(n - p.lines.length).fill(p.blank), p.lines.at(-1)];
  const x = fill(a), y = fill(b);
  return x.map((l, i) => `${l} ${y[i]}`);
}

let text = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, Number(process.env.COLUMNS), now).join('\n'));
