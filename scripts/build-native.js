// Собирает helpers/native/iop_win.exe (то, что запускает NativeHelper). Консольная подсистема, статически,
// только системные DLL — иначе под Wine и на чистой Windows помощник молча не стартует.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');
const src = path.join(root, 'helpers', 'native', 'iop_win.c');
const out = path.join(root, 'helpers', 'native', 'iop_win.exe');

function compile() {
  const cc = process.env.IOP_MINGW || 'x86_64-w64-mingw32-gcc';
  // Не добавлять -mwindows: помощнику нужны stdin/stdout. -static, чтобы не тащить libgcc/winpthread.
  execFileSync(cc, ['-O2', '-s', '-static', '-o', out, src, '-luser32', '-lgdi32', '-lshell32', '-static-libgcc'], { stdio: 'inherit' });
  const buf = fs.readFileSync(out);
  if (buf.length < 4096 || buf[0] !== 0x4d || buf[1] !== 0x5a) throw new Error('iop_win.exe не является PE-файлом: ' + out);
  console.log('iop_win.exe', out, buf.length);
  return out;
}
if (require.main === module) compile();
module.exports = { compile, out, src };
