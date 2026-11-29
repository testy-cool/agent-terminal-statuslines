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
test('a weekly limit warms from half and a 5-hour limit from 70%', () => {
  const colour = (key, name, pct) => { const s = structuredClone(SAMPLE); s.rate_limits[key].used_percentage = pct; return run(JSON.stringify(s), 84).split('\n').find((l) => clean(l).includes(`│ ${name} `)).match(/\x1b\[1m\x1b\[38;2;([0-9;]+)m *\d+%/)[1]; };
  const GREY = '200;200;200', AMBER = '224;175;104', RED = '247;118;142';
  assert.deepEqual([49, 50, 79, 80].map((p) => colour('seven_day', 'week', p)), [GREY, AMBER, AMBER, RED]);
  assert.deepEqual([69, 70, 90].map((p) => colour('five_hour', '5-hour', p)), [GREY, AMBER, RED]);
});

const COLS = (l) => [...l].reduce((n, ch) => n + (/[\u3041-\ua4cf\uac00-\ud7a3]|\p{Emoji_Presentation}/u.test(ch) ? 2 : 1), 0);
const edit = (fn) => { const s = structuredClone(SAMPLE); fn(s); return JSON.stringify(s); };
test('wide names keep the frame straight and control characters never reach the terminal', () => {
  for (const name of ['日本語の長い名前セッション', 'ship it 🚀🚀', 'a\tb\x07c', 'x\x1b[2Jy', 'x\x1b]0;title\x07y', 'one\ntwo\rthree']) {
    for (const columns of [60, 84, 124]) {
      const out = run(edit((s) => { s.session_name = name; s.workspace.current_dir = `/a/b/${name}`; s.model.display_name = name; }), columns);
      assert.deepEqual([...new Set(lines(out).map(COLS))], [columns - 4], name);
      assert.doesNotMatch(out.replace(/\x1b\[[0-9;]*m/g, ''), /[\x00-\x09\x0b-\x1f]|title/);
    }
  }
});
test('odd values draw a frame instead of failing', () => {
  for (const fn of [(s) => { s.workspace.current_dir = 5; s.cwd = 5; }, (s) => { s.session_name = {}; }, (s) => { s.rate_limits.seven_day.resets_at = 9e12; }, (s) => { s.rate_limits.seven_day.resets_at = 1e300; }, (s) => { s.context_window.used_percentage = 250; }, (s) => { s.context_window.used_percentage = -5; }]) {
    const out = lines(run(edit(fn), 84));
    assert.deepEqual([...new Set(out.map(COLS))], [80]);
    assert.doesNotMatch(out.join('\n'), /undefined|NaN|null|250%|-5%/);
  }
});
test('the panels part at 108 columns and the widest frame is 120', () => {
  const panels = (c) => lines(run(JSON.stringify(SAMPLE), c))[0].split('╭').length - 1;
  assert.deepEqual([107, 108].map(panels), [1, 2]);
  assert.equal([...lines(run(JSON.stringify(SAMPLE), 300))[0]].length, 120);
});
test('it shows the cache, the tokens, the resets, the graph and the pace', () => {
  const out = lines(run(JSON.stringify(SAMPLE), 84)).join('\n');
  for (const text of ['cache 90%', '97k tokens', 'reset Dec 3 15:00 · 5-hour reset 15:00', 'over Tue 22:23', '48%', '⣿', '2 need you']) assert.ok(out.includes(text), text);
  assert.equal((out.match(/[╷┃]/g) ?? []).length, 4);
});
test('a mostly cached context stays calm until 80% and an uncached one does not', () => {
  const colour = (pct, read) => run(edit((s) => { s.context_window.used_percentage = pct; s.context_window.current_usage = { input_tokens: 100 - read, cache_creation_input_tokens: 0, cache_read_input_tokens: read }; }), 84).split('\n').find((l) => clean(l).includes('│ context ')).match(/\x1b\[1m\x1b\[38;2;([0-9;]+)m *\d+%/)[1];
  assert.deepEqual([colour(70, 95), colour(80, 95), colour(70, 50), colour(50, 50), colour(20, 50)], ['200;200;200', '247;118;142', '247;118;142', '224;175;104', '200;200;200']);
});
test('a 5-hour limit has a rate only from its first hour', () => {
  const row = (min) => lines(run(edit((s) => { s.rate_limits.five_hour.resets_at = 1796040000 + (300 - min) * 60; }), 84)).find((l) => l.includes('│ 5-hour '));
  assert.doesNotMatch(row(45), /%\/hour/); assert.match(row(61), /%\/hour/);
});
test('it prints no path of its own when a session has a name but no folder', () => {
  const out = clean(run('{"session_name":"x"}', 124));
  for (const word of [os.homedir(), os.userInfo().username, process.cwd(), path.basename(process.cwd())]) assert.ok(!out.includes(word), word);
});
