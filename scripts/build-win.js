// 1.2.7: сборка Windows без wine. electron-builder → win-unpacked (без rcedit), resedit (MIT) ставит иконку и сведения о версии в exe,
// нативный makensis (из кэша electron-builder) собирает Setup.exe. 1.2.9: перед упаковкой собирается helpers/native/iop_win.exe.
// Запуск: node scripts/build-win.js
'use strict';
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'); const pkg = require(path.join(root, 'package.json')); const V = pkg.version;
const dist = path.join(root, 'dist'); const un = path.join(dist, 'win-unpacked'); const exe = path.join(un, 'IvanOperator.exe');
const helperSrc = require('./build-native').compile();
const helperPacked = path.join(un, 'resources', 'app.asar.unpacked', 'helpers', 'native', 'iop_win.exe');
if (!process.argv.includes('--skip-builder')) execFileSync(process.execPath, [require.resolve('electron-builder/cli.js'), '--win', 'dir', '--x64', '--publish', 'never', '-c.win.signAndEditExecutable=false'], { cwd: root, stdio: 'inherit' });
fs.mkdirSync(path.dirname(helperPacked), { recursive: true });
fs.copyFileSync(helperSrc, helperPacked);
const packed = fs.readFileSync(helperPacked);
if (packed.length < 4096 || packed[0] !== 0x4d || packed[1] !== 0x5a) throw new Error('В win-unpacked нет PE iop_win.exe: ' + helperPacked);
console.log('helper:', helperPacked, packed.length);
const ResEdit = require('resedit'); const PE = require('pe-library');
const data = fs.readFileSync(exe); const ex = PE.NtExecutable.from(data, { ignoreCert: true }); const res = PE.NtExecutableResource.from(ex);
const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(root, 'build', 'icon.ico')));
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map((i) => i.data));
const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0] || ResEdit.Resource.VersionInfo.createEmpty();
const [a, b, c] = V.split('.').map(Number); vi.setFileVersion(a, b, c, 0, 1033); vi.setProductVersion(a, b, c, 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: 'ИванОператор', FileDescription: 'ИванОператор', CompanyName: 'Иван Воронцов', LegalCopyright: 'Иван Воронцов', OriginalFilename: 'IvanOperator.exe', InternalName: 'IvanOperator', FileVersion: V, ProductVersion: V });
vi.outputToResourceEntries(res.entries); res.outputResource(ex); fs.writeFileSync(exe, Buffer.from(ex.generate()));
console.log('resedit: иконка и версия записаны в', exe);
const nsisFile = path.join(dist, '.nsis-path');
execFileSync(process.execPath, ['-e', "const fs=require('fs'); const {getBinFromUrl}=require('app-builder-lib/out/binDownload'); getBinFromUrl('nsis','3.0.4.1','VKMiizYdmNdJOWpRGz4trl4lD++BvYP2irAXpMilheUP0pc93iKlWAoP843Vlraj8YG19CVn0j+dCo/hURz9+Q==').then(p=>fs.writeFileSync(process.argv[1], p)).catch(e=>{console.error(e); process.exit(1);});", nsisFile], { cwd: root, stdio: 'inherit' });
const mk = fs.readFileSync(nsisFile, 'utf8').trim();
const out = path.join(dist, `IvanOperator-Setup-${V}.exe`);
execFileSync(path.join(mk, 'linux', 'makensis'), ['-V2', `-DVERSION=${V}`, `-DOUTFILE=${out}`, `-DSRC=${un}`, `-DICON=${path.join(root, 'build', 'icon.ico')}`, path.join(__dirname, 'win-setup.nsi')], { stdio: 'inherit', env: { ...process.env, NSISDIR: mk } });
console.log('Setup:', out, fs.statSync(out).size);
const zip = path.join(dist, `IvanOperator-${V}-win.zip`);
try { fs.unlinkSync(zip); } catch {}
execFileSync('zip', ['-r', '-q', zip, 'win-unpacked'], { cwd: dist, stdio: 'inherit' });
console.log('Zip:', zip, fs.statSync(zip).size);
function listed(cmd, args) { return execFileSync(cmd, args, { encoding: 'utf8' }); }
function assertHasHelper(label, listing) {
  const lines = listing.split(/\n/).map((l) => l.replace(/\\/g, '/'));
  const exeHit = lines.filter((l) => l.includes('helpers/native/iop_win.exe'));
  if (!exeHit.length) throw new Error(label + ': нет helpers/native/iop_win.exe — NativeHelper запускает именно этот файл');
  console.log(label + ': iop_win.exe есть');
}
assertHasHelper('zip', listed('unzip', ['-l', zip]));
assertHasHelper('setup', listed('7z', ['l', out]));
