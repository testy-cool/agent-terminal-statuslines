# Grok Night Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use aws-subagent-driven-development (recommended) or aws-executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first look of the gallery, Grok Night, with its picture and README, so the owner can judge the format before eleven more looks follow it.

**Architecture:** `looks/grok-night/statusline.mjs` reads Claude Code's JSON from standard input and prints the colored frame. `tools/draw.py` turns colored text into a picture, one terminal cell at a time. The look and the drawing tool know nothing about each other, so later looks reuse the tool.

**Tech Stack:** Node 22 without packages, `node:test`, Python 3 with Pillow, fontTools and wcwidth through `uv run`.

**Status:** Built on 2026-11-29. The repository's files replace the code blocks below. A review of this plan changed the week colors, the handling of wide and control characters, and the tests.

**Scope:** This plan covers step 1 of the spec's order of work. The seven other still looks, the four animated looks and the testy.cool page each get their own plan after the owner has seen Grok Night.

## Research Summary

### Existing Knowledge
- Spec: `docs/specs/2026-11-29-agent-terminal-statuslines-design.md`, approved 2026-11-29.
- Claude Code cuts a status line at four columns less than `COLUMNS`.
- Claude Code sends no task, index, account or compaction values, and gives no name to a second weekly limit. The look holds made-up values for them in one `CUSTOM` block.
- `used_percentage` and `current_usage` can be null early in a session.

### File Snapshots
| File | Key symbols | Pattern | Lines |
|------|-------------|---------|-------|
| `tones.mjs` in the private footer (read-only source) | `LAYOUTS.panels`, `facts`, `forecast`, `pace`, `ctxHeat` | pure drawing functions over a facts object | 566 |
| `README.md` in this repository | title and one sentence | prose | 3 |

### Domain Model
- Entities: session input (Claude Code's JSON), custom values, facts, panel, picture.
- Relationships: input and custom values make facts; facts make two panels; panels make lines; the drawing tool makes a picture from lines.
- Patterns: pure functions, with the clock passed in as `now`.

### Gap Analysis
- Create: `sample-session.json` (21 lines), `looks/grok-night/statusline.mjs` (197), `tests/grok-night.test.mjs` (47), `tools/draw.py` (81), `tests/test_draw.py` (43), the look's `README.md`, two pictures, `LICENSE`, `THIRD_PARTY.md`.
- Modify: `README.md`, to list the look.
- Risks: the spec requires one file per look, so `statusline.mjs` is larger than the 50 lines a task should add. A reader's agent needs the whole look in one link, so the file stays whole. Every function in it is under 50 lines.
- Evidence: the code below ran before it was written here. The look's five tests pass and fail on five broken copies. The drawing tool's five tests pass.

---

### Task 1: Sample session

**Files:**
- Create: `sample-session.json`

- [ ] **Step 1: Run a check that fails because the file is missing**

Run: `node -e "const s=JSON.parse(require('fs').readFileSync('sample-session.json'));if(!s.context_window.remaining_percentage)process.exit(1)"`
Expected: FAIL with `ENOENT`

- [ ] **Step 2: Create the file**

````json
{
  "session_id": "00000000-0000-4000-8000-000000000000",
  "session_name": "checkout rewrite",
  "cwd": "/home/dev/projects/storefront",
  "model": { "id": "claude-opus-5-5", "display_name": "Opus 5.5" },
  "workspace": { "current_dir": "/home/dev/projects/storefront", "project_dir": "/home/dev/projects/storefront", "added_dirs": [] },
  "version": "2.1.332",
  "context_window": {
    "total_input_tokens": 97400, "total_output_tokens": 1200, "context_window_size": 200000,
    "used_percentage": 48.7, "remaining_percentage": 51.3,
    "current_usage": { "input_tokens": 1400, "output_tokens": 1200, "cache_creation_input_tokens": 8000, "cache_read_input_tokens": 88000 }
  },
  "effort": { "level": "high" },
  "rate_limits": {
    "five_hour": { "used_percentage": 34, "resets_at": 1796050800 },
    "seven_day": { "used_percentage": 73, "resets_at": 1796310000 }
  }
}
````

- [ ] **Step 3: Run the check from step 1 again**

Expected: exit 0

- [ ] **Step 4: Commit**

```bash
git add sample-session.json
git commit -m "Give every look the same made-up session to draw"
```

### Task 2: The look

**Files:**
- Create: `looks/grok-night/statusline.mjs`
- Test: `tests/grok-night.test.mjs`

- [ ] **Step 1: Write the test**

````js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCRIPT = path.join(ROOT, 'looks/grok-night/statusline.mjs');
const SAMPLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'sample-session.json'), 'utf8'));
const clean = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
function run(input, columns, env = {}) {
  const r = spawnSync('node', [SCRIPT], { input, encoding: 'utf8', env: { ...process.env, TZ: 'UTC', STATUSLINE_NOW: '1796040000000', COLUMNS: String(columns), ...env } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}
const lines = (out) => clean(out).trimEnd().split('\n');
const withPct = (pct) => { const s = structuredClone(SAMPLE); s.context_window.used_percentage = pct; return JSON.stringify(s); };

test('every input draws a closed frame that fits the terminal', () => {
  for (const input of [JSON.stringify(SAMPLE), withPct(96), '', '{}', 'null', '[]', 'x{', '{"model":{"display_name":"Opus"}}', '{"context_window":{"used_percentage":null,"current_usage":null}}']) {
    for (const columns of [60, 80, 100, 120]) {
      const out = lines(run(input, columns));
      assert.deepEqual([...new Set(out.map((l) => [...l].length))], [columns - 4]);
      assert.doesNotMatch(out.join('\n'), /undefined|NaN|null/);
      assert.ok(out[0].startsWith('╭') && out.at(-1).endsWith('╯'));
    }
  }
});
test('the context meter fills with the context', () => {
  const filled = (pct) => [...lines(run(withPct(pct), 84)).find((l) => l.includes('context '))].filter((c) => c === '▰').length;
  assert.ok(filled(5) < filled(40) && filled(40) < filled(90));
});
test('a limit that runs out before its reset says when, and one that lasts does not', () => {
  const week = (pct) => { const s = structuredClone(SAMPLE); s.rate_limits.seven_day.used_percentage = pct; return lines(run(JSON.stringify(s), 84)).find((l) => /│ week /.test(l)); };
  assert.match(week(90), /over (Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d\d:\d\d/);
  assert.doesNotMatch(week(10), /over/);
});
test('the two panels stand side by side from 108 columns', () => {
  assert.equal((lines(run(JSON.stringify(SAMPLE), 124))[0].match(/╭/g)).length, 2);
  assert.equal((lines(run(JSON.stringify(SAMPLE), 84))[0].match(/╭/g)).length, 1);
});
test('it prints nothing about the machine it runs on', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
  const out = clean(run('{}', 124, { HOME: home }));
  for (const word of [home, os.homedir(), os.userInfo().username, os.hostname(), process.cwd()]) assert.ok(!out.includes(word), word);
});
````

- [ ] **Step 2: Run the test to see it fail**

Run: `node --test tests/grok-night.test.mjs`
Expected: FAIL, five tests, because `statusline.mjs` does not exist

- [ ] **Step 3: Create the look**

````js
#!/usr/bin/env node
// Grok Night: two framed panels in greys. What runs out (context, limits, models) is on the left and the rest on the right.
// Under 104 columns the two panels become one frame. Icons need a Nerd Font.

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
const vis = (s) => [...s.replace(ANSI, '')].length;
const two = (n) => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Cut a coloured string to w columns.
function cut(s, w) {
  if (vis(s) <= w) return s;
  let out = '', n = 0;
  for (const part of s.split(/(\x1b\[[0-9;]*m)/)) {
    if (part.startsWith('\x1b[')) { out += part; continue; }
    for (const ch of part) { if (n >= w - 1) return `${out}${R}…`; out += ch; n++; }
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
function meter(pct, cells, at, whole) {
  const full = Math.round((pct / 100) * cells), mark = at === null ? -1 : Math.round((at / 100) * (cells - 1));
  let out = '';
  for (let i = 0; i < cells; i++) {
    out += i === mark ? (pct >= at ? `${B}${T.amber}┃${R}` : `${T.label}╷${R}`)
      : i < full ? `${whole ?? heat(i / (cells - 1))}▰${R}` : `${T.track}▱${R}`;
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
  if (!(x.pct > 0) || x.pct >= 100 || past < unit / 2) return { pace, notes: [] };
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
    : { name, pct: Math.round(clamp(x.used_percentage, 0, 100)), reset: num(x.resets_at) === null ? null : x.resets_at * 1000 });
  const pct = num(cw.used_percentage), dir = input.workspace?.current_dir ?? input.cwd ?? '';
  return {
    now, pct: pct === null ? null : Math.round(clamp(pct, 0, 100)), tokens, cache: tokens > 0 ? Math.round((100 * read) / tokens) : null,
    limits: [limit('week', rl.seven_day), limit('5-hour', rl.five_hour), ...(CUSTOM.limits ?? []).map((x) => limit(x.name, x))].filter(Boolean),
    model: input.model?.display_name ?? '', effort: input.effort?.level ?? '', session: input.session_name ?? '',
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

const level = (pct, warn, crit) => (pct >= crit ? T.red : pct >= warn ? T.amber : null);

function models(f, w) {
  const list = CUSTOM.models ?? (f.model ? [{ name: f.model }] : []);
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
  const gauge = (name, pct, col, at, whole) => `${lab(name.padEnd(pad))} ${meter(pct, cells, at, whole)} ${B}${col ?? T.live}${String(pct).padStart(2)}%${R}`;
  const ctx = f.pct === null ? `${lab('context'.padEnd(pad))} ${lab('not measured yet')}`
    : `${gauge('context', f.pct, hot >= 1 ? T.red : hot >= 0.75 ? T.amber : null, CUSTOM.compact?.at ?? null, heat(hot))}${f.tokens ? `  ${val(f.tokens >= 1e6 ? `${(f.tokens / 1e6).toFixed(1)}M` : `${Math.round(f.tokens / 1000)}k`)} ${lab('tokens')}` : ''}`;
  const lims = f.limits.map((x) => {
    const o = outlook(x, f.now);
    return [[gauge(x.name, x.pct, level(x.pct, 70, 90), o.pace), ...o.notes].join('  ')];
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
  const cols = [hot >= 1 ? T.red : hot >= 0.75 ? T.amber : null, ...f.limits.slice(0, 1).map((x) => level(x.pct, 70, 90))];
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
````

- [ ] **Step 4: Run the test**

Run: `chmod +x looks/grok-night/statusline.mjs && node --test tests/grok-night.test.mjs`
Expected: `# pass 5`, `# fail 0`

- [ ] **Step 5: See the tests fail when an effect is missing**

Run each change on a copy, run the test, then restore the file. Each run must fail:
- `const full = Math.round((pct / 100) * cells)` becomes `const full = 5`
- `if (left < x.reset - now) {` becomes `if (false) {`
- `(columns || 84) - 4` becomes `84 - 4`
- `if (width < 104)` becomes `if (width < 999)`
- `input.cwd ?? ''` becomes `input.cwd ?? process.cwd()`

- [ ] **Step 6: Commit**

```bash
git add looks/grok-night/statusline.mjs tests/grok-night.test.mjs
git commit -m "Draw the Grok Night status line from Claude Code's own data"
```

### Task 3: The drawing tool

Tasks 2 and 3 do not depend on each other.

**Files:**
- Create: `tools/draw.py`
- Test: `tests/test_draw.py`

- [ ] **Step 1: Write the test**

````python
import os, sys, unittest
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools'))
import draw


def column(img, x, row):
    """Pixels of one terminal row at one x, as a set of colours."""
    top = draw.PAD * draw.SCALE + row * draw.CH
    return {img.getpixel((x, y)) for y in range(top, top + draw.CH)}


class Draw(unittest.TestCase):
    def test_borders_line_up_beside_fallback_glyphs(self):
        img = draw.draw('│⣿▰▱│\n│abcd│\n', 6)
        for col in (0, 5):
            x = draw.PAD * draw.SCALE + col * draw.CW + draw.CW // 2
            for row in (0, 1):
                self.assertEqual(column(img, x, row), {draw.FG}, (col, row))

    def test_a_wide_glyph_stays_in_its_cell(self):
        img = draw.draw(' \n', 2)
        left = draw.PAD * draw.SCALE + draw.CW
        spill = {img.getpixel((x, y)) for x in range(left, left + draw.CW) for y in range(img.height)}
        self.assertEqual(spill, {draw.BG})

    def test_a_two_column_glyph_takes_two_cells(self):
        img = draw.draw('⚡│\n', 3)
        x = draw.PAD * draw.SCALE + 2 * draw.CW + draw.CW // 2
        self.assertEqual(column(img, x, 0), {draw.FG})

    def test_a_glyph_no_font_has_stops_the_run(self):
        with self.assertRaises(SystemExit):
            draw.draw('\U0001F43E\n', 2)

    def test_background_colour_is_drawn(self):
        img = draw.draw('\x1b[48;2;200;10;10m  \x1b[0m\n', 2)
        self.assertIn((200, 10, 10), column(img, draw.PAD * draw.SCALE + 4, 0))


if __name__ == '__main__':
    unittest.main()
````

- [ ] **Step 2: Run the test to see it fail**

Run: `uv run -q --no-project --with pillow --with fonttools --with wcwidth python -I tests/test_draw.py`
Expected: FAIL with `ModuleNotFoundError: No module named 'draw'`

- [ ] **Step 3: Create the tool**

````python
"""Draw a status line's coloured text as a picture, one terminal cell at a time."""
import re, subprocess, sys
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
from wcwidth import wcwidth

FAMILIES = ['JetBrainsMono Nerd Font Mono', 'DejaVu Sans Mono', 'FreeMono', 'DejaVu Sans']
PX, SCALE, PAD = 14, 2, 20
SIZE = PX * SCALE
CW, CH = round(SIZE * 0.6), round(SIZE * 1.32)
BG, FG = (13, 13, 15), (200, 200, 200)
def font_file(family):
    out = subprocess.run(['fc-match', '-f', '%{family}|%{file}', f'{family}:style=Regular,Book'], capture_output=True, text=True).stdout
    if family not in out.split('|')[0]: raise SystemExit(f'font not installed: {family}')
    return out.split('|')[1]

FONTS = [font_file(f) for f in FAMILIES]
CMAPS = [set(TTFont(f).getBestCmap()) for f in FONTS]
LOADED = [ImageFont.truetype(f, SIZE) for f in FONTS]
BASE = round((CH - SIZE) / 2 + LOADED[0].getmetrics()[0] * SIZE / sum(LOADED[0].getmetrics()))

def cells(line):
    fg, bg, bold, out = FG, None, False, []
    for part in re.split(r'(\x1b\[[0-9;]*m)', line):
        m = re.fullmatch(r'\x1b\[([0-9;]*)m', part)
        if not m:
            out += [(ch, fg, bg, bold) for ch in part]; continue
        c = [int(x or 0) for x in m[1].split(';')]
        if c[0] == 0: fg, bg, bold = FG, None, False
        elif c[0] == 1: bold = True
        elif c[:2] == [38, 2]: fg = tuple(c[2:5])
        elif c[:2] == [48, 2]: bg = tuple(c[2:5])
    return out

def glyph(ch, fg, width, bold):
    """The character on its own transparent tile, scaled down when its ink is wider than the cell."""
    i = next((i for i, m in enumerate(CMAPS) if ord(ch) in m), None)
    if i is None: raise SystemExit(f'no font has U+{ord(ch):04X} {ch}')
    l, t, r, b = LOADED[i].getbbox(ch, anchor='ls')
    font = LOADED[i]
    if r - l > width and not 0x2500 <= ord(ch) <= 0x259F:
        font = ImageFont.truetype(FONTS[i], int(SIZE * width / (r - l)))
        l, t, r, b = font.getbbox(ch, anchor='ls')
    tile = Image.new('RGBA', (width, CH), (0, 0, 0, 0))
    x = max(0, (width - (r - l)) // 2 - l) if l < 0 or r > width else 0
    ImageDraw.Draw(tile).text((x, BASE), ch, font=font, fill=fg, anchor='ls', stroke_width=1 if bold and ch.isalnum() or bold and ch == '%' else 0, stroke_fill=fg)
    return tile

def box(d, x, y, ch, fg):
    """Box lines are drawn as lines, so borders join at every size."""
    cx, cy, w = x + CW // 2, y + CH // 2, SCALE
    n, s, e, o = {'─': '0011', '│': '1100', '├': '1110', '┤': '1101', '╷': '0100', '┃': '1100'}[ch] if ch in '─│├┤╷┃' else (0,) * 4
    if ch == '┃': w = SCALE * 2
    if ch in '╭╮╰╯':
        r, k = CW // 2, {'╭': (0, 1), '╮': (1, 1), '╰': (0, 0), '╯': (1, 0)}[ch]
        ox, oy = (cx - 2 * r if k[0] else cx), (cy if k[1] else cy - 2 * r)
        d.arc([ox, oy, ox + 2 * r + w - 1, oy + 2 * r + w - 1], {(0, 1): 180, (1, 1): 270, (0, 0): 90, (1, 0): 0}[k], {(0, 1): 270, (1, 1): 360, (0, 0): 180, (1, 0): 90}[k], fill=fg, width=w)
        d.rectangle([cx, cy + r, cx + w - 1, y + CH] if k[1] else [cx, y, cx + w - 1, cy - r], fill=fg)
        return
    if n == '1': d.rectangle([cx, y, cx + w - 1, cy + w - 1], fill=fg)
    if s == '1': d.rectangle([cx, cy, cx + w - 1, y + CH], fill=fg)
    if e == '1': d.rectangle([cx, cy, x + CW, cy + w - 1], fill=fg)
    if o == '1': d.rectangle([x, cy, cx, cy + w - 1], fill=fg)

def draw(text, columns):
    lines = [cells(l) for l in text.rstrip('\n').split('\n')]
    img = Image.new('RGB', (columns * CW + 2 * PAD * SCALE, len(lines) * CH + 2 * PAD * SCALE), BG)
    d = ImageDraw.Draw(img)
    for r, line in enumerate(lines):
        col, y = 0, PAD * SCALE + r * CH
        for ch, fg, bg, bold in line:
            w, x = max(1, wcwidth(ch)), PAD * SCALE + col * CW
            if bg: d.rectangle([x, y + 3, x + CW * w, y + CH - 4], fill=bg)
            if ch in '─│├┤╷┃╭╮╰╯': box(d, x, y, ch, fg)
            elif ch != ' ':
                g = glyph(ch, fg, CW * w, bold); img.paste(g, (x, y), g)
            col += w
    return img

if __name__ == '__main__':
    draw(sys.stdin.read(), int(sys.argv[1])).save(sys.argv[2])
````

- [ ] **Step 4: Run the test**

Run the command from step 2.
Expected: `Ran 5 tests`, `OK`

- [ ] **Step 5: Commit**

```bash
git add tools/draw.py tests/test_draw.py
git commit -m "Draw colored terminal text as a picture with aligned borders"
```

### Task 4: The pictures

Needs tasks 1 to 3.

**Files:**
- Create: `looks/grok-night/preview.png`, `looks/grok-night/preview-wide.png`

- [ ] **Step 1: Run a check that fails because the pictures are missing**

Run: `file looks/grok-night/preview.png looks/grok-night/preview-wide.png`
Expected: `cannot open`

- [ ] **Step 2: Draw both pictures**

```bash
export TZ=UTC STATUSLINE_NOW=1796040000000
for p in "84 80 preview" "124 120 preview-wide"; do
  set -- ${=p}
  COLUMNS=$1 node looks/grok-night/statusline.mjs < sample-session.json |
    uv run -q --no-project --with pillow --with fonttools --with wcwidth python -I tools/draw.py $2 looks/grok-night/$3.png
done
```

`${=p}` splits words in zsh. In bash, write `set -- $p`.

- [ ] **Step 3: Check the sizes**

Run the command from step 1.
Expected: `1440 x 524` and `2120 x 339`

- [ ] **Step 4: Open both pictures and look at them**

Borders must join, no text may be cut, and no name from a live session may appear.

- [ ] **Step 5: Commit**

```bash
git add looks/grok-night/preview.png looks/grok-night/preview-wide.png
git commit -m "Show what Grok Night looks like at 80 and 120 columns"
```

### Task 5: The look's README

Needs task 4.

**Files:**
- Create: `looks/grok-night/README.md`

- [ ] **Step 1: Run a check that fails**

Run: `grep -q 'custom framework' looks/grok-night/README.md`
Expected: FAIL, no such file

- [ ] **Step 2: Create the README**

````markdown
# Grok Night

![Grok Night at 80 columns](preview.png)

Two framed panels in greys. The left one holds what runs out (context, limits and models), and the right one holds the rest. Below 108 terminal columns they become one frame.

![Grok Night at 120 columns](preview-wide.png)

## Turn it on

Save `statusline.mjs`, then add this to `~/.claude/settings.json`:

```json
{ "statusLine": { "type": "command", "command": "node ~/.claude/statusline.mjs" } }
```

It needs Node 22 and a [Nerd Font](https://www.nerdfonts.com) for the icons.

## Connect your own data

Claude Code sends the context, the cache share, the 5-hour and weekly limits, the model, the effort, the session name and the folder. The values in `CUSTOM` at the top of the file come from a custom framework, and here they are made up:

- when the context is compacted
- the context over the last turns
- the other models and their efforts
- a weekly limit for one model
- the project, the branch and the age of the last save
- the index counts, the tasks and the account

Replace them with your own, or set a value to `null` to leave it out.

## How to read the meters

- The small tick on the context meter marks where compaction starts.
- The tick on a limit marks an even use of it so far.
- Beside a limit is your average rate, and when the limit runs out if that comes before its reset.
- A context at least 90% from the cache keeps its calm color until 80% of the window.

Most colors match the GrokNight theme of [xai-org/grok-build](https://github.com/xai-org/grok-build), whose accents come from Tokyo Night.
````

- [ ] **Step 3: Run the check from step 1 again**

Expected: exit 0

- [ ] **Step 4: Commit**

```bash
git add looks/grok-night/README.md
git commit -m "Tell readers which Grok Night values to replace with their own"
```

### Task 6: Licenses

**Files:**
- Create: `LICENSE`, `THIRD_PARTY.md`

- [ ] **Step 1: Run a check that fails**

Run: `grep -q 'MIT License' LICENSE && grep -q 'Apache-2.0' THIRD_PARTY.md`
Expected: FAIL, no such file

- [ ] **Step 2: Create both files**

`LICENSE` is the standard MIT text with `Copyright (c) 2026 testy-cool`. Copy it from https://github.com/testy-cool/mermaid-c4-zoom/blob/main/LICENSE.

````markdown
# Third-party material

The MIT license in `LICENSE` covers the code in this repository.

## Colors

- Grok Night: most colors match the GrokNight theme of [xai-org/grok-build](https://github.com/xai-org/grok-build), Apache-2.0. That theme takes its accents from Tokyo Night.
````

- [ ] **Step 3: Run the check from step 1 again**

Expected: exit 0

- [ ] **Step 4: Commit**

```bash
git add LICENSE THIRD_PARTY.md
git commit -m "Let readers reuse the code and credit the Grok Night colors"
```

### Task 7: The front page

Needs tasks 4 and 5.

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Run a check that fails**

Run: `grep -q 'looks/grok-night/preview.png' README.md`
Expected: exit 1

- [ ] **Step 2: Replace the file**

````markdown
# agent-terminal-statuslines

Status lines for terminal coding agents. Pick one from its picture, give its link to your agent, and ask for the same layout with your own data.

Each look is one file with made-up values at the top, and its README says which values to replace.

## Grok Night

[![Grok Night](looks/grok-night/preview.png)](looks/grok-night)
````

- [ ] **Step 3: Run the check from step 1 again**

Expected: exit 0

- [ ] **Step 4: Check the repository for private names**

Run: `git grep -n -i -f "$PRIVATE_NAMES"`, where `PRIVATE_NAMES` is a file outside the repository with one name per line.
Expected: exit 1, no match

- [ ] **Step 5: Commit, and show the owner both pictures before pushing**

```bash
git add README.md
git commit -m "Show Grok Night on the front page"
```
