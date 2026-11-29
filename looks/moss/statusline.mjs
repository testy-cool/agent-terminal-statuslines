#!/usr/bin/env node
// Moss: two framed panels side by side, the context and the week, each in the color of its own gauge. Under 100 terminal columns they become one frame.
// Icons need a Nerd Font.

// Claude Code does not send these values. They are made up: connect your own data, or set a value to null to leave it out.
const CUSTOM = {
  compact: { auto: true, cut: 65, at: 60 },           // when your setup compacts the context, in % of the window
  history: [4, 6, 9, 13, 17, 22, 26, 31, 35, 38, 12, 15, 19, 23, 27, 30, 33, 36, 39, 41, 43, 45, 47, 49], // context % per turn
  models: [{ name: 'Fable', effort: 'high' }, { name: 'Opus 5.5' }, { name: 'Sonnet', effort: 'high' }, { name: 'Haiku 5.5' }],
  limits: [{ name: 'Fable week', used_percentage: 41, resets_at: 1796310000 }],
  project: 'storefront',
  branch: { name: 'main', ahead: 2 },
  saved: '5m',
  account: 'Claude login',
  index: ['3 repos', '842 files', '5120 symbols'],
  tasks: { open: 18, needYou: 2 },
};

const R = '\x1b[0m', B = '\x1b[1m', ANSI = /\x1b\[[0-9;]*m/g;
const rgb = (c) => `\x1b[38;2;${c.join(';')}m`;
const hex = (h) => rgb([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const T = { chrome: hex('#6d8278'), label: hex('#9aa8a0'), live: hex('#dce3de'), cyan: hex('#5f9e86'), amber: hex('#e0b04f'), red: hex('#e05a47'), green: hex('#a7e3c4'), calm: hex('#3d4742'), brand: hex('#d97757') };
const EFFORT = { low: hex('#4cc9f0'), medium: hex('#72efdd'), high: hex('#f5b851'), xhigh: hex('#fa9160'), max: hex('#ff6b6b') };
const DOT = ` ${T.chrome}·${R} `;
const lab = (x) => `${T.label}${x}${R}`;
const val = (x) => `${T.live}${x}${R}`;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// A name can hold control characters, which would reach the terminal, so they are dropped.
const str = (v) => (typeof v === 'string' ? v.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)?|\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '') : '');
// Terminal columns of a character: marks take none, East Asian letters and emoji take two.
const WIDE = /[\u1100-\u115f\u2e80-\u303e\u3041-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{20000}-\u{3fffd}]|\p{Emoji_Presentation}/u;
const colsOf = (ch) => (/\p{M}/u.test(ch) ? 0 : WIDE.test(ch) ? 2 : 1);
const vis = (s) => [...s.replace(ANSI, '')].reduce((n, ch) => n + colsOf(ch), 0);
const two = (n) => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const level = (pct, warn, crit) => (pct >= crit ? T.red : pct >= warn ? T.amber : T.cyan);
const calm = (c) => (c === T.cyan ? T.live : c); // a number is coloured only when it warns
const mix = (a, b, u) => rgb(a.map((v, i) => Math.round(v + (b[i] - v) * clamp(u, 0, 1))));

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

const pad = (s, w) => { const c = cut(s, w); return c + ' '.repeat(Math.max(0, w - vis(c))); };

// Left text, then the right text at the edge; the left one is cut first.
function spread(l, r, w) {
  if (!r) return cut(l, w);
  if (!l) return ' '.repeat(Math.max(0, w - vis(r))) + cut(r, w);
  if (vis(r) > w - 8) return cut(`${l}  ${r}`, w);
  const left = cut(l, w - vis(r) - 2);
  return left + ' '.repeat(w - vis(left) - vis(r)) + r;
}

// Facts one after the other on as many lines as the width asks for. An item is a string or [separator, string].
function flow(items, w, indent = 0) {
  const lines = [];
  let cur = '';
  for (const it of items) {
    const [sep, text] = Array.isArray(it) ? it : ['  ', it];
    if (!text) continue;
    if (cur && vis(cur) + vis(sep) + vis(text) <= w - (lines.length ? indent : 0)) { cur += sep + text; continue; }
    if (cur) lines.push(cur);
    cur = cut(text, w - (lines.length ? indent : 0));
  }
  if (cur) lines.push(cur);
  return lines.map((l, i) => (i ? ' '.repeat(indent) + l : l));
}

// Items on as few lines as the width allows, with about the same number on each.
function even(items, w, indent = 0) {
  for (let k = 1; k <= items.length; k++) {
    const per = Math.ceil(items.length / k), out = [];
    for (let i = 0; i < items.length; i += per) out.push(items.slice(i, i + per).join('  '));
    if (out.every((r, i) => vis(r) <= w - (i ? indent : 0)) || k === items.length) return out.map((r, i) => (i ? ' '.repeat(indent) + cut(r, w - indent) : cut(r, w)));
  }
  return [];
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

const spaced = (ms) => {
  const n = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(n / 86400), h = Math.floor((n % 86400) / 3600);
  return d ? `${d}d ${h}h` : `${h}h ${two(Math.floor((n % 3600) / 60))}m`;
};

function facts(input, now) {
  const cw = input.context_window ?? {}, u = cw.current_usage ?? {}, rl = input.rate_limits ?? {};
  const read = num(u.cache_read_input_tokens) ?? 0, tokens = (num(u.input_tokens) ?? 0) + read + (num(u.cache_creation_input_tokens) ?? 0);
  const limit = (name, x) => (num(x?.used_percentage) === null ? null
    : { name, pct: Math.floor(clamp(x.used_percentage, 0, 100)), reset: num(x.resets_at) > 0 && x.resets_at < 1e11 ? x.resets_at * 1000 : null });
  const week = limit('week', rl.seven_day), pct = num(cw.used_percentage), dir = str(input.workspace?.current_dir) || str(input.cwd);
  const more = [...(CUSTOM.limits ?? []).filter(Boolean).map((x) => limit(x.name, x)), limit('5-hour', rl.five_hour)].filter(Boolean);
  const resets = [week, ...more].map((x) => x?.reset ?? null).filter((x) => x !== null);
  return {
    now, week, more, reset: resets.length ? Math.min(...resets) - now : null,
    pct: pct === null ? null : Math.floor(clamp(pct, 0, 100)), cache: tokens > 0 ? Math.round((100 * read) / tokens) : null,
    tokens: !tokens ? '' : tokens >= 1e6 ? `${(tokens / 1e6).toFixed(1)}M` : `${Math.round(tokens / 1000)}k`,
    model: str(input.model?.display_name), effort: str(input.effort?.level), session: str(input.session_name),
    folder: dir.split('/').length > 3 ? `…/${dir.split('/').slice(-2).join('/')}` : dir,
  };
}

const ctxCol = (f) => (f.pct === null ? T.label : level(f.pct, 50, 80));
const weekCol = (f) => (f.week ? level(f.week.pct, 70, 90) : T.label);
const severity = (f) => {
  const all = [ctxCol(f), weekCol(f)];
  return all.find((c) => c === T.red) ?? all.find((c) => c === T.amber) ?? T.cyan;
};
// The context has reached the share where it is compacted.
const full = (f) => Boolean(CUSTOM.compact) && f.pct !== null && f.pct >= CUSTOM.compact.at;
const mark = (f) => (full(f) && CUSTOM.compact.auto ? ` ${T.amber}⟳ auto-compact${R}` : '');
const branch = (icon) => {
  const b = CUSTOM.branch;
  return b ? `${icon} ${T.live}${b.name}${R} ${b.ahead > 0 ? lab(`↑${b.ahead}`) : `${T.green}✓${R}`}` : '';
};
const session = (f) => `${f.session ? val(f.session) : lab('unnamed session')}${CUSTOM.project ? ` ${T.chrome}·${R} ${T.violet}${CUSTOM.project}${R}` : ''}`;
const tasks = () => (CUSTOM.tasks ? `${lab(`${CUSTOM.tasks.open} tasks`)}${CUSTOM.tasks.needYou > 0 ? ` ${T.chrome}·${R} ${T.amber}${CUSTOM.tasks.needYou} need you${R}` : ''}` : '');

// The model in use in its brand's colour, with its effort; the others in grey.
function models(f, chip = '') {
  const list = (CUSTOM.models ?? []).filter(Boolean);
  const items = f.model && !list.some((m) => m.name === f.model) ? [{ name: f.model }, ...list] : list;
  return items.map((m) => (m.name !== f.model ? lab([m.name, m.effort].filter(Boolean).join(' '))
    : `${T.brand}${chip}${m.name}${R}${f.effort ? ` ${EFFORT[f.effort] ?? T.label}${f.effort}${R}` : ''}`));
}

const mode = () => { const c = CUSTOM.compact; return c ? `${lab('compaction')} ${c.auto ? val('auto') : `${T.amber}manual${R}`}` : ''; };
const rule = (f) => {
  const c = CUSTOM.compact, text = c ? `cut ${c.cut}% at ${c.at}%` : '';
  return !c ? '' : full(f) ? `${B}${T.amber}${text}${R}` : lab(text);
};
const limitText = (x) => `${lab(x.name)} ${calm(level(x.pct, 70, 90))}${x.pct}%${R}`;
const index = () => (CUSTOM.index ?? []).map((x, i) => (i ? [DOT, lab(x)] : lab(`index ${x}`)));

const HEAT = [[79, 184, 122], [224, 176, 79], [224, 90, 71]];
const heat = (x) => (x < 0.5 ? mix(HEAT[0], HEAT[1], x * 2) : mix(HEAT[1], HEAT[2], (x - 0.5) * 2));
// A gauge of squares. The mark shows where compaction starts and turns amber once the gauge reaches it.
function meter(pct, cells, at = null) {
  const fill = Math.round((pct / 100) * cells), tick = at === null ? -1 : Math.round((at / 100) * (cells - 1));
  let out = '';
  for (let i = 0; i < cells; i++) out += i === tick ? (pct >= at ? `${B}${T.amber}┃${R}` : `${T.label}╷${R}`) : i < fill ? `${heat(i / (cells - 1))}■${R}` : `${T.calm}▪${R}`;
  return out;
}

// One framed panel: text set into the borders, and rows of a left part and a right part.
function panel(w, col, top, body, bottom) {
  const inner = w - 4, row = (l = '', r = '') => `${col}│${R} ${pad(spread(l, r, inner), inner)} ${col}│${R}`;
  const rows = ([left, right = []]) => {
    const l = flow(left, 999).join(''), r = flow(right, 999).join('');
    if (vis(l) + (r ? vis(r) + 2 : 0) <= inner) return [row(l, r)];
    return [...flow(left, inner, 2).map((x) => row(x)), ...(r ? flow(right, inner - 2).map((x) => row(`  ${x}`)) : [])];
  };
  const fits = !top[1] || vis(top[0]) + vis(top[1]) + 9 <= w;
  const border = (a, z, l, r) => {
    const left = l ? cut(l, w - 6 - (r ? vis(r) + 3 : 0)) : '', n = w - 2 - (left ? vis(left) + 3 : 0) - (r ? vis(r) + 3 : 0);
    return `${col}${a}${left ? `─${R} ${left} ${col}` : ''}${'─'.repeat(Math.max(1, n))}${R}${r ? ` ${r} ${col}─` : col}${z}${R}`;
  };
  return { blank: row(), lines: [border('╭', '╮', top[0], fits ? top[1] : ''), ...(fits ? [] : [row('', cut(top[1], inner))]), ...body.flatMap(rows), border('╰', '╯', bottom, '')] };
}

function contextPanel(f, w) {
  const col = ctxCol(f), g = (lo, hi) => (CUSTOM.history ? [graph(CUSTOM.history, lo, hi)] : []), sub = [CUSTOM.project ? lab(CUSTOM.project) : '', branch(lab('\ue725'))].filter(Boolean);
  const save = CUSTOM.saved ? ` ${lab(`\u{f0193} ${CUSTOM.saved}`)}` : '', name = `${B}${calm(col)}context${R} ${severity(f)}\uf1b0${R} ${f.session ? val(f.session) : lab('unnamed session')}`;
  const ctx = f.pct === null ? lab('not measured yet') : `${meter(f.pct, 16, CUSTOM.compact?.at ?? null)} ${B}${calm(col)}${String(f.pct).padStart(2)}%${R}${mark(f)}`;
  return panel(w, col === T.cyan ? T.chrome : col, [name + (vis(name + save) + 19 <= w ? save : ''), f.cache === null ? '' : lab(`cache ${f.cache}%`)], [
    [[ctx], f.tokens ? [`${val(f.tokens)} ${lab('tokens')}`] : []],
    ...(mode() || g(50, 100).length ? [[mode() ? [mode(), [DOT, rule(f)]] : [], g(50, 100)]] : []),
    ...(sub.length || g(0, 50).length ? [[sub, g(0, 50)]] : []),
    ...(index().length ? [[index()]] : []),
  ], val(f.folder));
}

function weekPanel(f, w, bottom) {
  const col = weekCol(f), t = CUSTOM.tasks, pill = t?.needYou > 0 ? ` \x1b[48;2;${HEAT[2].join(';')}m\x1b[38;2;19;22;21m ${t.needYou} need you ${R}` : '';
  const week = f.week ? `${meter(f.week.pct, 16)} ${B}${calm(col)}${String(f.week.pct).padStart(2)}%${R}` : f.more.length ? '' : lab('no usage data');
  return panel(w, col === T.cyan ? T.chrome : col, [`${B}${calm(col)}week${R}${t ? ` ${lab(`${t.open} tasks`)}${pill}` : ''}`, ''], [
    [[week], f.reset === null ? [] : [`${lab('resets in')} ${val(spaced(f.reset))}`]],
    ...f.more.map((x) => [[limitText(x)], [meter(x.pct, 10)]]),
    ...even(models(f, '\uf2db '), w - 4).map((x) => [[x]]),
  ], bottom);
}

function draw(input, columns, now) {
  const f = facts(input, now), width = clamp((columns || 84) - 4, 34, 120), account = CUSTOM.account ? lab(CUSTOM.account) : '';
  if (width < 96) {
    const a = contextPanel(f, width).lines, b = weekPanel(f, width, [f.folder ? val(f.folder) : '', account].filter(Boolean).join(DOT)).lines;
    return [...a.slice(0, -1), b[0].replace('╭', '├').replace(/╮(?!.*╮)/, '┤'), ...b.slice(1)];
  }
  const lw = Math.ceil((width - 1) / 2), a = contextPanel(f, lw), b = weekPanel(f, width - 1 - lw, account), n = Math.max(a.lines.length, b.lines.length);
  const fill = (p) => [...p.lines.slice(0, -1), ...Array(n - p.lines.length).fill(p.blank), p.lines.at(-1)], x = fill(a), y = fill(b);
  return x.map((l, i) => `${l} ${y[i]}`);
}

let text = '';
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, Number(process.env.COLUMNS), now).join('\n'));
