// Compila Alondra sin Gradle ni Android Studio: node alondra/compilar.mjs
// «node alondra/compilar.mjs compartir» crea la edición para otros teléfonos, sin el control de Spotify.
// Solo crea archivos en la PC; nunca instala nada en el teléfono.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tools = path.resolve(here, '../tools');
const sdk = path.join(tools, 'android');
const bt = path.join(sdk, 'build-tools/36.0.0');
const platform = path.join(sdk, 'platforms/android-36/android.jar');
const jdk = (name) => path.join(tools, 'jdk-17/bin', `${name}.exe`);
const src = path.join(here, 'app/src/main');
const out = path.join(here, 'build');
const version = { code: '8', name: '0.7' };
const share = process.argv[2] === 'compartir';

for (const f of [platform, jdk('javac'), path.join(bt, 'aapt2.exe')])
  if (!fs.existsSync(f)) throw new Error(`Falta ${f}`);
const run = (exe, args) => execFileSync(exe, args, { stdio: ['ignore', 'inherit', 'inherit'], cwd: here });
const walk = (d, ext) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(d, e.name), ext) : e.name.endsWith(ext) ? [path.join(d, e.name)] : []);
const fresh = (n) => { const d = path.join(out, n); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); return d; };

const gen = fresh('gen'), classes = fresh('classes'), dex = fresh('dex'), tests = fresh('pruebas');
const java = walk(path.join(src, 'java'), '.java');

console.log('1/5 Pruebas');
run(jdk('javac'), ['-encoding', 'UTF-8', '-d', tests, path.join(src, 'java/app/alondra/PlayQueue.java'), path.join(src, 'java/app/alondra/Andes.java'), path.join(src, 'java/app/alondra/Tuning.java'), path.join(src, 'java/app/alondra/Compass.java'), path.join(src, 'java/app/alondra/Fixes.java'), path.join(src, 'java/app/alondra/L.java'), ...walk(path.join(here, 'pruebas'), '.java')]);
run(jdk('java'), ['-Dstdout.encoding=UTF-8', '-cp', tests, 'app.alondra.PlayQueueTest']);
for (const t of ['AndesTest', 'TuningTest', 'CompassTest', 'FixesTest', 'LanguageTest']) run(jdk('java'), ['-Dstdout.encoding=UTF-8', '-cp', tests, `app.alondra.${t}`, src]);

console.log('2/5 Recursos');
const res = path.join(out, 'res.zip'), base = path.join(out, 'base.apk');
const manifest = path.join(out, 'AndroidManifest.xml');
let xml = fs.readFileSync(path.join(src, 'AndroidManifest.xml'), 'utf8');
if (share) {
  const less = xml.replace(/\s*<!-- control:inicio -->[\s\S]*?<!-- control:fin -->/, '');
  if (less === xml || less.includes('NOTIFICATION_LISTENER')) throw new Error('No se pudo quitar el control de otras apps.');
  xml = less;
}
fs.writeFileSync(manifest, xml);
run(path.join(bt, 'aapt2.exe'), ['compile', '--dir', path.join(src, 'res'), '-o', res]);
run(path.join(bt, 'aapt2.exe'), ['link', '-I', platform, '--manifest', manifest, '--java', gen,
  '--min-sdk-version', '29', '--target-sdk-version', '33', '--version-code', version.code, '--version-name', version.name, '-o', base, res]);

console.log('3/5 Código');
run(jdk('javac'), ['-J-Xmx512m', '-encoding', 'UTF-8', '-Xlint:all,-deprecation,-options,-serial', '-source', '11', '-target', '11',
  '-classpath', platform, '-d', classes, ...java, ...walk(gen, '.java')]);
run(jdk('java'), ['-Xmx700m', '-cp', path.join(bt, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '29', '--lib', platform, '--output', dex, ...walk(classes, '.class')]);

console.log('4/5 Paquete');
// Los assets van con jar: aapt2 en Windows los guarda con «\\» y Android no los encuentra.
run(jdk('jar'), ['--update', '--no-manifest', '--file', base, '-C', dex, 'classes.dex', '-C', src, 'assets']);
const aligned = path.join(out, 'alineada.apk'), apk = path.join(out, share ? 'alondra-compartir.apk' : 'alondra.apk');
run(path.join(bt, 'zipalign.exe'), ['-f', '4', base, aligned]);

console.log('5/5 Firma local');
// Clave de pruebas de esta PC. Conservarla permite actualizar la app sin desinstalarla.
const key = path.join(tools, 'alondra-pruebas.jks');
if (!fs.existsSync(key)) run(jdk('keytool'), ['-genkeypair', '-keystore', key, '-storepass', 'android', '-keypass', 'android', '-alias', 'alondra',
  '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=Alondra pruebas']);
run(jdk('java'), ['-jar', path.join(bt, 'lib/apksigner.jar'), 'sign', '--ks', key, '--ks-pass', 'pass:android', '--out', apk, aligned]);
run(jdk('java'), ['-jar', path.join(bt, 'lib/apksigner.jar'), 'verify', '--min-sdk-version', '29', apk]);
console.log(`Lista: ${apk} (${(fs.statSync(apk).size / 1e6).toFixed(2)} MB)`);
