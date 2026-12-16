'use strict';
// Запасной путь Windows-помощника. Без Electron, чтобы это можно было проверить обычным node:test.
// Нативный iop_win.exe нужен для снимков и ввода (в том числе под Wine). Если он не запустился,
// мониторы и быстрый режим «только код» не должны падать с голым «не ответил».

function spawnFailMessage(title, target, err) {
  const code = err && err.code;
  const where = target ? ' (' + target + ')' : '';
  if (code === 'ENOENT') return title + ' не запустился: файл не найден' + where;
  if (code === 'EACCES' || code === 'EPERM') return title + ' не запустился: нет прав на запуск' + where;
  if (!err) return title + ' не запустился' + where;
  return title + ' не запустился: ' + (err.message || err) + where;
}
function silentMessage(title, ms) {
  return title + ' не ответил: процесс запущен, но за ' + Math.round((ms || 0) / 1000) + ' с не прислал JSON';
}
function exitMessage(title, code, signal, stderr) {
  const tail = stderr && String(stderr).trim() ? '. Вывод: ' + String(stderr).trim().slice(-300) : '';
  return title + ' завершился: код ' + code + (signal ? ', сигнал ' + signal : '') + tail;
}
function isNativeDown(err) {
  if (!err) return false;
  if (err.nativeDown) return true;
  return /Нативный помощник (не запустился|не ответил|завершился|недоступен|не вернул)/.test(String(err.message || err));
}
// Строка протокола iop_win.exe. Приветствие {"ready":true} — не ответ на команду.
function acceptNativeLine(line) {
  const s = String(line || '').trim();
  if (!s.startsWith('{') || s.includes('"ready"')) return null;
  try { return JSON.parse(s); } catch { return { __bad: true, raw: s.slice(0, 200) }; }
}
function monitorsFromDisplays(displays, primaryId) {
  return (displays || []).map((d, i) => ({
    index: i,
    id: String(d.id),
    primary: primaryId != null ? d.id === primaryId : !!d.primary,
    x: Math.round(d.bounds.x * (d.scaleFactor || 1)),
    y: Math.round(d.bounds.y * (d.scaleFactor || 1)),
    width: Math.round(d.bounds.width * (d.scaleFactor || 1)),
    height: Math.round(d.bounds.height * (d.scaleFactor || 1)),
    scale: d.scaleFactor || 1,
  }));
}
// Шаг агента. В DOM-режиме отсутствие помощника не роняет задачу: остаётся список мониторов
// (или заглушка) и текст причины. В остальных режимах причина пробрасывается дальше.
async function monitorsForTask({ dom, load }) {
  try {
    const monitors = await load();
    if (!Array.isArray(monitors) || !monitors.length) throw new Error('Список мониторов пуст');
    return { monitors, fallback: monitors.fallback || null };
  } catch (e) {
    const reason = (e && e.message) || String(e);
    if (!dom) throw new Error(reason);
    return {
      monitors: [{ index: 0, id: '0', primary: true, x: 0, y: 0, width: 1920, height: 1080, scale: 1 }],
      fallback: reason,
    };
  }
}

module.exports = { spawnFailMessage, silentMessage, exitMessage, isNativeDown, acceptNativeLine, monitorsFromDisplays, monitorsForTask };
