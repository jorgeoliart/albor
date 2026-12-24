import { timingSafeEqual } from 'node:crypto';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import { isAllowedConsoleCommand } from '../src/data/consoleCommands';
import { SamsungAdbSession } from '../src/services/adbClient';
import { AdbError, type AdbRunner } from './adb';
import { FileCheckError, type FirmwareFolder } from './files';

/**
 * Lista cerrada de lecturas. El navegador elige un nombre, nunca un comando.
 * Las acciones que modifican el teléfono no tienen ruta en este servidor.
 */
const READ_OPERATIONS: Record<string, (s: SamsungAdbSession) => Promise<unknown>> = {
  profile: (s) => s.readDeviceProfile(),
  root: (s) => s.readRootDiagnostics(),
  scales: (s) => s.readAnimationScales(),
  'sd-volume': (s) => s.readSdVolume(),
  'app-sizes': (s) => s.readAppDiskStats(),
  storage: (s) => s.scanStorageAndWhatsApp(),
  packages: async (s) => {
    const { states, thirdParty } = await s.readPackageStates();
    return { states: [...states], thirdParty: [...thirdParty] };
  },
};

function sameToken(received: string | undefined, expected: string): boolean {
  const a = Buffer.from(received ?? '');
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Express 4 no captura promesas rechazadas. */
function wrap(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export function createApiApp(
  adb: AdbRunner,
  firmware: FirmwareFolder,
  token: string,
  port: number,
) {
  const app = express();
  app.disable('x-powered-by');

  // Rechaza páginas externas y DNS rebinding: solo vale el propio localhost.
  const hosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const originOk = !origin || hosts.has(origin.replace(/^http:\/\//, ''));
    if (!hosts.has(req.headers.host ?? '') || !originOk) {
      res.status(403).json({ code: 'FORBIDDEN', error: 'Origen no permitido.' });
      return;
    }
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });

  const api = express.Router();
  api.use((req, res, next) => {
    if (!sameToken(req.header('x-albor-token'), token)) {
      res.status(401).json({
        code: 'BAD_TOKEN',
        error: 'Albor se reinició. Recarga esta página para continuar.',
      });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  api.use(express.json({ limit: '4kb' }));

  const requireDevice = async (serial: string): Promise<SamsungAdbSession> => {
    const device = (await adb.devices()).find((d) => d.serial === serial);
    if (!device) {
      throw new AdbError('NO_DEVICE', 'El teléfono se desconectó. Revisa el cable USB.');
    }
    if (device.state === 'unauthorized' || device.state === 'authorizing') {
      throw new AdbError('UNAUTHORIZED', 'El teléfono aún no autoriza esta computadora.');
    }
    if (device.state !== 'device') {
      throw new AdbError('OFFLINE', `El teléfono no está listo (estado: ${device.state}).`);
    }
    return new SamsungAdbSession(adb.transport(device.serial));
  };

  api.get('/status', wrap(async (_req, res) => {
    const adbVersion = await adb.version();
    res.json({ adbVersion, devices: adbVersion ? await adb.devices() : [] });
  }));

  api.get('/devices/:serial/:operation', wrap(async (req, res) => {
    const { serial, operation } = req.params;
    if (!Object.hasOwn(READ_OPERATIONS, operation)) {
      res.status(404).json({ code: 'UNKNOWN_OPERATION', error: 'Lectura no disponible.' });
      return;
    }
    res.json({ data: await READ_OPERATIONS[operation](await requireDevice(serial)) });
  }));

  api.post('/devices/:serial/console', wrap(async (req, res) => {
    const command = req.body?.command;
    if (typeof command !== 'string' || !isAllowedConsoleCommand(command)) {
      res.status(403).json({
        code: 'COMMAND_NOT_ALLOWED',
        error: 'Modo solo lectura: usa los comandos rápidos o «getprop <propiedad>».',
      });
      return;
    }
    res.json({ data: await (await requireDevice(req.params.serial)).runShell(command) });
  }));

  api.get('/files', wrap(async (_req, res) => {
    res.json({ data: await firmware.list() });
  }));

  api.post('/files/verify', wrap(async (req, res) => {
    const name = req.body?.name;
    if (typeof name !== 'string') throw new FileCheckError('Falta el nombre del archivo.');
    res.json({ data: await firmware.verify(name) });
  }));

  api.use((_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Ruta no disponible.' });
  });

  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AdbError) {
      res.status(409).json({ code: err.code, error: err.message });
      return;
    }
    if (err instanceof FileCheckError) {
      res.status(409).json({ code: 'FILE_CHECK', error: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ code: 'INTERNAL', error: 'Error interno del servidor local.' });
  });

  app.use('/api', api);
  return app;
}
