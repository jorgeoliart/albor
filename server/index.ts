import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { AdbRunner, resolveAdbPath } from './adb';
import { createApiApp } from './app';
import { FirmwareFolder } from './files';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const production = process.argv.includes('--prod');
const port = Number(process.env.PORT ?? 3000);

// Cambia en cada arranque y solo viaja dentro de la página que sirve este mismo servidor.
const token = randomBytes(32).toString('hex');
const withToken = (html: string) =>
  html.replace('</head>', `<meta name="albor-token" content="${token}" /></head>`);

const adb = new AdbRunner(resolveAdbPath(rootDir));
const firmware = new FirmwareFolder(path.join(rootDir, 'firmware'));
const app = createApiApp(adb, firmware, token, port);
const server = http.createServer(app);

if (production) {
  const dist = path.join(rootDir, 'dist');
  const html = withToken(await fs.readFile(path.join(dist, 'index.html'), 'utf8'));
  app.use(express.static(dist, { index: false }));
  app.get('/', (_req, res) => {
    res.set('Cache-Control', 'no-store').type('html').send(html);
  });
} else {
  const { createServer } = await import('vite');
  const vite = await createServer({
    root: rootDir,
    appType: 'custom',
    server: {
      middlewareMode: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      ws: { server },
    },
  });
  app.get('/', async (req, res, next) => {
    try {
      const source = await fs.readFile(path.join(rootDir, 'index.html'), 'utf8');
      const html = await vite.transformIndexHtml(req.originalUrl, source);
      res.set('Cache-Control', 'no-store').type('html').send(withToken(html));
    } catch (err) {
      next(err);
    }
  });
  app.use(vite.middlewares);
}

server.once('error', (err: NodeJS.ErrnoException) => {
  console.error(
    err.code === 'EADDRINUSE'
      ? `El puerto ${port} ya está en uso. Cierra la otra ventana de Albor.`
      : err,
  );
  process.exit(1);
});

server.listen(port, '127.0.0.1', async () => {
  console.log(`Albor está listo en http://localhost:${port} (solo accesible desde esta PC)`);
  await adb.startServer();
  const version = await adb.version();
  console.log(version ? `adb ${version} disponible` : 'No se encontró adb.exe en tools/platform-tools');
});
