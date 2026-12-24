import type {
  DeviceProfile,
  LocalDevice,
  LocalFileList,
  PackageDeviceState,
  RootDiagnosticsResult,
  VerifyResult,
} from '../types';
import type { SamsungAdbSession, ShellResult } from './adbClient';

export class LocalApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'LocalApiError';
  }
}

const TARGET_MODEL = /^SM-A105/i;
const POLL_MS = 2000;
const HEARTBEAT_MS = 4000;

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function request<T>(path: string, body?: unknown): Promise<T> {
  const token =
    document.querySelector<HTMLMetaElement>('meta[name="albor-token"]')?.content ?? '';
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'x-albor-token': token,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new LocalApiError(
      'SERVER_DOWN',
      'El servidor local de Albor no responde. Inícialo con «npm run dev» y recarga la página.',
    );
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || json === null) {
    throw new LocalApiError(
      json?.code ?? 'BAD_RESPONSE',
      json?.error ?? 'Respuesta no válida del servidor local. Inicia Albor con «npm run dev».',
    );
  }
  return json as T;
}

export async function listLocalFiles(): Promise<LocalFileList> {
  return (await request<{ data: LocalFileList }>('/files')).data;
}

export async function verifyLocalFile(name: string): Promise<VerifyResult> {
  return (await request<{ data: VerifyResult }>('/files/verify', { name })).data;
}

/** Prefiere el A10; con varios teléfonos y ningún A10 no adivina. */
export function pickDevice(devices: LocalDevice[]): LocalDevice {
  if (devices.length === 0) {
    throw new LocalApiError(
      'NO_DEVICE',
      'No se detecta ningún teléfono. Revisa que esté encendido, con la «Depuración por USB» activa y un cable de datos.',
    );
  }
  const targets = devices.filter((d) => d.model && TARGET_MODEL.test(d.model));
  if (targets.length === 1) return targets[0];
  if (devices.length === 1) return devices[0];
  throw new LocalApiError(
    'MANY_DEVICES',
    'Hay más de un teléfono conectado. Deja solo el que quieres leer.',
  );
}

/** Sesión del navegador contra el servidor local. En esta fase solo lee. */
export class LocalAdbSession {
  readonly canWrite = false;
  private serial: string | null = null;
  private attempt = 0;

  get isConnected(): boolean {
    return this.serial !== null;
  }

  async connect(
    onStatusChange?: (state: 'connecting' | 'awaiting_auth') => void,
    onDisconnect?: () => void,
  ): Promise<void> {
    const attempt = ++this.attempt;
    onStatusChange?.('connecting');

    for (;;) {
      const { adbVersion, devices } = await request<{
        adbVersion: string | null;
        devices: LocalDevice[];
      }>('/status');
      if (attempt !== this.attempt) {
        throw new LocalApiError('CANCELLED', 'Conexión cancelada.');
      }
      if (!adbVersion) {
        throw new LocalApiError(
          'ADB_MISSING',
          'No se encontró adb.exe. Revisa la carpeta tools/platform-tools.',
        );
      }
      const device = pickDevice(devices);
      if (device.state === 'device') {
        this.serial = device.serial;
        void this.watch(attempt, onDisconnect);
        return;
      }
      if (device.state !== 'unauthorized' && device.state !== 'authorizing') {
        throw new LocalApiError(
          'OFFLINE',
          `El teléfono no está listo (estado: ${device.state}). Vuelve a conectar el cable.`,
        );
      }
      onStatusChange?.('awaiting_auth');
      await wait(POLL_MS);
    }
  }

  async disconnect(): Promise<void> {
    this.attempt += 1;
    this.serial = null;
  }

  readDeviceProfile = () => this.read<DeviceProfile>('profile');
  readRootDiagnostics = () => this.read<RootDiagnosticsResult>('root');
  readAnimationScales: SamsungAdbSession['readAnimationScales'] = () => this.read('scales');
  readSdVolume: SamsungAdbSession['readSdVolume'] = () => this.read('sd-volume');
  readAppDiskStats: SamsungAdbSession['readAppDiskStats'] = () => this.read('app-sizes');
  scanStorageAndWhatsApp: SamsungAdbSession['scanStorageAndWhatsApp'] = () =>
    this.read('storage');

  readPackageStates: SamsungAdbSession['readPackageStates'] = async () => {
    const raw = await this.read<{
      states: [string, PackageDeviceState][];
      thirdParty: string[];
    }>('packages');
    return { states: new Map(raw.states), thirdParty: new Set(raw.thirdParty) };
  };

  runConsoleCommand = async (command: string): Promise<ShellResult> => {
    const { data } = await request<{ data: ShellResult }>(`${this.devicePath()}/console`, {
      command,
    });
    return data;
  };

  // Acciones que modifican el teléfono: sin ruta en el servidor hasta la fase 4.
  runShell: SamsungAdbSession['runShell'] = () => this.unavailable();
  deleteMediaFiles: SamsungAdbSession['deleteMediaFiles'] = () => this.unavailable();
  emptyMediaFolder: SamsungAdbSession['emptyMediaFolder'] = () => this.unavailable();
  moveFolderMediaToSdChunked: SamsungAdbSession['moveFolderMediaToSdChunked'] = () =>
    this.unavailable();
  diagnoseSdCard: SamsungAdbSession['diagnoseSdCard'] = () => this.unavailable();
  openAppStorageSettings: SamsungAdbSession['openAppStorageSettings'] = () =>
    this.unavailable();
  rebootToMode: SamsungAdbSession['rebootToMode'] = () => this.unavailable();

  private devicePath(): string {
    if (!this.serial) {
      throw new LocalApiError('NO_DEVICE', 'No hay ningún teléfono conectado.');
    }
    return `/devices/${encodeURIComponent(this.serial)}`;
  }

  private async read<T>(operation: string): Promise<T> {
    return (await request<{ data: T }>(`${this.devicePath()}/${operation}`)).data;
  }

  private unavailable(): Promise<never> {
    return Promise.reject(
      new LocalApiError('READ_ONLY', 'Albor está en modo solo lectura: esta acción aún no está disponible.'),
    );
  }

  /** Detecta que se quitó el cable aunque no haya ninguna lectura en curso. */
  private async watch(attempt: number, onDisconnect?: () => void): Promise<void> {
    while (attempt === this.attempt) {
      await wait(HEARTBEAT_MS);
      if (attempt !== this.attempt) return;
      const alive = await request<{ devices: LocalDevice[] }>('/status')
        .then((s) => s.devices.some((d) => d.serial === this.serial && d.state === 'device'))
        .catch(() => false);
      if (!alive && attempt === this.attempt) {
        this.attempt += 1;
        this.serial = null;
        onDisconnect?.();
      }
    }
  }
}
