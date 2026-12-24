import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AdbTransport, ShellResult } from '../src/services/adbClient';
import type { LocalDevice } from '../src/types';

export type AdbErrorCode =
  | 'ADB_MISSING'
  | 'NO_DEVICE'
  | 'UNAUTHORIZED'
  | 'OFFLINE'
  | 'TIMEOUT'
  | 'ADB_FAILED';

export class AdbError extends Error {
  constructor(
    readonly code: AdbErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AdbError';
  }
}

interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/** Orden: variable ALBOR_ADB, copia del proyecto en tools/ y, por último, el PATH. */
export function resolveAdbPath(rootDir: string): string {
  const candidates = [
    process.env.ALBOR_ADB,
    path.join(rootDir, 'tools', 'platform-tools', 'adb.exe'),
  ];
  return candidates.find((p) => p && fs.existsSync(p)) ?? 'adb';
}

/** Separa los fallos del propio adb (cable, autorización) de los del comando en el teléfono. */
export function classifyAdbFailure(stderr: string): AdbError | null {
  const line = stderr
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => /^(error:|adb(\.exe)?:)/i.test(l));
  if (!line) return null;
  if (/unauthorized|still authorizing/i.test(line)) {
    return new AdbError(
      'UNAUTHORIZED',
      'El teléfono aún no autoriza esta computadora. Desbloquéalo y acepta «Permitir depuración por USB».',
    );
  }
  if (/offline/i.test(line)) {
    return new AdbError(
      'OFFLINE',
      'El teléfono aparece sin respuesta (offline). Desconecta y vuelve a conectar el cable.',
    );
  }
  if (/not found|no devices/i.test(line)) {
    return new AdbError('NO_DEVICE', 'El teléfono se desconectó. Revisa el cable USB.');
  }
  return new AdbError('ADB_FAILED', `adb informó un error: ${line}`);
}

export function parseDevices(output: string): LocalDevice[] {
  return output
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim().match(/^(\S+)\s+(device|unauthorized|offline|authorizing|recovery|sideload)\b(.*)$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => ({
      serial: m[1],
      state: m[2],
      model: m[3].match(/\bmodel:(\S+)/)?.[1].replace(/_/g, '-') ?? null,
    }));
}

export class AdbRunner {
  constructor(private readonly adbPath: string) {}

  /** Arranca el demonio sin tuberías heredadas; si no, la primera llamada puede quedarse colgada. */
  startServer(): Promise<void> {
    return new Promise((resolve) => {
      const child = spawn(this.adbPath, ['start-server'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      child.once('error', () => resolve());
      child.once('exit', () => resolve());
    });
  }

  async version(): Promise<string | null> {
    try {
      const { stdout } = await this.run(['version'], 10_000);
      return stdout.match(/^Version\s+(\S+)/m)?.[1] ?? 'desconocida';
    } catch {
      return null;
    }
  }

  async devices(): Promise<LocalDevice[]> {
    const { stdout } = await this.run(['devices', '-l'], 10_000);
    return parseDevices(stdout);
  }

  transport(serial: string): AdbTransport {
    return {
      serial,
      shell: async (command): Promise<ShellResult> => {
        const res = await this.run(['-s', serial, 'shell', command], 90_000);
        if (res.exitCode !== 0) {
          const failure = classifyAdbFailure(res.stderr);
          if (failure) throw failure;
        }
        return {
          output: [res.stdout, res.stderr]
            .map((s) => s.trim())
            .filter(Boolean)
            .join('\n'),
          exitCode: res.exitCode,
        };
      },
    };
  }

  /** execFile sin shell de Windows: los argumentos nunca se interpretan en la PC. */
  private run(args: string[], timeout: number): Promise<RunResult> {
    return new Promise((resolve, reject) => {
      execFile(
        this.adbPath,
        args,
        { timeout, windowsHide: true, maxBuffer: 32 * 1024 * 1024, encoding: 'utf8' },
        (err, stdout, stderr) => {
          if (!err) return resolve({ stdout, stderr, exitCode: 0 });
          if (typeof err.code === 'number') {
            return resolve({ stdout, stderr, exitCode: err.code });
          }
          if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
            return reject(
              new AdbError('ADB_MISSING', 'No se encontró adb.exe. Revisa la carpeta tools/platform-tools.'),
            );
          }
          if (err.killed) {
            return reject(
              new AdbError('TIMEOUT', 'El teléfono tardó demasiado en responder. Mantén la pantalla encendida y reintenta.'),
            );
          }
          return reject(new AdbError('ADB_FAILED', `No se pudo ejecutar adb: ${err.message}`));
        },
      );
    });
  }
}
