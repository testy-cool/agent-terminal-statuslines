#!/usr/bin/env node
// Grok Night: two framed panels in greys. What runs out (context, limits, models) is on the left and the rest on the right.
// Under 108 terminal columns the two panels become one frame. Icons need a Nerd Font.

// Claude Code does not send these values. They are made up: connect your own data, or set a value to null to leave it out.
const CUSTOM = {
  compact: { auto: true, cut: 65, at: 60 },           // when your setup compacts the context, in % of the window
  history: [4, 6, 9, 13, 17, 22, 26, 31, 35, 38, 12, 15, 19, 23, 27, 30, 33, 36, 39, 41, 43, 45, 47, 49], // context % per turn
  models: [{ name: 'Fable', effort: 'high' }, { name: 'Opus 5.5' }, { name: 'Sonnet', effort: 'high' }, { name: 'Haiku 5.5' }],
  limits: [{ name: 'Fable week', used_percentage: 41, resets_at: 1796310000 }],
  project: 'storefront', branch: { name: 'main', ahead: 2 }, saved: '5m', account: 'Claude login',
  index: ['3 repos', '842 files', '5120 symbols'], tasks: { open: 18, needYou: 2 },
};

const R = '\x1b[0m', B = '\x1b[1m', ANSI = /\x1b\[[0-9;]*m/g;
const rgb = (c) => `\x1b[38;2;${c.join(';')}m`;
const hex = (h) => rgb([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const T = { chrome: hex('#505058'), label: hex('#787878'), live: hex('#c8c8c8'), blue: hex('#7dcfff'), amber: hex('#e0af68'), red: hex('#f7768e'), green: hex('#9ece6a'), calm: hex('#363636'), track: hex('#2f5f7d'), brand: hex('#d97757') };
const EFFORT = { low: T.label, medium: hex('#8fa9bd'), high: T.blue, xhigh: hex('#9cb5fb'), max: hex('#bb9af7') };
const HEAT = [[125, 207, 255], [224, 175, 104], [247, 118, 142]];
const DOT = ` ${T.chrome}·${R} `;
const lab = (x) => `${T.label}${x}${R}`, val = (x) => `${T.live}${x}${R}`;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// A name can hold control characters, which would reach the terminal, so they are dropped.
const str = (v) => (typeof v === 'string' ? v.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)?|\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '') : '');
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

// Set items on as few lines as the width allows, with about the same number on each.
function even(items, w) {
  for (let k = 1; k <= items.length; k++) {
    const per = Math.ceil(items.length / k), out = [];
    for (let i = 0; i < items.length; i += per) out.push(items.slice(i, i + per).join('  '));
    if (out.every((r) => vis(r) <= w) || k === items.length) return out.map((r) => cut(r, w));
  }
  return [];
}

// A meter holds its blue up to half, then shades to amber and red.
const mix = (a, b, u) => rgb(a.map((v, i) => Math.round(v + (b[i] - v) * clamp(u, 0, 1))));
const heat = (x) => (x < 0.75 ? mix(HEAT[0], HEAT[1], (x - 0.5) * 4) : mix(HEAT[1], HEAT[2], (x - 0.75) * 4));
// A weekly limit's bar shades earlier: amber at half, red at 80%.
const early = (x) => (x < 0.5 ? mix(HEAT[0], HEAT[1], (x - 0.25) * 4) : mix(HEAT[1], HEAT[2], (x - 0.5) / 0.3));
function meter(pct, cells, at, whole, shade = heat) {
  const full = Math.round((pct / 100) * cells), mark = at === null ? -1 : Math.round((at / 100) * (cells - 1));
  let out = '';
  for (let i = 0; i < cells; i++) {
    out += i === mark ? (pct >= at ? `${B}${T.amber}┃${R}` : `${T.label}╷${R}`)
      : i < full ? `${whole ?? shade(i / (cells - 1))}▰${R}` : `${T.track}▱${R}`;
  }
  return out;
}

// The context over the last turns, two turns to a cell, as one row of a two-row graph.
function graph(history, lo, hi) {
  const CELLS = 12, LEFT = [0, 0x40, 0x44, 0x46, 0x47], RIGHT = [0, 0x80, 0xa0, 0xb0, 0xb8];
  const last = history.slice(-CELLS * 2), all = [...Array(CELLS * 2 - last.length).fill(null), ...last];
  const lvl = (v) => (v === null || v <= lo ? 0 : Math.min(4, Math.ceil(((v - lo) / (hi - lo)) * 4)));
  let out = '';
  for (let i = 0; i < all.length; i += 2) {
    const a = lvl(all[i]), b = lvl(all[i + 1]);
    out += `${a || b ? heat(Math.max(all[i] ?? 0, all[i + 1] ?? 0) / 100) : T.calm}${String.fromCharCode(0x2800 | LEFT[a] | RIGHT[b])}${R}`;
  }
  return out;
}

// A limit's window, its even pace so far (%), and where the average rate since it opened leads.
function outlook(x, now) {
  const len = x.name === '5-hour' ? 18e6 : 6048e5, past = len - (x.reset - now);
  if (x.reset === null || past < 0 || past > len) return { pace: null, notes: [] };
  const pace = (past / len) * 100, unit = len > 864e5 ? 864e5 : 36e5;
  if (!(x.pct > 0) || x.pct >= 100 || past < (unit > 36e5 ? unit / 2 : unit)) return { pace, notes: [] };
  const rate = (x.pct / past) * unit, left = ((100 - x.pct) * past) / x.pct;
  const notes = [lab(`${rate < 9.95 ? rate.toFixed(1) : Math.round(rate)}%/${unit > 36e5 ? 'day' : 'hour'}`)];
  if (left < x.reset - now) {
    const d = new Date(now + left), day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()];
    notes.push(`${left < 864e5 ? T.red : T.amber}over ${day} ${two(d.getHours())}:${two(d.getMinutes())}${R}`);
  }
  return { pace, notes };
}

function facts(input, now) {
  const cw = input.context_window ?? {}, u = cw.current_usage ?? {}, rl = input.rate_limits ?? {};
  const read = num(u.cache_read_input_tokens) ?? 0, tokens = (num(u.input_tokens) ?? 0) + read + (num(u.cache_creation_input_tokens) ?? 0);
  const limit = (name, x) => (num(x?.used_percentage) === null ? null
    : { name, pct: Math.floor(clamp(x.used_percentage, 0, 100)), reset: num(x.resets_at) > 0 && x.resets_at < 1e11 ? x.resets_at * 1000 : null });
  const pct = num(cw.used_percentage), dir = str(input.workspace?.current_dir) || str(input.cwd);
  return {
    now, pct: pct === null ? null : Math.floor(clamp(pct, 0, 100)), tokens, cache: tokens > 0 ? Math.round((100 * read) / tokens) : null,
    limits: [limit('week', rl.seven_day), limit('5-hour', rl.five_hour), ...(CUSTOM.limits ?? []).filter(Boolean).map((x) => limit(x.name, x))].filter(Boolean),
    model: str(input.model?.display_name), effort: str(input.effort?.level), session: str(input.session_name),
    folder: dir.split('/').length > 3 ? `…/${dir.split('/').slice(-2).join('/')}` : dir,
  };
}

// One framed panel: text set into the two borders, and rows of a left part and a right part.
function panel(w, col, top, body, bottom) {
  const inner = w - 4;
  const row = (l = '', r = '') => {
    const left = cut(l, r ? Math.max(0, inner - vis(r) - 2) : inner);
    return `${col}│${R} ${left}${' '.repeat(Math.max(0, inner - vis(left) - vis(r)))}${r} ${col}│${R}`;
  };
  const border = (a, z, [l, r]) => {
    const right = r ? cut(r, Math.max(1, w - 16)) : '', rw = right ? vis(right) + 3 : 0;
    const left = l ? cut(l, Math.max(1, w - 6 - rw)) : '', lw = left ? vis(left) + 3 : 0;
    return `${col}${a}${left ? `─${R} ${left} ${col}` : ''}${'─'.repeat(Math.max(1, w - 2 - lw - rw))}${R}${right ? ` ${right} ${col}─` : col}${z}${R}`;
  };
  const rows = body.flatMap(([l, r = '']) => (!r || vis(l) + vis(r) + 2 <= inner ? [row(l, r)] : [row(l), row('', cut(r, inner))]));
  return { blank: row(), lines: [border('╭', '╮', top), ...rows, border('╰', '╯', bottom)] };
}

const limitLevel = (x) => (x.name === '5-hour' ? level(x.pct, 70, 90) : level(x.pct, 50, 80));
const level = (pct, warn, crit) => (pct >= crit ? T.red : pct >= warn ? T.amber : null);

function models(f, w) {
  const list = CUSTOM.models?.filter(Boolean) ?? (f.model ? [{ name: f.model }] : []);
  const items = f.model && !list.some((m) => m.name === f.model) ? [{ name: f.model }, ...list] : list;
  return even(items.map((m) => {
    if (m.name !== f.model) return lab([m.name, m.effort].filter(Boolean).join(' '));
    return `${T.brand}${R} ${T.brand}${m.name}${R}${f.effort ? ` ${EFFORT[f.effort] ?? T.label}${f.effort}${R}` : ''}`;
  }), w - 4).map((x) => [x]);
}

// Context counts as hot near the compaction share, unless almost all of it comes from the cache.
function contextHeat(f) {
  if (f.pct === null) return 0;
  if (f.pct >= 80) return 1;
  if (f.cache !== null && f.cache >= 90) return 0;
  return Math.min(1, f.pct / (CUSTOM.compact?.at || 100));
}

function leftPanel(f, w, worst) {
  const pad = Math.max(7, ...f.limits.map((x) => x.name.length)), cells = clamp(w - 4 - pad - 36, 10, 16), hot = contextHeat(f);
  const gauge = (name, pct, col, at, whole, shade) => `${lab(name.padEnd(pad))} ${meter(pct, cells, at, whole, shade)} ${B}${col ?? T.live}${String(pct).padStart(2)}%${R}`;
  const ctx = f.pct === null ? `${lab('context'.padEnd(pad))} ${lab('not measured yet')}`
    : `${gauge('context', f.pct, hot >= 1 ? T.red : hot >= 0.75 ? T.amber : null, CUSTOM.compact?.at ?? null, heat(hot))}${f.tokens ? `  ${val(f.tokens >= 1e6 ? `${(f.tokens / 1e6).toFixed(1)}M` : `${Math.round(f.tokens / 1000)}k`)} ${lab('tokens')}` : ''}`;
  const lims = f.limits.map((x) => {
    const o = outlook(x, f.now);
    return [[gauge(x.name, x.pct, limitLevel(x), o.pace, null, x.name === '5-hour' ? heat : early), ...o.notes].join('  ')];
  });
  const head = [`${worst ?? T.blue}${R}`, f.session ? val(f.session) : '', CUSTOM.saved ? lab(`\u{f0193} ${CUSTOM.saved}`) : ''].filter(Boolean).join(' ');
  return panel(w, worst ?? T.chrome, [head, f.cache === null ? '' : lab(`cache ${f.cache}%`)], [[ctx], ...(lims.length ? lims : [[lab('no usage data')]]), ...models(f, w)], ['', '']);
}

function resets(f) {
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], seen = [];
  for (const x of f.limits) if (x.reset !== null && !seen.some((y) => Math.abs(y.reset - x.reset) < 6e4)) seen.push(x);
  return seen.map((x) => {
    const d = new Date(x.reset), hm = `${two(d.getHours())}:${two(d.getMinutes())}`;
    const name = x.name === 'week' || seen.length === 1 ? '' : `${x.name} `;
    return lab(`${name}reset ${x.name === '5-hour' ? hm : `${MON[d.getMonth()]} ${d.getDate()} ${hm}`}`);
  }).join(DOT);
}

function rightPanel(f, w) {
  const c = CUSTOM.compact, br = CUSTOM.branch, t = CUSTOM.tasks, g = (lo, hi) => (CUSTOM.history ? graph(CUSTOM.history, lo, hi) : '');
  const over = c && f.pct !== null && f.pct >= c.at, rule = c ? `cut ${c.cut}% at ${c.at}%` : '';
  const mem = c ? `${lab('compaction')} ${c.auto ? val('auto') : `${T.amber}manual${R}`}${DOT}${over ? `${B}${T.amber}${rule}${R}` : lab(rule)}` : '';
  const branch = br ? `${T.label}${R} ${val(br.name)} ${br.ahead > 0 ? lab(`↑${br.ahead}`) : `${T.green}✓${R}`}` : '';
  const pill = t?.needYou > 0 ? `\x1b[48;2;${HEAT[2].join(';')}m\x1b[38;2;19;22;21m ${t.needYou} need you ${R}` : '';
  const body = [
    [mem, g(50, 100)], [[CUSTOM.project ? lab(CUSTOM.project) : '', branch].filter(Boolean).join('  '), g(0, 50)],
    [CUSTOM.index ? CUSTOM.index.map((x, i) => lab(i ? x : `index ${x}`)).join(DOT) : ''],
    [t ? [lab(`${t.open} tasks`), pill].filter(Boolean).join(' ') : ''],
  ].filter(([l, r]) => l || r);
  return panel(w, T.chrome, ['', resets(f)], body, [f.folder ? val(f.folder) : '', CUSTOM.account ? lab(CUSTOM.account) : '']);
}

function draw(input, columns, now) {
  const f = facts(input, now), width = clamp((columns || 84) - 4, 34, 120), hot = contextHeat(f);
  const cols = [hot >= 1 ? T.red : hot >= 0.75 ? T.amber : null, ...f.limits.slice(0, 1).map(limitLevel)];
  const worst = cols.find((c) => c === T.red) ?? cols.find((c) => c === T.amber) ?? null;
  if (width < 104) {
    const a = leftPanel(f, width, worst).lines, b = rightPanel(f, width).lines;
    return [...a.slice(0, -1), b[0].replace('╭', '├').replace(/╮(?!.*╮)/, '┤'), ...b.slice(1)];
  }
  const rw = Math.max(53, Math.floor(width * 0.46)), a = leftPanel(f, width - 1 - rw, worst), b = rightPanel(f, rw);
  const n = Math.max(a.lines.length, b.lines.length);
  const fill = (p) => [...p.lines.slice(0, -1), ...Array(n - p.lines.length).fill(p.blank), p.lines.at(-1)];
  const x = fill(a), y = fill(b);
  return x.map((l, i) => `${l} ${y[i]}`);
}

let text = '';
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, Number(process.env.COLUMNS), now).join('\n'));
