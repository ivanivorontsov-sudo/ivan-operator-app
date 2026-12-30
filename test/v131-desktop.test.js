'use strict';
// 1.3.0: сохранение выбора ИИ, мгновенное переключение, скрытое окно веб-чата, список чатов Qwen.
const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const app = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8');

test('главная: отдельного списка выбора ИИ больше нет, остаётся список чатов', () => {
  const h = app('index.html');
  assert.doesNotMatch(h, /id="qWebchat"/);
  assert.match(h, /id="qChatList"/); assert.match(h, /id="qAiNow"/);
  assert.doesNotMatch(app('renderer.js'), /qWebchat/);
});
test('настройки: провайдер и сервис веб-чата применяются сразу через patch-settings', () => {
  const r = app('renderer.js');
  assert.match(r, /\$\('provider'\)\.addEventListener\('change', queueApply\)/);
  assert.match(r, /sel\.addEventListener\('change', \(\) => \{ if \(sel\.value\) queueApply\(\); \}\)/);
  assert.match(app('main.js'), /ipcMain\.handle\('patch-settings'/);
  assert.match(app('preload.js'), /patchSettings: inv\('patch-settings'\)/);
});
test('сохранение: «Сохранить» и пауза не пишут устаревшую копию настроек окна', () => {
  const r = app('renderer.js');
  assert.match(r, /async function saveForm\(\) \{ const cur = \(await iop\.getSettings\(\)\)\.settings;/);
  assert.doesNotMatch(r, /S\.pauseEvery = v; await iop\.saveSettings\(\{ \.\.\.S \}\)/);
  assert.match(r, /if \(!o\.webchat && S\.webchat\) o\.webchat = S\.webchat/);
  assert.match(app('main.js'), /settings-changed/);
});
test('скрытое окно веб-чата: без троттлинга и с фоновой отрисовкой', () => {
  const w = app('webchat.js');
  assert.match(w, /backgroundThrottling: false/); assert.match(w, /paintWhenInitiallyHidden: true/);
  assert.match(w, /async function ensureRendered/); assert.match(w, /offscreen: !show/); assert.match(w, /w\._offscreen/);
  assert.match(w, /await ensureRendered\(w, id, 'отправка'\)/);
});
test('Qwen: проверка «вы человек» распознаётся и окно показывается пользователю', () => {
  const wc = require('../app/webchat.js');
  assert.equal(typeof wc.VERIFY_JS, 'string');
  assert.match(wc.VERIFY_JS, /waf-nc-mask/); assert.match(wc.VERIFY_JS, /Access Verification/);
});
test('список чатов: элементы Qwen без href читаются по id из React', () => {
  const wc = require('../app/webchat.js');
  assert.match(wc.CHATS_JS, /chat-item-drag-link/); assert.match(wc.CHATS_JS, /__reactProps\$/);
  new Function('return ' + wc.CHATS_JS);
  // исполняем в поддельном DOM-окружении
  const mk = (title, id) => { const el = { innerText: title, getAttribute: () => null, querySelector: () => null, parentElement: null }; el['__reactProps$x'] = { chat: { id } }; return el; };
  const items = [mk('Погода', '5f0c2a9e-1111-4222-8333-abcdefabcdef'), mk('Борщ', '6a1d3b8f-2222-4333-8444-fedcbafedcba')];
  const document = { querySelectorAll: (s) => (s === 'a[href]' ? [] : s.includes('chat-item-drag-link') ? items : []) };
  const location = { host: 'chat.qwen.ai', origin: 'https://chat.qwen.ai' };
  const out = new Function('document', 'location', 'URL', 'Node', 'return ' + wc.CHATS_JS)(document, location, URL, class Node {});
  assert.deepEqual(out.map((c) => c.url), ['https://chat.qwen.ai/c/5f0c2a9e-1111-4222-8333-abcdefabcdef', 'https://chat.qwen.ai/c/6a1d3b8f-2222-4333-8444-fedcbafedcba']);
});
test('вставка текста: запасной путь fill() и точка кнопки отправки есть в захвате', () => {
  const c = app('webchat_capture.js');
  assert.match(c, /fill\(p\)/); assert.match(c, /sendPoint\(\)/);
  assert.match(app('webchat.js'), /window\.__pp\.fill/);
});
test('Gemini: служебные ссылки боковой панели не считаются чатами', () => {
  const wc = require('../app/webchat.js');
  assert.match(wc.CHATS_JS, /download\|settings\|scheduled/);
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '..', 'app', 'webchat.js'), 'utf8'), /open sidebar/);
});
