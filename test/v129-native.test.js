'use strict';
// 1.2.9: нативный помощник Windows. Пропал iop_win.exe → раньше любой режим, включая веб-чат и uiMode=dom,
// через 30 с показывал «Нативный помощник не ответил», потому что ошибка spawn глушилась.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const fb = require('../app/win_fallback');
const root = path.join(__dirname, '..');

test('если exe нет, сообщение называет причину, а не таймаут', () => {
  const exe = 'C:\\Program Files\\IvanOperator\\resources\\app.asar.unpacked\\helpers\\native\\iop_win.exe';
  const msg = fb.spawnFailMessage('Нативный помощник', exe, { code: 'ENOENT', message: 'spawn ENOENT' });
  assert.match(msg, /не запустился/);
  assert.match(msg, /файл не найден/);
  assert.match(msg, /iop_win\.exe/);
  assert.doesNotMatch(msg, /не ответил/);
  assert.equal(fb.isNativeDown(Object.assign(new Error(msg), { nativeDown: true })), true);
  assert.match(fb.silentMessage('Нативный помощник', 4000), /процесс запущен/);
  assert.match(fb.exitMessage('Нативный помощник', 1, null, 'missing dll'), /код 1/);
});

test('протокол: приветствие ready не считается ответом, ping — считается', () => {
  assert.equal(fb.acceptNativeLine('{"ready":true}'), null);
  assert.deepEqual(fb.acceptNativeLine('{"ok":true}'), { ok: true });
  assert.equal(fb.acceptNativeLine('wine: fixme'), null);
  const bad = fb.acceptNativeLine('{oops');
  assert.equal(bad.__bad, true);
});

test('геометрия Electron совпадает с физическими пикселями', () => {
  const m = fb.monitorsFromDisplays([{ id: 7, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1.5 }], 7);
  assert.equal(m[0].width, 2880);
  assert.equal(m[0].height, 1620);
  assert.equal(m[0].primary, true);
});

test('uiMode=dom: помощник не запустился — задача не падает, причина сохраняется', async () => {
  const reason = fb.spawnFailMessage('Нативный помощник', 'helpers/native/iop_win.exe', { code: 'ENOENT' });
  const r = await fb.monitorsForTask({
    dom: true,
    load: async () => { throw new Error(reason); },
  });
  assert.ok(r.monitors.length >= 1);
  assert.equal(r.monitors[0].index, 0);
  assert.match(r.fallback, /файл не найден/);
  assert.match(r.fallback, /iop_win\.exe/);
  assert.doesNotMatch(r.fallback, /^Нативный помощник не ответил$/);
});

test('uiMode=dom: если мониторы уже получены запасным путём, берём их, не заглушку', async () => {
  const reason = fb.spawnFailMessage('Нативный помощник', 'helpers/native/iop_win.exe', { code: 'ENOENT' });
  const displays = fb.monitorsFromDisplays([{ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, scaleFactor: 1.25 }], 1);
  displays.fallback = reason;
  const r = await fb.monitorsForTask({ dom: true, load: async () => displays });
  assert.equal(r.monitors[0].width, 2400);
  assert.match(r.fallback, /файл не найден/);
});

test('uiMode=dom: живой помощник — его мониторы, без предупреждения', async () => {
  const r = await fb.monitorsForTask({
    dom: true,
    load: async () => [{ index: 0, id: '0', primary: true, x: 0, y: 0, width: 1280, height: 720, scale: 1 }],
  });
  assert.equal(r.fallback, null);
  assert.equal(r.monitors[0].width, 1280);
});

test('не DOM: ошибка помощника пробрасывается с причиной', async () => {
  const reason = fb.spawnFailMessage('Нативный помощник', 'helpers/native/iop_win.exe', { code: 'ENOENT' });
  await assert.rejects(() => fb.monitorsForTask({ dom: false, load: async () => { throw new Error(reason); } }), /файл не найден/);
});

test('шаг агента спрашивает мониторы через monitorsForTask и передаёт признак DOM', () => {
  const src = fs.readFileSync(path.join(root, 'app/agent.js'), 'utf8');
  assert.match(src, /monitorsForTask\(\{\s*dom: !!obs\.dom/);
  const plat = fs.readFileSync(path.join(root, 'app/platform.js'), 'utf8');
  assert.match(plat, /iop_win\.exe/);
  assert.doesNotMatch(plat, /on\('error', \(\) => \{\}\)/);
  assert.match(plat, /desktopCapturer/);
});

test('iop_win.exe под wine: ping и monitors возвращают JSON', async (t) => {
  let exe = path.join(root, 'helpers', 'native', 'iop_win.exe');
  if (!fs.existsSync(exe)) {
    try { require('../scripts/build-native').compile(); } catch (e) { return t.skip('нет компилятора mingw: ' + e.message); }
  }
  if (!fs.existsSync(exe)) return t.skip('нет iop_win.exe');
  if (spawnSync('wine', ['--version'], { encoding: 'utf8' }).status !== 0) return t.skip('нет wine');
  const out = await new Promise((resolve, reject) => {
    const p = spawn('wine', [exe], { env: { ...process.env, WINEDEBUG: '-all' } });
    let stdout = '', stderr = '';
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    p.stdin.write('ping\nmonitors\n');
    p.stdin.end();
    const timer = setTimeout(() => { try { p.kill(); } catch {} reject(new Error('таймаут wine. stdout=' + stdout + ' stderr=' + stderr.slice(-300))); }, 60000);
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
    p.on('close', () => { clearTimeout(timer); resolve(stdout); });
  });
  const lines = out.split(/\r?\n/).map((s) => s.trim()).filter((s) => s.startsWith('{'));
  assert.ok(lines.length >= 3, 'stdout: ' + out);
  assert.equal(JSON.parse(lines[0]).ready, true);
  assert.equal(fb.acceptNativeLine(lines[0]), null);
  const ping = fb.acceptNativeLine(lines[1]);
  assert.equal(ping.ok, true);
  const mon = fb.acceptNativeLine(lines[2]);
  assert.equal(mon.ok, true);
  assert.ok(Array.isArray(mon.monitors));
});
