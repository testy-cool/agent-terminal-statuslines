import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SAMPLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'sample-session.json'), 'utf8'));
const FIXED = ['cockpit', 'ribbon', 'rail', 'editorial'], FRAMED = ['frame', 'context-week'], LOOKS = [...FIXED, ...FRAMED, 'plain'];
const clean = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const COLS = (l) => [...l].reduce((n, ch) => n + (/[ぁ-꓏가-힣]|\p{Emoji_Presentation}/u.test(ch) ? 2 : 1), 0);
function run(look, input, columns, env = {}, cwd = ROOT) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'looks', look, 'statusline.mjs')], { input: typeof input === 'string' ? input : JSON.stringify(input), cwd, encoding: 'utf8', env: { ...process.env, TZ: 'UTC', STATUSLINE_NOW: '1796040000000', COLUMNS: String(columns), ...env } });
  assert.equal(r.status, 0, `${look}: ${r.stderr}`);
  return r.stdout;
}
const lines = (out) => clean(out).replace(/\n$/, '').split('\n');
const edit = (fn) => { const s = structuredClone(SAMPLE); fn(s); return s; };
const withPct = (pct) => edit((s) => { s.context_window.used_percentage = pct; });
const contextColour = (look, pct) => run(look, withPct(pct), 124).match(new RegExp(`\\x1b\\[38;2;([0-9;]+)m *${pct}%`))[1];

for (const look of LOOKS) {
  test(`${look}: every input draws, fits and prints no broken value`, () => {
    const inputs = [SAMPLE, withPct(96), '', '{}', 'null', '[]', 'x{', { model: { display_name: 'Opus' } }, { context_window: { used_percentage: null, current_usage: null } },
      edit((s) => { s.session_name = {}; s.workspace.current_dir = 5; s.cwd = 5; s.rate_limits.seven_day.resets_at = 9e15; s.context_window.used_percentage = 250; }),
      edit((s) => { s.session_name = '日本語の長い名前 🚀'; s.workspace.current_dir = `/a/b/${'d'.repeat(200)}`; })];
    for (const input of inputs) for (const columns of [60, 80, 84, 100, 120, 124, 200]) {
      const out = lines(run(look, input, columns)), widest = Math.max(...out.map(COLS));
      assert.ok(widest <= (FIXED.includes(look) ? 80 : Math.min(120, columns - 4)), `${columns}: ${widest}`);
      if (FRAMED.includes(look)) assert.deepEqual([...new Set(out.map(COLS))], [Math.min(120, columns - 4)]);
      assert.doesNotMatch(out.join('\n'), /undefined|NaN|null|\[object|250%/);
    }
  });
  test(`${look}: it shows what Claude Code sends`, () => {
    const out = lines(run(look, edit((s) => { s.session_name = 'zebra'; s.workspace.current_dir = '/x/y/z/quagga'; s.model.display_name = 'Okapi 9'; s.context_window.used_percentage = 37; s.rate_limits.seven_day.used_percentage = 58; }), 124)).join('\n');
    for (const text of ['zebra', 'quagga', 'Okapi 9', '37%', '58%', '97k', '90%']) assert.ok(out.includes(text), text);
  });
  test(`${look}: the gauge fills and the context number changes colour at 50% and 80%`, () => {
    const filled = (pct) => (clean(run(look, withPct(pct), 124)).match(/[▰━⣿■]/g) ?? []).length;
    assert.ok(filled(5) < filled(45) && filled(45) < filled(99));
    const [a, b, c, d, e] = [10, 49, 50, 79, 80].map((p) => contextColour(look, p));
    assert.equal(a, b); assert.equal(c, d); assert.equal(new Set([a, c, e]).size, 3);
  });
  test(`${look}: names cannot send control characters, and nothing about the machine is printed`, () => {
    const out = run(look, edit((s) => { s.session_name = 'x\x1b[2Jy\x07\tz\x1b]0;title\x07'; }), 84).replace(/\x1b\[[0-9;]*m/g, '');
    assert.doesNotMatch(out, /[\x00-\x09\x0b-\x1f]|title/);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'empty-')), bare = clean(run(look, '{"session_name":"x"}', 124, { HOME: dir }, dir));
    for (const word of [dir, path.basename(dir), os.userInfo().username]) assert.ok(!bare.includes(word), word);
  });
  test(`${look}: each made-up value can be left out`, () => {
    const file = path.join(ROOT, 'looks', look, 'statusline.mjs'), code = fs.readFileSync(file, 'utf8'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'custom-'));
    const block = code.match(/const CUSTOM = \{[\s\S]*?\n\};/)[0], keys = [...block.matchAll(/^ {2}(\w+): /gm)].map((m) => m[1]);
    const all = `const CUSTOM = { ${keys.map((k) => `${k}: null`).join(', ')} };`;
    for (const custom of [all, ...keys.map((k) => block.replace(/\n\};$/, `\n  ${k}: null,\n};`))]) {
      const copy = path.join(dir, 'look.mjs'); fs.writeFileSync(copy, code.replace(block, custom));
      const r = spawnSync(process.execPath, [copy], { input: JSON.stringify(SAMPLE), encoding: 'utf8', env: { ...process.env, TZ: 'UTC', COLUMNS: '84', STATUSLINE_NOW: '1796040000000' } });
      assert.equal(r.status, 0, `${custom.slice(-60)} ${r.stderr}`); assert.doesNotMatch(clean(r.stdout), /undefined|NaN|null/);
    }
  });
}
for (const look of LOOKS) test(`${look}: the week changes colour at 70% and 90%`, () => {
  const colour = (pct) => run(look, edit((s) => { s.context_window.current_usage = null; s.rate_limits.seven_day.used_percentage = pct; }), 124).match(new RegExp(`\\x1b\\[38;2;([0-9;]+)m *${pct}%`))[1];
  const [a, b, c, d, e] = [11, 69, 70, 89, 90].map(colour);
  assert.equal(a, b); assert.equal(c, d); assert.equal(new Set([a, c, e]).size, 3);
});
test('the edges of Rail and Editorial light up when something needs you', () => {
  for (const look of ['rail', 'editorial']) {
    const edge = (pct) => run(look, edit((s) => { s.context_window.used_percentage = pct; s.rate_limits.seven_day.used_percentage = 5; }), 84).split('\n')[1].match(/\x1b\[38;2;([0-9;]+)m▎/)[1];
    assert.equal(new Set([20, 60, 95].map(edge)).size, 3, look);
  }
});
test("Context and week's panels stand side by side from 100 columns", () => {
  assert.deepEqual([99, 100].map((c) => lines(run('context-week', SAMPLE, c))[0].split('╭').length - 1), [1, 2]);
});
test('the gauges of Frame and Context and week shade from cell to cell', () => {
  for (const [look, cell] of [['frame', '━'], ['context-week', '■']]) {
    const colours = [...run(look, withPct(95), 124).matchAll(new RegExp(`\\x1b\\[38;2;([0-9;]+)m${cell}`, 'g'))].map((m) => m[1]);
    assert.ok(new Set(colours).size >= 8, look);
  }
});
test('the wide looks show every limit', () => {
  for (const look of [...FRAMED, 'plain']) for (const text of ['Fable week', '41%', '5-hour', '34%', '3h 00m']) assert.ok(lines(run(look, SAMPLE, 124)).join('\n').includes(text), `${look} ${text}`);
});
test('a reset time in the far future is left out', () => {
  for (const look of LOOKS) {
    const code = fs.readFileSync(path.join(ROOT, 'looks', look, 'statusline.mjs'), 'utf8'), copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'far-')), 'look.mjs');
    fs.writeFileSync(copy, code.replace(/^  limits: .*$/m, '  limits: null,'));
    const draw = (resets_at) => clean(spawnSync(process.execPath, [copy], { input: JSON.stringify(edit((s) => { s.rate_limits = { seven_day: { used_percentage: 10, resets_at } }; })), encoding: 'utf8', env: { ...process.env, TZ: 'UTC', COLUMNS: '124', STATUSLINE_NOW: '1796040000000' } }).stdout);
    assert.match(draw(1796310000), /3d ?3h/, look);
    assert.doesNotMatch(draw(9e12), /\dd ?\d+h/, look);
  }
});
