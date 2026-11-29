#!/usr/bin/env node
// Bright: a table of eight rows in whole words: a label and three columns divided by lines. A narrow terminal gets the same rows without columns.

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
const T = { chrome: hex('#7a8290'), label: hex('#b8c0cc'), live: hex('#ffffff'), cyan: hex('#7dcfff'), amber: hex('#f0b860'), red: hex('#ff7a8a'), green: hex('#9ece6a'), brand: hex('#d97757') };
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

const bar = (pct, w, col, on, off) => {
  const f = clamp(Math.round((pct / 100) * w), 0, w);
  return `${col}${on.repeat(f)}${R}${T.chrome}${off.repeat(w - f)}${R}`;
};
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

const limitText = (x) => `${lab(x.name)} ${calm(level(x.pct, 70, 90))}${x.pct}%${R}`;

function table(f) {
  const gauge = (pct, col) => `${bar(pct, 10, col, '▰', '▱')} ${col}${pct}%${R}`, c = CUSTOM.compact, t = CUSTOM.tasks, ms = models(f);
  const need = t?.needYou > 0 ? `${DOT}${T.amber}${t.needYou} need you${R}` : '';
  const ctx = f.pct === null ? [lab('not measured yet')] : [gauge(f.pct, ctxCol(f)) + mark(f), f.tokens ? `${val(f.tokens)} ${lab('tokens')}` : '', f.cache === null ? '' : `${lab('cache')} ${val(`${f.cache}%`)}`];
  const week = !f.week && !f.more.length ? [lab('no usage data')] : [f.week ? gauge(f.week.pct, weekCol(f)) : '', f.more.map(limitText).join(DOT), f.reset === null ? '' : `${lab('resets')} ${val(spaced(f.reset))}`];
  return [
    ['context', ctx], ['week', week],
    ['session', [(f.session ? val(f.session) : lab('unnamed session')) + (CUSTOM.saved ? lab(` (${CUSTOM.saved})`) : ''), CUSTOM.project ? lab(CUSTOM.project) : '', t ? lab(`${t.open} tasks`) + need : '']],
    ['folder', [lab(f.folder), branch(lab('branch')), '']],
    ['models', ms.length > 1 ? [ms[0], ms[1], ms.slice(2).join('  ')] : [ms[0] ?? '']],
    ['compaction', c ? [c.auto ? val('auto') : `${T.amber}manual${R}`, `${lab('cut')} ${val(`${c.cut}%`)} ${lab('at')} ${val(`${c.at}%`)}`, ''] : []],
    ['index', (CUSTOM.index ?? []).map(lab)],
    ['account', CUSTOM.account ? [lab(CUSTOM.account)] : []],
  ].filter(([, cells]) => cells.some((x) => vis(x)));
}

function draw(input, columns, now) {
  const f = facts(input, now), width = clamp((columns || 84) - 4, 34, 120), rows = table(f), LABEL = 11, line = ` ${T.chrome}│${R} `;
  const w = [30, 34, 24].map((cap, i) => Math.min(cap, Math.max(0, ...rows.filter(([, c]) => c.length > 1).map(([, c]) => vis(c[i] ?? '')))));
  if (w[0] + w[1] + w[2] > width - 1 - LABEL - 9) {
    const items = (c) => c.filter((x) => vis(x)).map((x, i) => (i ? [DOT, x] : x));
    if (width < 60) return rows.flatMap(([word, c]) => { const [first, ...rest] = items(c); return flow([`${lab(word)} ${first}`, ...rest], width - 1, 2).map((l) => ` ${l}`); });
    return rows.flatMap(([word, c]) => flow(items(c), width - LABEL - 4).map((l, i) => ` ${lab((i ? '' : word).padEnd(LABEL))}${line}${l}`));
  }
  return rows.map(([word, c]) => {
    const head = ` ${lab(word.padEnd(LABEL))}${line}`;
    if (c.length === 1) return head + cut(c[0], width - LABEL - 4);
    return `${head}${pad(c[0], w[0])}${line}${pad(c[1] ?? '', w[1])}${line}${cut(c[2] ?? '', w[2])}`.trimEnd();
  });
}

let text = '';
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, Number(process.env.COLUMNS), now).join('\n'));
