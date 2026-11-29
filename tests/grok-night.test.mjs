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
