import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCRIPT = path.join(ROOT, 'looks/starry-panels/statusline.mjs');
const SAMPLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'sample-session.json'), 'utf8'));
const START = 1796040000000;
const clean = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
const COLS = (l) => [...l].reduce((n, ch) => n + (/[ぁ-꓏가-힣]|\p{Emoji_Presentation}/u.test(ch) ? 2 : 1), 0);
function run(input, columns, { frame = 0, env = {}, cwd = ROOT, script = SCRIPT } = {}) {
  const r = spawnSync(process.execPath, [script], { input: typeof input === 'string' ? input : JSON.stringify(input), cwd, encoding: 'utf8', env: { ...process.env, TZ: 'UTC', COLUMNS: String(columns), STATUSLINE_NOW: String(START + frame * 1000), ...env } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}
const lines = (out) => clean(out).replace(/\n$/, '').split('\n');
const edit = (fn) => { const s = structuredClone(SAMPLE); fn(s); return s; };
const left = (pct) => edit((s) => { s.context_window.remaining_percentage = pct; });
const row = (out, name) => out.split('\n').find((l) => clean(l).includes(`│ ${name} `));
const colour = (out, name) => row(out, name).match(/\x1b\[1m\x1b\[38;2;([0-9;]+)m *\d+%/)[1];
const GREY = '200;200;200', EMBER = '255;140;40', WRATH = '235;60;50';

test('every input draws a closed frame that fits the terminal', () => {
  const inputs = [SAMPLE, left(5), left(null), left(-40), left(250), '', '{}', 'null', '[]', 'x{', edit((s) => { s.context_window.current_usage = null; s.rate_limits = null; }),
    edit((s) => { s.workspace.current_dir = 5; s.cwd = 5; s.model.display_name = {}; s.rate_limits.seven_day.resets_at = 9e15; }),
    edit((s) => { s.model.display_name = '日本語の長い名前 🚀'; s.workspace.current_dir = `/a/b/${'d'.repeat(200)}`; })];
  for (const input of inputs) for (const columns of [40, 60, 80, 84, 100, 111, 112, 124, 300]) {
    const out = lines(run(input, columns));
    assert.deepEqual([...new Set(out.map(COLS))], [Math.min(120, columns - 4)]);
    assert.doesNotMatch(out.join('\n'), /undefined|NaN|null|\[object|-\d+%|250%/);
    assert.ok(out[0].startsWith('╭') && out.at(-1).endsWith('╯'));
  }
});
test('the panels part at 112 columns', () => {
  assert.deepEqual([111, 112].map((c) => lines(run(SAMPLE, c))[0].split('╭').length - 1), [1, 2]);
});
test('each second draws the next frame, and only the empty parts of the bars move', () => {
  const frames = Array.from({ length: 28 }, (_, i) => run(SAMPLE, 84, { frame: i }));
  assert.ok(new Set(frames).size >= 10);
  const still = (f) => f.replace(/(?:\x1b\[38;2;(?:200;180;120|110;100;75)m[✦·]| )+(?=\x1b\[38;2;110;100;75m⟩)/g, '').replace(/over \w+ \d\d:\d\d/, 'over');
  assert.equal(new Set(frames.map(still)).size, 1); // the run-out time follows the clock
});
test('the bars do not twinkle in step', () => {
  const same = edit((s) => { s.rate_limits.five_hour.used_percentage = 41; s.rate_limits.seven_day.used_percentage = 41; });
  const bars = ['5-hour', 'week', 'Fable week'].map((n) => clean(row(run(same, 84), n)).match(/⟨.*⟩/)[0]);
  assert.equal(new Set(bars).size, 3);
});
test('the context bar fills with the context', () => {
  const filled = (pct) => (clean(row(run(left(pct), 84), 'context')).match(/━/g) ?? []).length;
  assert.ok(filled(95) < filled(60) && filled(60) < filled(25));
});
test('the bars warm at the percentages in the README', () => {
  const ctx = (used) => colour(run(left(100 - used * 0.835), 84), 'context');
  assert.deepEqual([64, 65, 79, 80].map(ctx), [GREY, EMBER, EMBER, WRATH]);
  const lim = (key, name, pct) => colour(run(edit((s) => { s.rate_limits[key].used_percentage = pct; }), 84), name);
  assert.deepEqual([49, 50, 79, 80].map((p) => lim('seven_day', 'week', p)), [GREY, EMBER, EMBER, WRATH]);
  assert.deepEqual([69, 70, 89, 90].map((p) => lim('five_hour', '5-hour', p)), [GREY, EMBER, EMBER, WRATH]);
});
test('a limit that runs out before its reset says when, and one that lasts does not', () => {
  const week = (pct) => clean(row(run(edit((s) => { s.rate_limits.seven_day.used_percentage = pct; }), 84), 'week'));
  assert.match(week(90), /over (Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d\d:\d\d/);
  assert.doesNotMatch(week(10), /over/);
});
test('no percentage is cut at any width', () => {
  const full = edit((s) => { s.context_window.remaining_percentage = 5; s.rate_limits.five_hour.used_percentage = 100; s.rate_limits.seven_day.used_percentage = 100; });
  for (let columns = 40; columns <= 130; columns++) assert.equal((clean(run(full, columns)).match(/100%/g) ?? []).length, 3, String(columns));
});
test('it shows what Claude Code sends', () => {
  const out = lines(run(edit((s) => { s.workspace.current_dir = '/x/y/z/quagga'; s.model.display_name = 'Okapi 9'; }), 84)).join('\n');
  for (const text of ['Okapi 9 high', 'quagga', '97k tokens', 'cache 90%', '34%', '73%', 'reset Dec 3 15:00', '5-hour reset 15:00', '⣿']) assert.ok(out.includes(text), text);
});
test('names cannot send control characters, and nothing about the machine is printed', () => {
  const out = run(edit((s) => { s.model.display_name = 'x\x1b[2Jy\x07\tz'; s.workspace.current_dir = '/a\x1b]0;title\x07/b'; }), 84);
  assert.doesNotMatch(clean(out), /[\x00-\x09\x0b-\x1f]|title/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'empty-')), bare = clean(run('{}', 124, { env: { HOME: dir }, cwd: dir }));
  for (const word of [dir, path.basename(dir), os.homedir(), os.userInfo().username, os.hostname()]) assert.ok(!bare.includes(word), word);
});
test('each made-up value can be left out, and only that one goes', () => {
  const code = fs.readFileSync(SCRIPT, 'utf8'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'custom-')), copy = path.join(dir, 'look.mjs');
  const block = code.match(/const CUSTOM = \{[\s\S]*?\n\};/)[0], keys = ['name', 'history', 'limits', 'workers', 'branch', 'lastCommit', 'swept'];
  const shown = { name: 'MINION-GOD', history: '⣿', limits: 'Fable week', workers: 'rules over', branch: 'main', lastCommit: 'last commit', swept: 'brain swept' };
  for (const set of [...keys.map((k) => [k]), keys]) {
    fs.writeFileSync(copy, code.replace(block, block.replace(/\n\};$/, `\n  ${set.map((k) => `${k}: null`).join(', ')},\n};`)));
    for (const columns of [84, 124]) {
      const out = lines(run(SAMPLE, columns, { script: copy }));
      assert.deepEqual([...new Set(out.map(COLS))], [columns - 4], String(set));
      assert.doesNotMatch(out.join('\n'), /undefined|NaN|null/);
      for (const k of keys) assert.equal(out.join('\n').includes(shown[k]), !set.includes(k), `${set}: ${k}`);
    }
  }
});

const custom = (from, to) => {
  const code = fs.readFileSync(SCRIPT, 'utf8'), copy = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'custom-')), 'look.mjs');
  assert.ok(code.includes(from));
  fs.writeFileSync(copy, code.replace(from, to));
  return copy;
};
test('a Windows folder is shortened like any other', () => {
  const out = clean(run({ workspace: { current_dir: 'C:\\Users\\alex\\work\\demo' } }, 84));
  assert.ok(out.includes('…/work/demo') && !out.includes('alex'));
});
test('the run-out time comes from the exact share', () => {
  assert.match(clean(row(run({ rate_limits: { five_hour: { used_percentage: 99.9, resets_at: 1796040120 } } }, 84), '5-hour')), / 99% .*over Mon 12:00/);
});
test('no time is cut where the panels part', () => {
  for (let columns = 100; columns <= 130; columns++) {
    const out = clean(run(SAMPLE, columns));
    for (const text of ['over Tue 22:23', '5-hour reset 15:00 · reset Dec 3 15:00']) assert.ok(out.includes(text), `${columns} ${text}`);
  }
});
test('a long or missing limit name hides no percentage', () => {
  for (const to of ["name: 'Claude Opus 4.5 Extra Usage'", "name: '日本語の長い名前です'", 'name: undefined']) {
    for (const columns of [40, 84, 124]) {
      const out = lines(run(SAMPLE, columns, { script: custom("name: 'Fable week'", to) }));
      assert.deepEqual([...new Set(out.map(COLS))], [columns - 4], to);
      for (const pct of ['58%', '34%', '73%', '41%']) assert.ok(out.join('\n').includes(pct), `${to} ${columns} ${pct}`);
    }
  }
});
test('an emoji selector does not reach the frame', () => {
  assert.doesNotMatch(run({ workspace: { current_dir: '/projects/❤️❤️' } }, 84), /\ufe0f/);
});
test('100% waits for the point of compaction, whatever the reserve', () => {
  const pct = (left, script = SCRIPT) => clean(row(run({ context_window: { remaining_percentage: left } }, 84, { script }), 'context')).match(/(\S+)%/)[1];
  assert.deepEqual([16.9, 16.5].map((l) => pct(l)), ['99', '100']);
  assert.deepEqual([40.9, 40.5].map((l) => pct(l, custom('reserve: 16.5', 'reserve: 40.5'))), ['99', '100']);
  for (const reserve of ['100', '-5', 'null']) assert.match(pct(100, custom('reserve: 16.5', `reserve: ${reserve}`)), /^\d+$/);
});
test('a letter split between two reads is kept', () => {
  const bytes = Buffer.from('{"workspace":{"current_dir":"/projects/café"}}'), at = bytes.indexOf(0xc3) + 1;
  const parts = [bytes.subarray(0, at), bytes.subarray(at)].map((b) => `Buffer.from('${b.toString('hex')}', 'hex')`).join(', ');
  const preload = `data:text/javascript,${encodeURIComponent(`import { Readable } from 'node:stream'; Object.defineProperty(process, 'stdin', { value: Readable.from([${parts}], { objectMode: false }) });`)}`;
  const r = spawnSync(process.execPath, ['--import', preload, SCRIPT], { encoding: 'utf8', env: { ...process.env, COLUMNS: '84' } });
  assert.ok(r.stdout.includes('café'), r.stderr);
});
test('a long limit name does not push out the run-out time, and two long names stay apart', () => {
  for (let columns = 60; columns <= 130; columns++) assert.ok(clean(run(SAMPLE, columns, { script: custom("name: 'Fable week'", "name: 'Claude Opus 4.5 Extra Usage'") })).includes('over Tue 22:23'), String(columns));
  const two = "limits: [{ name: 'Workspace Plan Alpha', used_percentage: 41 }, { name: 'Workspace Plan Beta', used_percentage: 70 }],";
  const script = custom("limits: [{ name: 'Fable week', used_percentage: 41, resets_at: 1796310000 }],", two);
  for (const [columns, a, b] of [[107, 'Workspace Plan Alpha', 'Workspace Plan Beta'], [112, 'Alpha', 'Beta'], [40, 'Alpha', 'Beta']]) for (const name of [a, b]) assert.ok(clean(run('{}', columns, { script })).includes(name), `${columns} ${name}`);
});
test('a backslash in a POSIX folder name stays in the name', () => {
  assert.ok(clean(run({ workspace: { current_dir: '/home/alex/projects/reports\\2026' } }, 84)).includes('…/projects/reports\\2026'));
});
