import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SAMPLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'sample-session.json'), 'utf8'));
const LOOKS = ['minion-god', 'moonlit', 'timeblock'], START = 1796040000000;
const clean = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
function run(look, input, frame = 0, env = {}, cwd = ROOT) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'looks', look, 'statusline.mjs')], { input: typeof input === 'string' ? input : JSON.stringify(input), cwd, encoding: 'utf8', env: { ...process.env, TZ: 'UTC', STATUSLINE_NOW: String(START + frame * 1000), ...env } });
  assert.equal(r.status, 0, `${look}: ${r.stderr}`);
  return r.stdout;
}
const edit = (fn) => { const s = structuredClone(SAMPLE); fn(s); return s; };
const left = (pct) => edit((s) => { s.context_window.remaining_percentage = pct; });
const pi = (look) => import(path.join(ROOT, 'looks', look, 'pi.ts'));

for (const look of LOOKS) {
  test(`${look}: every input draws without a broken value`, () => {
    for (const input of [SAMPLE, '', '{}', 'null', '[]', 'x{', left(null), left(0), left(100), left(-40), edit((s) => { s.context_window.current_usage = null; s.rate_limits = null; }), edit((s) => { s.model.display_name = 7; s.workspace.current_dir = 5; s.cwd = 5; s.rate_limits.five_hour.used_percentage = 'x'; })]) {
      assert.doesNotMatch(clean(run(look, input)), /undefined|NaN|null|\[object|-\d+%/);
    }
  });
  test(`${look}: it is no wider than its README says`, () => {
    for (let frame = 0; frame < 12; frame++) for (const pct of [51.3, 5]) for (const line of clean(run(look, left(pct), frame)).split('\n')) assert.ok([...line].length + (line.includes('⚡') ? 1 : 0) <= (look === 'minion-god' ? (pct === 5 ? 99 : 82) : 61), `${look} ${pct} ${[...line].length}`);
  });
  test(`${look}: each second draws the next frame`, () => {
    assert.ok(new Set(Array.from({ length: 28 }, (_, i) => run(look, SAMPLE, i))).size >= 10);
  });
  test(`${look}: the fill grows with the context and changes colour when it is nearly full`, () => {
    const filled = (pct) => (clean(run(look, left(pct))).match(/[━▰]/g) ?? []).length;
    assert.ok(filled(90) < filled(60) && filled(60) < filled(25));
    const colour = (pct) => run(look, left(pct)).match(/\x1b\[38;2;([0-9;]+)m[━▰]/)[1];
    assert.equal(new Set([colour(60), colour(20)]).size, 2);
  });
  test(`${look}: names cannot send control characters, and nothing about the machine is printed`, () => {
    const out = run(look, edit((s) => { s.model.display_name = 'x\x1b[2Jy\x07\tz'; s.workspace.current_dir = '/a\x1b]0;title\x07/b'; })).replace(/\x1b\[[0-9;]*m/g, '');
    assert.doesNotMatch(out, /[\x00-\x09\x0b-\x1f]|title/);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'empty-')), bare = clean(run(look, '{}', 0, { HOME: dir }, dir));
    for (const word of [dir, path.basename(dir), os.userInfo().username]) assert.ok(!bare.includes(word), word);
  });
  test(`${look}: each made-up value can be left out`, () => {
    const code = fs.readFileSync(path.join(ROOT, 'looks', look, 'statusline.mjs'), 'utf8'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'custom-'));
    const block = code.match(/const CUSTOM = \{[\s\S]*?\n\};/)[0], keys = [...block.matchAll(/(\w+): /g)].map((m) => m[1]).filter((k) => !['name', 'used_percentage'].includes(k) || k === 'name');
    for (const key of [...new Set(keys)].filter((k) => k !== 'used_percentage' && k !== 'reserve')) {
      const copy = path.join(dir, 'look.mjs'); fs.writeFileSync(copy, code.replace(block, block.replace(/\n\};$/, `\n  ${key}: null,\n};`)));
      const r = spawnSync(process.execPath, [copy], { input: JSON.stringify(SAMPLE), encoding: 'utf8', env: { ...process.env, TZ: 'UTC', STATUSLINE_NOW: String(START) } });
      assert.equal(r.status, 0, `${key} ${r.stderr}`); assert.doesNotMatch(clean(r.stdout), /undefined|NaN|null/);
    }
  });
}
test('Timeblock repeats after 20 frames', () => {
  assert.equal(run('timeblock', SAMPLE, 0), run('timeblock', SAMPLE, 20));
  assert.notEqual(run('timeblock', SAMPLE, 0), run('timeblock', SAMPLE, 10));
});
for (const look of ['moonlit', 'timeblock', 'geddan']) test(`${look}: the Pi version draws at any width and moves`, async () => {
  const { draw } = await pi(look), usage = { tokens: 97400, contextWindow: 200000, percent: 48.7 };
  for (const width of [0, 5, 20, 34, 80]) for (const step of [0, 3]) {
    const lines = draw(usage, width, step);
    assert.ok(lines.every((l) => [...clean(l)].length <= width), `${look} ${width}`);
    assert.doesNotMatch(lines.join(''), /undefined|NaN/);
  }
  assert.equal(draw(undefined, 80, 0).length, look === 'geddan' ? 4 : 1);
  assert.ok(new Set(Array.from({ length: 20 }, (_, i) => draw(usage, 80, i).join('\n'))).size >= 3);
});
test('the broth in the pot rises with the context', async () => {
  const { draw } = await pi('geddan');
  const full = (percent) => (clean(draw({ tokens: 1, contextWindow: 2, percent }, 80, 0, {}).join('')).match(/█/g) ?? []).length;
  assert.ok(full(10) < full(55) && full(55) < full(100));
});
test('the dancer frames are complete', () => {
  const dir = path.join(ROOT, 'looks/geddan/frames'), clip = JSON.parse(fs.readFileSync(path.join(dir, 'clip.json'), 'utf8'));
  assert.equal(fs.readdirSync(path.join(dir, 'tool')).length, clip.workFrames);
  assert.equal(fs.readdirSync(path.join(dir, 'success')).length, clip.finishFrames);
});
test('the player repeats the work frames and ends once', async () => {
  const { CookingPlayer, COOKING_FPS } = await import(path.join(ROOT, 'looks/geddan/player.ts'));
  let now = 0; const shown = [], ticks = [];
  const renderer = { setTui() {}, dispose() {}, getRenderedFrame: () => null, listFrames: (s) => (s === 'tool' ? ['a', 'b', 'c'] : ['x', 'y']), showFrame: (_s, n) => { shown.push(n); return true; } };
  const player = new CookingPlayer(renderer, { now: () => now, every: (fn) => ticks.push(fn), cancel() { ticks.length = 0; } });
  player.setTui({ requestRender() {} }); player.startWork();
  for (let i = 1; i <= 4; i++) { now = Math.ceil((i * 1000) / COOKING_FPS); ticks.at(-1)(); }
  assert.deepEqual(shown.slice(-4), ['b', 'c', 'a', 'b']);
  player.complete(); now += 1000; ticks.at(-1)?.();
  assert.equal(shown.at(-1), 'y');
});
