#!/usr/bin/env node
// btop Thermal: one rounded frame with the session in the top border, the folder in the bottom one, and hairline gauges that shade from blue to red.
// Icons need a Nerd Font.

// Claude Code does not send these values. They are made up: connect your own data, or set a value to null to leave it out.
const CUSTOM = {
  compact: { auto: true, cut: 65, at: 60 },           // when your setup compacts the context, in % of the window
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
const T = { chrome: hex('#5a6272'), label: hex('#aab2c0'), live: hex('#eceff4'), cyan: hex('#64d2ff'), amber: hex('#f5b851'), red: hex('#ff6b6b'), green: hex('#72efdd'), quiet: hex('#4c566a'), brand: hex('#d97757') };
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

const GRADIENT = [[76, 201, 240], [114, 239, 221], [245, 184, 81], [255, 107, 107]];
function shade(x) {
  const k = Math.min(GRADIENT.length - 2, Math.floor(x * (GRADIENT.length - 1)));
  return mix(GRADIENT[k], GRADIENT[k + 1], x * (GRADIENT.length - 1) - k);
}
// A hairline gauge. The mark shows where compaction starts and turns amber once the gauge reaches it.
function meter(pct, at = null) {
  const CELLS = 12, fill = (pct / 100) * CELLS, whole = Math.floor(fill), tick = at === null ? -1 : Math.round((at / 100) * (CELLS - 1));
  let out = '';
  for (let i = 0; i < CELLS; i++) {
    if (i === tick) out += pct >= at ? `${B}${T.amber}┃${R}` : `${T.label}╷${R}`;
    else if (i < whole) out += `${shade(i / (CELLS - 1))}━${R}`;
    else out += i === whole && fill - whole >= 0.45 ? `${shade(i / (CELLS - 1))}╸${R}` : `${T.quiet}─${R}`;
  }
  return out;
}

// The rows of the frame: a row whose two halves do not fit side by side is drawn as two.
function frameRows(width) {
  const inner = width - 4, indent = width < 60 ? 2 : 8;
  const row = (l, r = '') => `${T.chrome}│${R} ${pad(spread(l, r, inner), inner)} ${T.chrome}│${R}`;
  const rows = (left, right = []) => {
    const l = flow(left, 999).join(''), r = flow(right, 999).join('');
    if (!l && !r) return [];
    if (vis(l) + (r ? vis(r) + 2 : 0) <= inner) return [row(l, r)];
    const tail = !r ? [] : vis(r) <= inner - indent ? [' '.repeat(indent) + r] : flow(right, inner - indent).map((x) => ' '.repeat(indent) + x);
    return [...flow(left, inner, indent), ...tail].map((x) => row(x));
  };
  const border = (a, z, l, r) => {
    const left = cut(l, width - 6 - (r ? vis(r) + 3 : 0)), n = width - (left ? 5 : 2) - vis(left) - (r ? vis(r) + 3 : 0);
    return `${T.chrome}${a}${left ? `─${R} ${left} ${T.chrome}` : ''}${'─'.repeat(Math.max(1, n))}${R}${r ? ` ${r} ${T.chrome}─` : T.chrome}${z}${R}`;
  };
  return { inner, indent, row, rows, border };
}

function draw(input, columns, now) {
  const f = facts(input, now), width = clamp((columns || 84) - 4, 34, 120), { inner, indent, row, rows, border } = frameRows(width);
  const word = (x) => lab(x.padEnd(8)), t = CUSTOM.tasks, dots = (list) => list.filter(Boolean).map((x, i) => (i ? [DOT, x] : x));
  const name = `${severity(f)}\uf1b0${R} ${f.session ? val(f.session) : lab('unnamed session')}${CUSTOM.saved ? lab(` (${CUSTOM.saved})`) : ''}${CUSTOM.project ? ` ${lab('·')} ${lab(CUSTOM.project)}` : ''}`;
  const used = dots([f.tokens ? `${val(f.tokens)} ${lab('tokens')}` : '', f.cache === null ? '' : `${T.cyan}cache ${f.cache}%${R}`]);
  const usedText = flow(used, 999).join(''), usedTop = vis(name) + vis(usedText) + 10 <= width;
  const ctx = f.pct === null ? word('context') + lab('not measured yet')
    : `${word('context')}${meter(f.pct, CUSTOM.compact?.at ?? null)} ${calm(ctxCol(f))}${String(f.pct).padStart(3)}%${R}${mark(f)}`;
  const week = f.week ? `${word('week')}${meter(f.week.pct)} ${calm(weekCol(f))}${String(f.week.pct).padStart(3)}%${R}` : word('week') + (f.more.length ? '' : lab('no usage data'));
  const tail = dots([...f.more.map(limitText), f.reset === null ? '' : `${lab('resets in')} ${val(spaced(f.reset))}`]);
  const pill = t?.needYou > 0 ? `\x1b[48;2;58;44;22m\x1b[38;2;255;209;122m ${t.needYou} need you ${R}` : '';
  const list = models(f).map((x, i) => (i ? x : word('models') + x)), counts = index();
  const listRows = vis(flow(list, 999).join('')) + vis(flow(counts, 999).join('')) + 2 <= inner ? rows(list, counts) : [...even(list, inner, indent).map((x) => row(x)), ...rows(counts)];
  const br = branch(lab('branch')), whole = [val(f.folder), br ? `${lab('(')}${br}${lab(')')}` : ''].filter(Boolean).join(' '), fits = vis(whole) + 10 <= width;
  return [
    border('╭', '╮', name, usedTop ? usedText : ''),
    ...rows([ctx, ...dots([mode(), rule(f)]), ...(usedTop ? [] : used)], [pill, t ? lab(`${t.open} tasks`) : '']),
    ...rows([week, ...tail], CUSTOM.account ? [lab(CUSTOM.account)] : []),
    ...listRows,
    ...(fits || !br ? [] : rows([br])),
    border('╰', '╯', fits ? whole : val(f.folder), ''),
  ];
}

let text = '';
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, Number(process.env.COLUMNS), now).join('\n'));
