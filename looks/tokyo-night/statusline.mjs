#!/usr/bin/env node
// Tokyo Night: two columns: the context, week and compaction gauges on the left, the models, folder and session on the right.

// Claude Code does not send these values. They are made up: connect your own data, or set a value to null to leave it out.
const CUSTOM = {
  compact: { auto: true, cut: 65, at: 60 },           // when your setup compacts the context, in % of the window
  models: [{ name: 'Fable', effort: 'high' }, { name: 'Opus 5.5' }, { name: 'Sonnet', effort: 'high' }, { name: 'Haiku 5.5' }],
  limits: [{ name: 'Fable week', used_percentage: 41, resets_at: 1796310000 }],
  project: 'storefront',
  branch: { name: 'main', ahead: 2 },
  tasks: { open: 18, needYou: 2 },
};

const R = '\x1b[0m', B = '\x1b[1m', ANSI = /\x1b\[[0-9;]*m/g;
const rgb = (c) => `\x1b[38;2;${c.join(';')}m`;
const hex = (h) => rgb([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const T = { chrome: hex('#565f89'), label: hex('#9aa5ce'), live: hex('#e6edf3'), cyan: hex('#7dcfff'), violet: hex('#bb9af7'), slate: hex('#3d59a1'), amber: hex('#e0af68'), red: hex('#f7768e'), green: hex('#9ece6a') };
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

// The model in use with the first letter of its effort, then the other models, or only how many there are.
function router(f, tight = false) {
  const rest = (CUSTOM.models ?? []).filter((m) => m && m.name !== f.model);
  const head = f.model ? `${T.cyan}✦${R} ${B}${T.live}${f.model}${R}${f.effort ? lab(`·${f.effort[0]}`) : ''}` : lab('no model yet');
  if (tight) return rest.length ? `${head} ${lab(`+${rest.length}`)}` : head;
  return head + rest.map((m) => `  ${lab(m.name)}`).join('');
}
const routerFit = (f, w) => (vis(router(f)) + vis(place(f)) + 2 <= w ? router(f) : router(f, true));

const place = (f) => [lab(f.folder), branch(`${T.chrome}⑂${R}`)].join(' ').trim();
const session = (f) => `${f.session ? val(f.session) : lab('unnamed session')}${CUSTOM.project ? ` ${T.chrome}·${R} ${T.violet}${CUSTOM.project}${R}` : ''}`;
const tasks = () => (CUSTOM.tasks ? `${lab(`${CUSTOM.tasks.open} tasks`)}${CUSTOM.tasks.needYou > 0 ? ` ${T.chrome}·${R} ${T.amber}${CUSTOM.tasks.needYou} need you${R}` : ''}` : '');

function ctxSeg(f, gauge) {
  if (f.pct === null) return lab('ctx —');
  const used = `${f.tokens ? ` ${lab(f.tokens)}` : ''}${f.cache === null ? '' : `${T.chrome}·${R}${T.cyan}${f.cache}%${R}`}`;
  return `${lab('ctx')} ${gauge(f.pct, ctxCol(f))} ${ctxCol(f)}${f.pct}%${R}${mark(f) || used}`;
}

// The week, then the other limits and the next reset as far as the room goes.
function weekSeg(f, gauge, room, word = 'wk') {
  const head = f.week ? `${lab(word)} ${gauge(f.week.pct, weekCol(f))} ${weekCol(f)}${f.week.pct}%${R}` : lab(f.more.length ? word.trimEnd() : `${word} —`);
  const reset = f.reset === null ? '' : lab(` ↺${spaced(f.reset).replace(' ', '')}`);
  let out = head;
  for (const x of f.more) {
    const next = ` ${lab(x.name.replace('-hour', 'h').slice(0, 3).trim().toLowerCase())} ${level(x.pct, 70, 90)}${x.pct}%${R}`;
    if (vis(out) + vis(next) + vis(reset) <= room) out += next;
  }
  return vis(out) + vis(reset) <= room ? out + reset : out;
}

const compactMode = () => (CUSTOM.compact.auto ? lab('auto') : `${T.amber}manual${R}`);

function draw(input, columns, now) {
  const f = facts(input, now), LEFT = 34, RIGHT = 44, g = (p, c) => bar(p, 8, c, '▰', '▱'), c = CUSTOM.compact;
  const cutBar = c ? `${T.violet}${'▰'.repeat(clamp(Math.round((c.cut / 100) * 8), 0, 8))}${T.slate}${'▰'.repeat(8 - clamp(Math.round((c.cut / 100) * 8), 0, 8))}${R}` : '';
  const mem = c ? `${lab('mem')} ${cutBar} ${T.live}${String(c.cut).padStart(3)}%${R} ${lab('at')} ${T.slate}${c.at}%${R} ${compactMode()}` : '';
  const left = [ctxSeg(f, g), weekSeg(f, g, LEFT - 1, 'wk '), mem].map((s) => pad(` ${s}`, LEFT));
  const here = vis(place(f)) <= RIGHT ? place(f) : place({ ...f, folder: f.folder.split('/').pop() });
  const right = [cut(router(f, true), RIGHT), cut(here, RIGHT), spread(vis(session(f)) + vis(tasks()) + 2 <= RIGHT ? session(f) : session(f).split(` ${T.chrome}·`)[0], tasks(), RIGHT)];
  return left.map((l, i) => `${l}${T.chrome}│${R} ${right[i]}`);
}

let text = '';
for await (const chunk of process.stdin) text += chunk;
let input = {};
try { input = JSON.parse(text) ?? {}; } catch { /* nothing to draw from yet */ }
if (typeof input !== 'object' || Array.isArray(input)) input = {};
const now = Number(process.env.STATUSLINE_NOW) || Date.now(); // the pictures fix the clock
console.log(draw(input, Number(process.env.COLUMNS), now).join('\n'));
