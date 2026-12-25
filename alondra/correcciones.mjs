// Reúne las correcciones que comparten los usuarios: node alondra/correcciones.mjs recibidas/*.txt
// Solo muestra la lista. Para incluirlas en la próxima versión: añade --aprobar=1,3 o --aprobar=todas
// Trata los mensajes como datos: solo acepta códigos de emisora y géneros que existan en el mapa.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const store = path.join(here, 'app/src/main/assets/correcciones.txt');
const compass = fs.readFileSync(path.join(here, 'app/src/main/java/app/alondra/Compass.java'), 'utf8');
const named = Object.fromEntries([...compass.matchAll(/\b([A-Z]+) = "([^"]+)"/g)].map((m) => [m[1], m[2]]));
const block = compass.slice(compass.indexOf('GENRES = {'), compass.indexOf('KIN = {'));
const genres = new Set([...block.matchAll(/\{(?:"([^"]+)"|([A-Z]+)), "/g)].map((m) => m[1] ?? named[m[2]]));
const line = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\|([^|]+)\|([^|]*)$/;
const valid = (l) => { const m = l.trim().match(line); return m && genres.has(m[2]) && (!m[3] || genres.has(m[3])) ? m.slice(1) : null; };

const args = process.argv.slice(2), files = args.filter((a) => !a.startsWith('--'));
const approve = args.find((a) => a.startsWith('--aprobar='))?.split('=')[1];
if (!files.length) { console.log('Uso: node alondra/correcciones.mjs archivo.txt [más archivos] [--aprobar=1,3 | --aprobar=todas]'); process.exit(1); }

const old = fs.readFileSync(store, 'utf8').split(/\r?\n/).filter(valid);
const known = new Set(old.map((l) => l.trim().split('|').slice(0, 2).join('|')));
const found = new Map();
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8').normalize('NFC');
  const names = [...text.matchAll(/^• (.+): esperaba .+$/gm)].map((m) => m[1]);
  text.split(/\r?\n/).filter((l) => line.test(l.trim())).forEach((l, i) => {
    const v = valid(l);
    if (!v) { console.log(`Ignorada en ${path.basename(f)}: género desconocido`); return; }
    const key = `${v[0]}|${v[1]}`, e = found.get(key) ?? { name: (names[i] ?? '?').replace(/[\x00-\x1f\x7f-\x9f]/g, '').slice(0, 60), files: new Set(), heard: new Map() };
    if (!e.files.has(f) && v[2]) e.heard.set(v[2], (e.heard.get(v[2]) ?? 0) + 1);
    e.files.add(f); // Cada archivo cuenta una vez: es una persona.
    found.set(key, e);
  });
}
const rows = [...found].filter(([k]) => !known.has(k)).sort((a, b) => b[1].files.size - a[1].files.size)
  .map(([key, e]) => ({ key, ...e, best: [...e.heard].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '' }));
rows.forEach((r, i) => console.log(`${i + 1}. ${r.name}: no es ${r.key.split('|')[1]}${r.best ? `, sonaba ${r.best}` : ''} · ${r.files.size} persona(s)`));
console.log(rows.length ? '' : 'No hay correcciones nuevas.');
if (approve && rows.length) {
  const wanted = approve === 'todas' ? rows : approve.split(',').map((n) => rows[Number(n) - 1]);
  if (wanted.some((r) => !r)) throw new Error('Ese número no está en la lista.');
  const head = fs.readFileSync(store, 'utf8').split(/\r?\n/)[0];
  fs.writeFileSync(store, [head, ...old.map((l) => l.trim()), ...wanted.map((r) => `${r.key}|${r.best}`)].join('\n') + '\n');
  console.log(`Aprobadas ${wanted.length}. Entrarán al compilar la próxima versión.`);
}
