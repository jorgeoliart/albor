import { Adb, AdbDaemonTransport } from '@yume-chan/adb';
import AdbWebCredentialStore from '@yume-chan/adb-credential-web';
import { AdbDaemonWebUsbDeviceManager } from '@yume-chan/adb-daemon-webusb';
import type {
  AnimationScale,
  AppDiskStat,
  AppDiskStatsResult,
  DeviceProfile,
  LargeMediaFile,
  PackageDeviceState,
  RootDiagnosticsResult,
  SdDiagnosticsResult,
  StorageFolderStat,
  StorageScanResult,
  StorageVolumeInfo,
  WebUsbSupportInfo,
} from '../types';
import {
  SafetyGateError,
  getBatteryBlockReason,
  isRebootCommand,
} from '../utils/safetyGate';

export interface ShellResult {
  output: string;
  exitCode: number;
}

export function detectWebUsbSupport(): WebUsbSupportInfo {
  const secureContext = typeof window !== 'undefined' && window.isSecureContext;
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }

  let policyBlocked = false;
  try {
    const doc = document as Document & {
      permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
      featurePolicy?: { allowsFeature?: (name: string) => boolean };
    };
    const policy = doc.permissionsPolicy ?? doc.featurePolicy;
    if (policy && typeof policy.allowsFeature === 'function') {
      policyBlocked = !policy.allowsFeature('usb');
    }
  } catch {
    policyBlocked = false;
  }

  const hasApi = Boolean(AdbDaemonWebUsbDeviceManager.BROWSER);

  if (!secureContext) {
    return {
      supported: false,
      inIframe,
      secureContext,
      policyBlocked,
      reason: 'WebUSB requiere HTTPS o localhost. Puedes usar los scripts de Windows en cualquier entorno.',
    };
  }

  if (!hasApi) {
    return {
      supported: false,
      inIframe,
      secureContext,
      policyBlocked,
      reason: 'Este navegador no soporta WebUSB. Abre esta herramienta en Google Chrome o Microsoft Edge, o descarga los scripts para Windows.',
    };
  }

  if (policyBlocked) {
    return {
      supported: false,
      inIframe,
      secureContext,
      policyBlocked: true,
      reason: 'Esta vista embebida bloquea el acceso directo a puertos USB por política del navegador. Ábrela en una pestaña independiente o usa los scripts locales para Windows.',
    };
  }

  return {
    supported: true,
    inIframe,
    secureContext,
    policyBlocked: false,
    reason: null,
  };
}

export function formatAdbError(
  err: unknown,
  context: 'connect' | 'command' = 'connect',
): string {
  const raw = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';

  if (err instanceof SafetyGateError) return raw;

  if (name === 'NotFoundError' || raw.includes('No device selected')) {
    return 'No apareció o no se eligió ningún Samsung compatible con ADB en la ventana USB. Esto ocurre si la «Depuración por USB» está apagada, el cable es solo de carga o falta el controlador Samsung/WinUSB en Windows.';
  }
  if (name === 'SecurityError' || raw.toLowerCase().includes('permissions policy')) {
    return 'El navegador bloqueó WebUSB en este contexto embebido. Abre la app en una pestaña independiente (Chrome/Edge) o usa los scripts para Windows.';
  }
  if (
    name === 'NetworkError' ||
    name === 'InvalidStateError' ||
    raw.toLowerCase().includes('claiminterface') ||
    raw.toLowerCase().includes('unable to claim')
  ) {
    if (context === 'command') {
      const detail = `${name ? `${name}: ` : ''}${raw}`.trim();
      return `La transferencia USB se interrumpió o la sesión se cerró (cable flojo, pantalla bloqueada o error de E/S en la SD). Detalle técnico: ${detail}`;
    }
    return 'El puerto USB está ocupado por otro programa (por ejemplo, adb.exe abierto, Smart Switch o otra pestaña). Ciérralos y vuelve a intentar.';
  }
  if (raw.toLowerCase().includes('access denied')) {
    return 'Acceso denegado al dispositivo USB. Verifica que instalaste Samsung Android USB Driver y que aceptaste «Permitir depuración por USB» en la pantalla del móvil.';
  }
  return `Error de conexión ADB: ${raw}`;
}

export interface RawUsbProbeResult {
  found: boolean;
  label: string;
  vendorHex: string | null;
  hasAdbInterface: boolean;
  detail: string;
}

interface RawUsbAlt {
  interfaceClass: number;
  interfaceSubclass: number;
  interfaceProtocol: number;
}

interface RawUsbDevice {
  vendorId: number;
  productName?: string;
  manufacturerName?: string;
  configurations: {
    interfaces: {
      alternates: RawUsbAlt[];
    }[];
  }[];
}

interface RawUsbManager {
  requestDevice(options: { filters: Record<string, never>[] }): Promise<RawUsbDevice>;
}

export async function probeRawUsbDevice(): Promise<RawUsbProbeResult> {
  const usb = (navigator as Navigator & { usb?: RawUsbManager }).usb;
  if (!usb) {
    return {
      found: false,
      label: 'WebUSB no disponible',
      vendorHex: null,
      hasAdbInterface: false,
      detail: 'Abre esta herramienta en Google Chrome o Microsoft Edge.',
    };
  }

  try {
    const dev = await usb.requestDevice({ filters: [] });
    const hasAdbInterface = dev.configurations.some((cfg) =>
      cfg.interfaces.some((iface) =>
        iface.alternates.some(
          (alt) =>
            alt.interfaceClass === 0xff &&
            alt.interfaceSubclass === 0x42 &&
            alt.interfaceProtocol === 0x01,
        ),
      ),
    );
    const vendorHex = `0x${dev.vendorId.toString(16).padStart(4, '0')}`;
    const isSamsung = dev.vendorId === 0x04e8;
    const label =
      dev.productName ||
      dev.manufacturerName ||
      (isSamsung ? 'Teléfono Samsung' : 'Dispositivo USB');

    if (hasAdbInterface) {
      return {
        found: true,
        label,
        vendorHex,
        hasAdbInterface: true,
        detail:
          'Windows sí expone la interfaz ADB de este dispositivo. Vuelve a pulsar «Conectar por WebUSB» y elígelo. Si vuelve a fallar, instala o vincula el controlador WinUSB (por ejemplo, con Zadig) o usa los scripts locales para Windows.',
      };
    }

    return {
      found: true,
      label,
      vendorHex,
      hasAdbInterface: false,
      detail: isSamsung
        ? 'Tu PC sí detecta el Samsung por el cable, pero no está mostrando la interfaz ADB. En el teléfono desbloquea la pantalla, activa Opciones de desarrollador → Depuración por USB, cambia el modo USB a Transferencia de archivos (MTP) y reconecta el cable.'
        : 'Este dispositivo USB no expone interfaz ADB. Verifica si seleccionaste el Samsung o si está en modo de solo carga.',
    };
  } catch {
    return {
      found: false,
      label: 'Ningún dispositivo seleccionado',
      vendorHex: null,
      hasAdbInterface: false,
      detail:
        'Si el Samsung ni siquiera apareció en la lista sin filtro, prueba otro cable USB de datos y otro puerto USB trasero de tu computadora.',
    };
  }
}

export class SamsungAdbSession {
  private adb: Adb | null = null;
  private pendingConnection: {
    readable: { cancel: () => Promise<unknown> };
    writable: { close: () => Promise<unknown> };
  } | null = null;
  private credentialStore = new AdbWebCredentialStore('ConsolaSamsungADB');

  get isConnected(): boolean {
    return this.adb !== null;
  }

  async connect(
    onStatusChange?: (state: 'connecting' | 'awaiting_auth') => void,
    onDisconnect?: () => void,
  ): Promise<void> {
    const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
    if (!manager) {
      throw new Error('WebUSB no está disponible en este navegador.');
    }

    onStatusChange?.('connecting');
    const device = await manager.requestDevice();
    if (!device) {
      const cancelErr = new Error('No device selected');
      cancelErr.name = 'NotFoundError';
      throw cancelErr;
    }

    const connection = await device.connect();
    this.pendingConnection = connection;
    onStatusChange?.('awaiting_auth');

    let transport: AdbDaemonTransport;
    try {
      transport = await AdbDaemonTransport.authenticate({
        serial: device.serial,
        connection,
        credentialStore: this.credentialStore,
      });
    } finally {
      if (this.pendingConnection === connection) {
        this.pendingConnection = null;
      }
    }

    this.adb = new Adb(transport);

    transport.disconnected.then(() => {
      if (this.adb?.transport === transport) {
        this.adb = null;
        onDisconnect?.();
      }
    });
  }

  async disconnect(): Promise<void> {
    if (this.pendingConnection) {
      const pending = this.pendingConnection;
      this.pendingConnection = null;
      try {
        await pending.readable.cancel();
      } catch {
        // Ignore cancel errors if already closed.
      }
      try {
        await pending.writable.close();
      } catch {
        // Ignore close errors if already closed.
      }
    }
    if (!this.adb) return;
    const current = this.adb;
    this.adb = null;
    try {
      await current.close();
    } catch {
      // Ignore close errors when USB cable is already unplugged.
    }
  }

  async runShell(command: string): Promise<ShellResult> {
    if (!this.adb) {
      throw new Error('No hay ningún teléfono conectado por WebUSB.');
    }

    const shellProtocol = this.adb.subprocess.shellProtocol;
    if (shellProtocol?.isSupported) {
      const res = await shellProtocol.spawnWaitText(command);
      const combined = [res.stdout, res.stderr]
        .map((s) => s.trim())
        .filter(Boolean)
        .join('\n');
      return { output: combined, exitCode: res.exitCode };
    }

    const output = await this.adb.subprocess.noneProtocol.spawnWaitText(command);
    return { output: output.trim(), exitCode: 0 };
  }

  private async runShellExact(command: string): Promise<ShellResult> {
    if (!this.adb) {
      throw new Error('No hay ningún teléfono conectado por WebUSB.');
    }
    const shellProtocol = this.adb.subprocess.shellProtocol;
    if (shellProtocol?.isSupported) {
      const res = await shellProtocol.spawnWaitText([command]);
      const combined = [res.stdout, res.stderr]
        .map((s) => s.trim())
        .filter(Boolean)
        .join('\n');
      return { output: combined, exitCode: res.exitCode };
    }
    const output = await this.adb.subprocess.noneProtocol.spawnWaitText([command]);
    return { output: output.trim(), exitCode: 0 };
  }

  async scanStorageAndWhatsApp(): Promise<StorageScanResult> {
    // Detect Phone & SD volumes
    const storageListOut = (await this.safeShellExact('ls -1 /storage')).trim();
    const sdCandidates = storageListOut
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^[0-9A-F]{4}-[0-9A-F]{4}$/i.test(s));
    const sdCardPath = sdCandidates.length > 0 ? `/storage/${sdCandidates[0]}` : null;

    const phoneDf = await this.safeShellExact('df -k /data');
    const phoneParsed = parseDataStorage(phoneDf);
    const phoneVolume: StorageVolumeInfo | null =
      phoneParsed.totalGb !== null &&
      phoneParsed.usedGb !== null &&
      phoneParsed.freeGb !== null
        ? {
            label: 'Phone (memoria interna)',
            path: '/sdcard',
            totalGb: phoneParsed.totalGb,
            usedGb: phoneParsed.usedGb,
            freeGb: phoneParsed.freeGb,
          }
        : null;

    let sdVolume: StorageVolumeInfo | null = null;
    if (sdCardPath) {
      const sdDf = await this.safeShellExact(`df -k ${shellQuote(sdCardPath)}`);
      const sdParsed = parseDataStorage(sdDf);
      if (
        sdParsed.totalGb !== null &&
        sdParsed.usedGb !== null &&
        sdParsed.freeGb !== null
      ) {
        sdVolume = {
          label: 'Card (tarjeta microSD)',
          path: sdCardPath,
          totalGb: sdParsed.totalGb,
          usedGb: sdParsed.usedGb,
          freeGb: sdParsed.freeGb,
        };
      }
    }

    // Detect WhatsApp Media path (Android 11+ scoped vs Android 9/10 legacy)
    const waCandidates = [
      '/sdcard/Android/media/com.whatsapp/WhatsApp/Media',
      '/sdcard/WhatsApp/Media',
    ];
    let whatsappBasePath: string | null = null;
    for (const candidate of waCandidates) {
      const check = await this.safeShellExact(
        `[ -d ${shellQuote(candidate)} ] && echo OK`,
      );
      if (check.includes('OK')) {
        whatsappBasePath = candidate;
        break;
      }
    }

    const folderSpecs: {
      id: string;
      label: string;
      path: string;
      safeToEmpty: boolean;
      note: string;
    }[] = [];

    if (whatsappBasePath) {
      folderSpecs.push(
        {
          id: 'wa-video-sent',
          label: 'WhatsApp Videos enviados',
          path: `${whatsappBasePath}/WhatsApp Video/Sent`,
          safeToEmpty: true,
          note: 'Copias de videos que ya enviaste (suelen duplicar espacio).',
        },
        {
          id: 'wa-video',
          label: 'WhatsApp Videos recibidos',
          path: `${whatsappBasePath}/WhatsApp Video`,
          safeToEmpty: false,
          note: 'Videos guardados en chats. Revisa o muévelos a la SD antes de borrar.',
        },
        {
          id: 'wa-images-sent',
          label: 'WhatsApp Imágenes enviadas',
          path: `${whatsappBasePath}/WhatsApp Images/Sent`,
          safeToEmpty: true,
          note: 'Copias de fotos que tú enviaste.',
        },
        {
          id: 'wa-images',
          label: 'WhatsApp Imágenes recibidas',
          path: `${whatsappBasePath}/WhatsApp Images`,
          safeToEmpty: false,
          note: 'Fotos recibidas por chat.',
        },
        {
          id: 'wa-statuses',
          label: 'WhatsApp Estados (.Statuses)',
          path: `${whatsappBasePath}/.Statuses`,
          safeToEmpty: true,
          note: 'Caché oculta de estados vistos recientemente.',
        },
        {
          id: 'wa-docs',
          label: 'WhatsApp Documentos',
          path: `${whatsappBasePath}/WhatsApp Documents`,
          safeToEmpty: false,
          note: 'PDF y archivos recibidos en chats.',
        },
        {
          id: 'wa-voice',
          label: 'WhatsApp Notas de voz',
          path: `${whatsappBasePath}/WhatsApp Voice Notes`,
          safeToEmpty: false,
          note: 'Audios recibidos y enviados.',
        },
      );
    }

    folderSpecs.push(
      {
        id: 'downloads',
        label: 'Descargas (Download)',
        path: '/sdcard/Download',
        safeToEmpty: false,
        note: 'APK antiguos, PDFs y archivos descargados del navegador.',
      },
      {
        id: 'camera',
        label: 'Cámara (DCIM/Camera)',
        path: '/sdcard/DCIM/Camera',
        safeToEmpty: false,
        note: 'Fotos y videos tomados con la cámara del teléfono.',
      },
    );

    const folders: StorageFolderStat[] = [];
    for (const spec of folderSpecs) {
      const exists = await this.safeShellExact(
        `[ -d ${shellQuote(spec.path)} ] && echo OK`,
      );
      if (!exists.includes('OK')) continue;

      const duOut = await this.safeShellExact(
        `du -sk ${shellQuote(spec.path)} 2>/dev/null`,
      );
      const countOut = await this.safeShellExact(
        `find ${shellQuote(spec.path)} -maxdepth 1 -type f 2>/dev/null | wc -l`,
      );
      const kbMatch = duOut.match(/^\s*(\d+)/);
      const sizeKb = kbMatch ? Number.parseInt(kbMatch[1], 10) : 0;
      const fileCount = Number.parseInt(countOut.trim(), 10) || 0;

      folders.push({
        ...spec,
        sizeMb: Math.round((sizeKb / 1024) * 10) / 10,
        fileCount,
      });
    }

    // Also inspect top largest individual files (> 2 MB) across media folders
    const scanRoots = folders
      .filter((f) =>
        [
          'wa-video',
          'wa-video-sent',
          'wa-docs',
          'downloads',
          'camera',
        ].includes(f.id),
      )
      .map((f) => f);

    const largestFiles: LargeMediaFile[] = [];
    for (const root of scanRoots) {
      const out = await this.safeShellExact(
        `find ${shellQuote(root.path)} -maxdepth 1 -type f -size +2048k -exec ls -ln {} + 2>/dev/null`,
      );
      for (const line of out.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        // Typical ls -ln: -rw-rw---- 1 0 9997 12345678 2024-01-01 10:00 /sdcard/...
        const match = trimmed.match(/^\S+\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\S+\s+\S+\s+(.+)$/);
        if (!match) continue;
        const bytes = Number.parseInt(match[1], 10);
        const fullPath = match[2].trim();
        if (!Number.isFinite(bytes) || !fullPath) continue;
        const name = fullPath.split('/').pop() || fullPath;
        largestFiles.push({
          path: fullPath,
          name,
          folderLabel: root.label,
          sizeMb: Math.round((bytes / (1024 * 1024)) * 10) / 10,
        });
      }
    }

    largestFiles.sort((a, b) => b.sizeMb - a.sizeMb);

    return {
      scannedAt: new Date().toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      whatsappBasePath,
      sdCardPath,
      phoneVolume,
      sdVolume,
      folders,
      largestFiles: largestFiles.slice(0, 30),
    };
  }

  async deleteMediaFiles(paths: string[]): Promise<{ deleted: number; errors: string[] }> {
    let deleted = 0;
    const errors: string[] = [];
    for (const p of paths) {
      if (!isAllowedMediaPath(p)) {
        errors.push(`Ruta protegida omitida: ${p}`);
        continue;
      }
      const res = await this.runShellExact(`rm -f ${shellQuote(p)}`);
      if (res.exitCode === 0 && !res.output.toLowerCase().includes('permission denied')) {
        deleted += 1;
      } else {
        errors.push(`${p}: ${res.output || 'Error al borrar'}`);
      }
    }
    return { deleted, errors };
  }

  async emptyMediaFolder(path: string): Promise<ShellResult> {
    if (!isAllowedMediaPath(path)) {
      return { output: 'Ruta protegida por seguridad.', exitCode: 1 };
    }
    // Only delete regular files inside that folder (depth 1) so subfolders like Sent stay intact unless targeted directly.
    return this.runShellExact(
      `find ${shellQuote(path)} -maxdepth 1 -type f -delete`,
    );
  }

  async moveFolderMediaToSdChunked(
    sourcePath: string,
    sdCardPath: string,
    folderId: string,
    options?: {
      onProgress?: (info: {
        moved: number;
        total: number;
        failed: number;
        currentName: string;
      }) => void;
      shouldCancel?: () => boolean;
    },
  ): Promise<{
    moved: number;
    total: number;
    failed: number;
    cancelled: boolean;
    targetDir: string;
    error: string | null;
  }> {
    if (!isAllowedMediaPath(sourcePath)) {
      return {
        moved: 0,
        total: 0,
        failed: 0,
        cancelled: false,
        targetDir: '',
        error: 'Ruta de origen protegida.',
      };
    }

    const targetDir =
      folderId === 'camera'
        ? `${sdCardPath}/Respaldo-Camara`
        : folderId === 'downloads'
          ? `${sdCardPath}/Respaldo-Descargas`
          : `${sdCardPath}/Respaldo-WhatsApp/${folderId}`;

    // Pre-check destination creation and write access (fails fast if SD is read-only or restricted)
    const probeFile = `${targetDir}/.adb_write_check`;
    const probeRes = await this.runShellExact(
      `mkdir -p ${shellQuote(targetDir)} && touch ${shellQuote(probeFile)} && rm -f ${shellQuote(probeFile)} && echo WRITE_OK`,
    );
    if (!probeRes.output.includes('WRITE_OK')) {
      return {
        moved: 0,
        total: 0,
        failed: 0,
        cancelled: false,
        targetDir,
        error:
          probeRes.output ||
          `No se pudo escribir en ${targetDir}. Verifica permisos de la tarjeta SD.`,
      };
    }

    // List regular files at depth 1 (skipping .nomedia)
    const listRes = await this.runShellExact(
      `find ${shellQuote(sourcePath)} -maxdepth 1 -type f ! -name '.nomedia' 2>/dev/null`,
    );
    const files = listRes.output
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith(sourcePath));

    const total = files.length;
    if (total === 0) {
      return {
        moved: 0,
        total: 0,
        failed: 0,
        cancelled: false,
        targetDir,
        error: null,
      };
    }

    let moved = 0;
    let failed = 0;
    let cancelled = false;
    let fatalError: string | null = null;

    options?.onProgress?.({ moved: 0, total, failed: 0, currentName: '' });

    // Move one file per short ADB command so older Samsung adbd never drops on long (>4 KB) command strings.
    for (let i = 0; i < total; i += 1) {
      if (options?.shouldCancel?.()) {
        cancelled = true;
        break;
      }

      const src = files[i];
      const name = src.split('/').pop() || src;
      const dst = `${targetDir}/${name}`;
      const qSrc = shellQuote(src);
      const qDst = shellQuote(dst);

      // Plain cp (no -a/-p) works on FAT32/exFAT microSD cards. Verify exact byte size before deleting source.
      const cmd =
        `s=${qSrc}; d=${qDst}; ` +
        `if err=$(cp "$s" "$d" 2>&1); then ` +
        `ss=$(stat -c %s "$s" 2>/dev/null); ds=$(stat -c %s "$d" 2>/dev/null); ` +
        `if [ -n "$ss" ] && [ "$ss" = "$ds" ]; then rm -f "$s" && echo "MOVED_OK"; ` +
        `else echo "MOVED_SIZE_ERR:$ss:$ds"; fi; ` +
        `else echo "MOVED_CP_ERR:$err"; fi`;

      const res = await this.runShellExact(cmd);
      const lines = res.output
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const okLine = lines.some((l) => l === 'MOVED_OK');
      if (okLine) {
        moved += 1;
      } else {
        failed += 1;
        const cpErrLine = lines.find((l) => l.startsWith('MOVED_CP_ERR:'));
        const sizeErrLine = lines.find((l) => l.startsWith('MOVED_SIZE_ERR:'));
        if (cpErrLine) {
          const detail = cpErrLine.slice('MOVED_CP_ERR:'.length).trim();
          fatalError = detail || `No se pudo copiar ${name}`;
        } else if (sizeErrLine) {
          fatalError = `El tamaño no coincidió al copiar ${name} (${sizeErrLine.slice('MOVED_SIZE_ERR:'.length)}). Original conservado en Phone.`;
        } else if (!fatalError) {
          fatalError = res.output || `Error desconocido moviendo ${name}`;
        }
      }

      if (i % 2 === 0 || i === total - 1 || !okLine) {
        options?.onProgress?.({ moved, total, failed, currentName: name });
      }

      if (
        fatalError &&
        /permission denied|no space left|read-only|i\/o error|enospc|operation not permitted/i.test(
          fatalError,
        )
      ) {
        break;
      }
    }

    return {
      moved,
      total,
      failed,
      cancelled,
      targetDir,
      error: fatalError,
    };
  }

  async diagnoseSdCard(sdCardPathHint?: string | null): Promise<SdDiagnosticsResult> {
    const checkedAt = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    // Check active USB/MTP mode (helps explain empty Windows Explorer)
    const usbStateRaw = (
      (await this.safeProp('sys.usb.state')) ||
      (await this.safeProp('sys.usb.config'))
    ).trim();
    const usbState = usbStateRaw || null;
    const mtpEnabled = usbState ? usbState.toLowerCase().includes('mtp') : null;

    let sdCardPath = sdCardPathHint || null;
    if (!sdCardPath) {
      const storageListOut = (await this.safeShellExact('ls -1 /storage')).trim();
      const sdCandidates = storageListOut
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => /^[0-9A-F]{4}-[0-9A-F]{4}$/i.test(s));
      sdCardPath = sdCandidates.length > 0 ? `/storage/${sdCandidates[0]}` : null;
    }

    if (!sdCardPath) {
      return {
        checkedAt,
        sdCardPath: null,
        mountLine: null,
        fsType: null,
        mountMode: 'unknown',
        usbState,
        mtpEnabled,
        writeOk: false,
        readVerifyOk: false,
        deleteOk: false,
        writeSpeedMbPs: null,
        readSpeedMbPs: null,
        testSizeMb: 1,
        leftoverBackups: [],
        kernelIssues: [],
        verdict: 'missing',
        summary:
          'Android no muestra ninguna tarjeta microSD montada en /storage. Puede estar mal insertada, sucia o dañada físicamente.',
        errorDetail: null,
      };
    }

    const sdId = sdCardPath.split('/').pop() || sdCardPath;

    // 1. Mount mode and filesystem type
    const mountOut = await this.safeShellExact(`mount | grep -i ${shellQuote(sdId)}`);
    const mountLines = mountOut
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const mountLine = mountLines[0] || null;

    let fsType: string | null = null;
    let mountMode: 'rw' | 'ro' | 'unknown' = 'unknown';
    if (mountLine) {
      const typeMatch = mountLine.match(/\btype\s+(\S+)/i);
      if (typeMatch) fsType = typeMatch[1];
      if (/\(ro[\s,)]/i.test(mountLine) || /\bro,/.test(mountLine)) {
        mountMode = 'ro';
      } else if (/\(rw[\s,)]/i.test(mountLine) || /\brw,/.test(mountLine)) {
        mountMode = 'rw';
      }
    }

    // 2. Real 1 MB write + checksum verify + delete test
    const testSizeMb = 1;
    const srcTmp = '/data/local/tmp/.adb_sd_diag_src.bin';
    const dstTmp = `${sdCardPath}/.adb_sd_diag_dst.bin`;
    const qSrc = shellQuote(srcTmp);
    const qDst = shellQuote(dstTmp);

    let writeOk = false;
    let readVerifyOk = false;
    let deleteOk = false;
    let writeSpeedMbPs: number | null = null;
    let readSpeedMbPs: number | null = null;
    let errorDetail: string | null = null;

    try {
      await this.safeShellExact(
        `dd if=/dev/urandom of=${qSrc} bs=65536 count=16 2>/dev/null || dd if=/dev/zero of=${qSrc} bs=65536 count=16 2>/dev/null`,
      );
      const srcHashOut = await this.safeShellExact(
        `md5sum ${qSrc} 2>/dev/null || sha256sum ${qSrc} 2>/dev/null`,
      );
      const srcHash = srcHashOut.trim().split(/\s+/)[0] || '';

      const wStart = performance.now();
      const wRes = await this.runShellExact(`cp ${qSrc} ${qDst} 2>&1 && sync`);
      const wSec = Math.max((performance.now() - wStart) / 1000, 0.05);

      if (wRes.exitCode === 0 && !/permission denied|read-only|i\/o error|no space/i.test(wRes.output)) {
        writeOk = true;
        writeSpeedMbPs = Math.round((testSizeMb / wSec) * 10) / 10;

        const rStart = performance.now();
        const dstHashOut = await this.safeShellExact(
          `md5sum ${qDst} 2>/dev/null || sha256sum ${qDst} 2>/dev/null`,
        );
        const rSec = Math.max((performance.now() - rStart) / 1000, 0.05);
        const dstHash = dstHashOut.trim().split(/\s+/)[0] || '';

        if (srcHash && dstHash && srcHash === dstHash) {
          readVerifyOk = true;
          readSpeedMbPs = Math.round((testSizeMb / rSec) * 10) / 10;
        } else {
          errorDetail =
            `La suma de verificación no coincidió (origen: ${srcHash.slice(0, 8) || 'n/a'} vs SD: ${dstHash.slice(0, 8) || 'n/a'}). Posible corrupción o daño en la microSD.`;
        }
      } else {
        errorDetail = wRes.output || 'Falló la escritura de prueba en la tarjeta microSD.';
      }

      const rmRes = await this.runShellExact(`rm -f ${qDst} 2>&1`);
      deleteOk = rmRes.exitCode === 0 && !rmRes.output.toLowerCase().includes('error');
    } catch (err) {
      errorDetail = formatAdbError(err, 'command');
    } finally {
      await this.safeShellExact(`rm -f ${qSrc} ${qDst} 2>/dev/null`);
    }

    // 3. Check leftover backup folders on SD card
    const backupNames = [
      'Respaldo-Camara',
      'Respaldo-Descargas',
      'Respaldo-WhatsApp',
    ];
    const leftoverBackups: { name: string; sizeMb: number; fileCount: number }[] = [];
    for (const name of backupNames) {
      const full = `${sdCardPath}/${name}`;
      const exists = await this.safeShellExact(`[ -d ${shellQuote(full)} ] && echo OK`);
      if (!exists.includes('OK')) continue;
      const duOut = await this.safeShellExact(`du -sk ${shellQuote(full)} 2>/dev/null`);
      const countOut = await this.safeShellExact(
        `find ${shellQuote(full)} -type f 2>/dev/null | wc -l`,
      );
      const kbMatch = duOut.match(/^\s*(\d+)/);
      const sizeKb = kbMatch ? Number.parseInt(kbMatch[1], 10) : 0;
      const fileCount = Number.parseInt(countOut.trim(), 10) || 0;
      leftoverBackups.push({
        name,
        sizeMb: Math.round((sizeKb / 1024) * 10) / 10,
        fileCount,
      });
    }

    // 4. Inspect recent kernel/logcat storage errors (best effort without root)
    const errRegex =
      /i\/o error|read-only file system|remounting filesystem|fat-fs|exfat.*err|mmcblk.*error|corrupt|sd card removed/i;
    const logOut = await this.safeShellExact(
      `logcat -d -t 250 2>/dev/null | grep -iE 'i/o error|read-only file system|fat-fs|exfat|mmcblk|corrupt|vold' | tail -n 12`,
    );
    const kernelIssues = logOut
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && errRegex.test(l))
      .slice(0, 6);

    let verdict: SdDiagnosticsResult['verdict'] = 'healthy';
    let summary =
      'La tarjeta microSD responde correctamente: lectura, escritura, integridad de datos y borrado superaron la prueba.';

    if (mountMode === 'ro' || !writeOk || !readVerifyOk) {
      verdict = 'critical';
      summary =
        mountMode === 'ro'
          ? 'La microSD está montada en modo solo lectura (ro). Suele indicar corrupción lógica o desgaste físico.'
          : !writeOk
            ? 'No se pudo escribir en la microSD. Puede estar dañada, bloqueada por permisos o en solo lectura.'
            : 'La microSD permitió escribir pero los datos leídos no coincidieron. Haz respaldo inmediato y reemplázala.';
    } else if (!deleteOk || kernelIssues.length > 0 || (writeSpeedMbPs !== null && writeSpeedMbPs < 1)) {
      verdict = 'warning';
      summary =
        'La microSD funciona, pero presentó alertas (errores recientes de sistema, borrado fallido o escritura muy lenta).';
    }

    return {
      checkedAt,
      sdCardPath,
      mountLine,
      fsType,
      mountMode,
      usbState,
      mtpEnabled,
      writeOk,
      readVerifyOk,
      deleteOk,
      writeSpeedMbPs,
      readSpeedMbPs,
      testSizeMb,
      leftoverBackups,
      kernelIssues,
      verdict,
      summary,
      errorDetail,
    };
  }

  async readDeviceProfile(): Promise<DeviceProfile> {
    const [
      manufacturer,
      brand,
      model,
      deviceCode,
      androidVersion,
      sdkStr,
      oneUiRaw,
      securityPatch,
      batteryRaw,
      storageRaw,
      memRaw,
    ] = await Promise.all([
      this.safeProp('ro.product.manufacturer'),
      this.safeProp('ro.product.brand'),
      this.safeProp('ro.product.model'),
      this.safeProp('ro.product.device'),
      this.safeProp('ro.build.version.release'),
      this.safeProp('ro.build.version.sdk'),
      this.safeProp('ro.build.version.oneui'),
      this.safeProp('ro.build.version.security_patch'),
      this.safeShell('dumpsys battery'),
      this.safeShell('df -k /data'),
      this.safeShell('cat /proc/meminfo'),
    ]);

    const battery = parseBatteryInfo(batteryRaw);
    const storage = parseDataStorage(storageRaw);
    const ram = parseMemInfo(memRaw);

    return {
      serial: this.adb?.serial ?? 'Desconocido',
      manufacturer: manufacturer || 'Samsung',
      brand: brand || 'samsung',
      model: model || 'Modelo Samsung',
      deviceCode: deviceCode || '',
      androidVersion: androidVersion || 'Desconocido',
      sdkLevel: Number.parseInt(sdkStr, 10) || 0,
      oneUiVersion: formatOneUiVersion(oneUiRaw),
      securityPatch: securityPatch || 'No disponible',
      batteryLevel: battery.level,
      batteryStatus: battery.status,
      batteryTempC: battery.tempC,
      storageTotalGb: storage.totalGb,
      storageUsedGb: storage.usedGb,
      storageFreeGb: storage.freeGb,
      ramTotalMb: ram.totalMb,
      ramAvailableMb: ram.availableMb,
      connectedAt: new Date().toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
  }

  async readPackageStates(): Promise<{
    states: Map<string, PackageDeviceState>;
    thirdParty: Set<string>;
  }> {
    const parseList = (text: string) => {
      const set = new Set<string>();
      for (const line of text.split(/\r?\n/)) {
        const cleaned = line.trim();
        if (cleaned.startsWith('package:')) {
          const pkg = cleaned.slice('package:'.length).trim();
          if (pkg) set.add(pkg);
        }
      }
      return set;
    };

    // Sequential calls are more reliable on older Samsung adbd daemons.
    const allOut = await this.safeShell('pm list packages -u');
    const enabledOut = await this.safeShell('pm list packages -e');
    const disabledOut = await this.safeShell('pm list packages -d');
    const thirdPartyOut = await this.safeShell('pm list packages -3');

    const all = parseList(allOut);
    const enabled = parseList(enabledOut);
    const disabled = parseList(disabledOut);
    const thirdParty = parseList(thirdPartyOut);

    if (all.size === 0) {
      enabled.forEach((p) => all.add(p));
      disabled.forEach((p) => all.add(p));
      thirdParty.forEach((p) => all.add(p));
    }

    const states = new Map<string, PackageDeviceState>();
    all.forEach((pkg) => {
      if (disabled.has(pkg)) {
        states.set(pkg, 'disabled');
      } else if (enabled.has(pkg)) {
        states.set(pkg, 'installed');
      } else if (enabled.size === 0 && disabled.size === 0) {
        states.set(pkg, 'installed');
      } else {
        states.set(pkg, 'uninstalled');
      }
    });

    return { states, thirdParty };
  }

  async readAnimationScales(): Promise<{
    window: AnimationScale;
    transition: AnimationScale;
    animator: AnimationScale;
  }> {
    const [w, t, a] = await Promise.all([
      this.safeShell('settings get global window_animation_scale'),
      this.safeShell('settings get global transition_animation_scale'),
      this.safeShell('settings get global animator_duration_scale'),
    ]);
    return {
      window: normalizeScale(w),
      transition: normalizeScale(t),
      animator: normalizeScale(a),
    };
  }

  async readSdVolume(): Promise<StorageVolumeInfo | null> {
    const storageListOut = (await this.safeShellExact('ls -1 /storage')).trim();
    const sdCandidates = storageListOut
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^[0-9A-F]{4}-[0-9A-F]{4}$/i.test(s));
    const sdCardPath = sdCandidates.length > 0 ? `/storage/${sdCandidates[0]}` : null;
    if (!sdCardPath) return null;

    const sdDf = await this.safeShellExact(`df -k ${shellQuote(sdCardPath)}`);
    const sdParsed = parseDataStorage(sdDf);
    if (
      sdParsed.totalGb === null ||
      sdParsed.usedGb === null ||
      sdParsed.freeGb === null
    ) {
      return null;
    }
    return {
      label: 'Card (tarjeta microSD)',
      path: sdCardPath,
      totalGb: sdParsed.totalGb,
      usedGb: sdParsed.usedGb,
      freeGb: sdParsed.freeGb,
    };
  }

  async readAppDiskStats(): Promise<AppDiskStatsResult> {
    const raw = await this.safeShellExact('dumpsys diskstats');
    const pkgMatch = raw.match(/Package Names:\s*(\[[^\]]*\])/);
    const appMatch = raw.match(/App Sizes:\s*(\[[^\]]*\])/);
    const dataMatch = raw.match(/App Data Sizes:\s*(\[[^\]]*\])/);
    const cacheMatch = raw.match(/Cache Sizes:\s*(\[[^\]]*\])/);

    const scannedAt = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    if (!pkgMatch) {
      return {
        scannedAt,
        stats: [],
        totalAppBytes: 0,
        totalDataBytes: 0,
        totalCacheBytes: 0,
        rawNotice:
          'Este modelo/versión de Android no devolvió arreglos por paquete en dumpsys diskstats.',
      };
    }

    let names: string[] = [];
    try {
      names = JSON.parse(pkgMatch[1]) as string[];
    } catch {
      return {
        scannedAt,
        stats: [],
        totalAppBytes: 0,
        totalDataBytes: 0,
        totalCacheBytes: 0,
        rawNotice: 'No se pudo interpretar la lista de paquetes de dumpsys diskstats.',
      };
    }

    const appSizes = parseNumberArray(appMatch?.[1]);
    const dataSizes = parseNumberArray(dataMatch?.[1]);
    const cacheSizes = parseNumberArray(cacheMatch?.[1]);

    let totalAppBytes = 0;
    let totalDataBytes = 0;
    let totalCacheBytes = 0;
    const stats: AppDiskStat[] = [];

    for (let i = 0; i < names.length; i += 1) {
      const id = String(names[i] ?? '').trim();
      if (!id) continue;
      const appBytes = appSizes[i] ?? 0;
      const dataBytes = dataSizes[i] ?? 0;
      const cacheBytes = cacheSizes[i] ?? 0;
      totalAppBytes += appBytes;
      totalDataBytes += dataBytes;
      totalCacheBytes += cacheBytes;
      stats.push({
        id,
        appBytes,
        dataBytes,
        cacheBytes,
        totalBytes: appBytes + dataBytes + cacheBytes,
      });
    }

    stats.sort((a, b) => b.totalBytes - a.totalBytes);

    return {
      scannedAt,
      stats,
      totalAppBytes,
      totalDataBytes,
      totalCacheBytes,
      rawNotice:
        !dataMatch || !cacheMatch
          ? 'Android reportó tamaños parciales (algunos arreglos no estaban disponibles).'
          : null,
    };
  }

  async openAppStorageSettings(packageId: string): Promise<ShellResult> {
    const safeId = packageId.replace(/[^a-zA-Z0-9._]/g, '');
    return this.runShellExact(
      `am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:${safeId}`,
    );
  }

  async readRootDiagnostics(): Promise<RootDiagnosticsResult> {
    const checkedAt = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    const [
      model,
      deviceCode,
      board,
      platform,
      abiList,
      abiFallback,
      bootloader,
      flashLockedRaw,
      verifiedBootRaw,
      trebleRaw,
      vndkRaw,
      oemUnlockRaw,
      suOut,
      featuresOut,
      batteryRaw,
      storageRaw,
      memRaw,
      storageListOut,
    ] = await Promise.all([
      this.safeProp('ro.product.model'),
      this.safeProp('ro.product.device'),
      this.safeProp('ro.product.board'),
      this.safeProp('ro.board.platform'),
      this.safeProp('ro.product.cpu.abilist'),
      this.safeProp('ro.product.cpu.abi'),
      this.safeProp('ro.bootloader'),
      this.safeProp('ro.boot.flash.locked'),
      this.safeProp('ro.boot.verifiedbootstate'),
      this.safeProp('ro.treble.enabled'),
      this.safeProp('ro.vndk.version'),
      this.safeProp('sys.oem_unlock_allowed'),
      this.safeShellExact('which su 2>/dev/null || ls /system/xbin/su /system/bin/su 2>/dev/null'),
      this.safeShellExact('pm list features 2>/dev/null'),
      this.safeShell('dumpsys battery'),
      this.safeShell('df -k /data'),
      this.safeShell('cat /proc/meminfo'),
      this.safeShellExact('ls -1 /storage 2>/dev/null'),
    ]);

    const battery = parseBatteryInfo(batteryRaw);
    const storage = parseDataStorage(storageRaw);
    const ram = parseMemInfo(memRaw);

    const sdCandidates = storageListOut
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^[0-9A-F]{4}-[0-9A-F]{4}$/i.test(s));
    const sdCardPath = sdCandidates.length > 0 ? `/storage/${sdCandidates[0]}` : null;

    const cleanSu = suOut
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.endsWith('/su'));

    const featuresLower = featuresOut.toLowerCase();
    const hasUsbHostFeature = featuresOut
      ? featuresLower.includes('android.hardware.usb.host')
      : null;
    const hasIrFeature = featuresOut
      ? featuresLower.includes('android.hardware.consumerir')
      : null;

    const flashLocked: RootDiagnosticsResult['flashLocked'] =
      flashLockedRaw === '1'
        ? 'locked'
        : flashLockedRaw === '0'
          ? 'unlocked'
          : 'unknown';

    const trebleEnabled =
      trebleRaw === 'true' ? true : trebleRaw === 'false' ? false : null;

    const binaryBit = extractSamsungBinaryBit(bootloader);
    const isExynos = `${board} ${platform}`.toLowerCase().includes('exynos');

    return {
      checkedAt,
      model: model || 'Samsung',
      deviceCode: deviceCode || '',
      board: board || 'No disponible',
      platform: platform || 'No disponible',
      abi: abiList || abiFallback || 'No disponible',
      bootloader: bootloader || 'No disponible',
      binaryBit,
      flashLocked,
      verifiedBootState: verifiedBootRaw || 'No reportado (verificar en Download Mode)',
      trebleEnabled,
      vndkVersion: vndkRaw || null,
      rootDetected: Boolean(cleanSu),
      suPath: cleanSu || null,
      oemUnlockProp: oemUnlockRaw || null,
      bluetoothA2dpCodecs: isExynos
        ? 'SBC · AAC (sin aptX en Exynos)'
        : 'Verificar en Opciones de desarrollador',
      hasUsbHostFeature,
      hasIrFeature,
      batteryLevel: battery.level,
      batteryStatus: battery.status,
      batteryTempC: battery.tempC,
      ramTotalMb: ram.totalMb,
      ramAvailableMb: ram.availableMb,
      storageFreeGb: storage.freeGb,
      storageTotalGb: storage.totalGb,
      sdCardPath,
      isReference: false,
    };
  }

  async rebootToMode(mode: 'download' | 'recovery'): Promise<ShellResult> {
    await this.assertBatteryAllowsReboot();
    return this.runShell(`reboot ${mode}`);
  }

  /** Consola libre: cualquier orden de reinicio pasa por la misma compuerta de batería. */
  async runConsoleCommand(command: string): Promise<ShellResult> {
    if (isRebootCommand(command)) {
      await this.assertBatteryAllowsReboot();
    }
    return this.runShell(command);
  }

  /** Lee la batería en el momento; nunca se fía de un diagnóstico guardado. */
  private async assertBatteryAllowsReboot(): Promise<void> {
    const { level } = parseBatteryInfo(await this.safeShell('dumpsys battery'));
    const reason = getBatteryBlockReason(level);
    if (reason) throw new SafetyGateError(reason);
  }

  private async safeProp(key: string): Promise<string> {
    if (!this.adb) return '';
    try {
      const val = await this.adb.getProp(key);
      return val.trim();
    } catch {
      return '';
    }
  }

  private async safeShell(command: string): Promise<string> {
    try {
      const res = await this.runShell(command);
      return res.output;
    } catch {
      return '';
    }
  }

  private async safeShellExact(command: string): Promise<string> {
    try {
      const res = await this.runShellExact(command);
      return res.output;
    } catch {
      return '';
    }
  }
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function parseNumberArray(raw?: string): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown[];
    return parsed.map((v) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
  } catch {
    return [];
  }
}

function isAllowedMediaPath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/');
  if (normalized.includes('..')) return false;
  if (
    normalized.includes('/Databases') ||
    normalized.includes('/Backups') ||
    normalized.includes('/msgstore')
  ) {
    return false;
  }
  return (
    normalized.startsWith('/sdcard/WhatsApp/Media/') ||
    normalized.startsWith('/sdcard/Android/media/com.whatsapp/WhatsApp/Media/') ||
    normalized.startsWith('/sdcard/Download') ||
    normalized.startsWith('/sdcard/DCIM/Camera')
  );
}

function formatOneUiVersion(raw: string): string | null {
  const numeric = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  // Samsung stores One UI as e.g. 50100 -> 5.1, 60000 -> 6.0, 20500 -> 2.5
  const major = Math.floor(numeric / 10000);
  const minor = Math.floor((numeric % 10000) / 100);
  return `${major}.${minor}`;
}

function normalizeScale(raw: string): AnimationScale {
  const val = Number.parseFloat(raw.trim());
  if (!Number.isFinite(val)) return '1.0';
  if (val <= 0.1) return '0.0';
  if (val <= 0.75) return '0.5';
  return '1.0';
}

function parseBatteryInfo(raw: string): {
  level: number | null;
  status: string;
  tempC: number | null;
} {
  const levelMatch = raw.match(/level:\s*(\d+)/i);
  const statusMatch = raw.match(/status:\s*(\d+)/i);
  const tempMatch = raw.match(/temperature:\s*(\d+)/i);

  const statusMap: Record<string, string> = {
    '1': 'Desconocido',
    '2': 'Cargando',
    '3': 'Descargando',
    '4': 'Sin cargar',
    '5': 'Carga completa',
  };

  return {
    level: levelMatch ? Number.parseInt(levelMatch[1], 10) : null,
    status: statusMatch ? statusMap[statusMatch[1]] ?? 'Conectado' : 'No disponible',
    tempC: tempMatch ? Math.round((Number.parseInt(tempMatch[1], 10) / 10) * 10) / 10 : null,
  };
}

function parseDataStorage(raw: string): {
  totalGb: number | null;
  usedGb: number | null;
  freeGb: number | null;
} {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { totalGb: null, usedGb: null, freeGb: null };
  }
  const parts = lines[lines.length - 1].split(/\s+/);
  // Typical df -k output: Filesystem 1K-blocks Used Available Use% Mounted
  const totalKb = Number.parseInt(parts[1], 10);
  const usedKb = Number.parseInt(parts[2], 10);
  const freeKb = Number.parseInt(parts[3], 10);
  if (!Number.isFinite(totalKb) || !Number.isFinite(usedKb) || !Number.isFinite(freeKb)) {
    return { totalGb: null, usedGb: null, freeGb: null };
  }
  const toGb = (kb: number) => Math.round((kb / (1024 * 1024)) * 10) / 10;
  return {
    totalGb: toGb(totalKb),
    usedGb: toGb(usedKb),
    freeGb: toGb(freeKb),
  };
}

function parseMemInfo(raw: string): {
  totalMb: number | null;
  availableMb: number | null;
} {
  const totalMatch = raw.match(/MemTotal:\s*(\d+)\s*kB/i);
  const availMatch = raw.match(/MemAvailable:\s*(\d+)\s*kB/i);
  return {
    totalMb: totalMatch ? Math.round(Number.parseInt(totalMatch[1], 10) / 1024) : null,
    availableMb: availMatch ? Math.round(Number.parseInt(availMatch[1], 10) / 1024) : null,
  };
}

function extractSamsungBinaryBit(bootloader: string): string | null {
  const trimmed = bootloader.trim().toUpperCase();
  if (!trimmed) return null;
  // Standard Samsung bootloader format: e.g. A105MUBS6CUA1 -> 5th char from end is the U/S binary bit ("6").
  const match = trimmed.match(/([0-9A-Z])[A-Z][A-Z][0-9A-Z]{2}$/);
  if (match) return match[1];
  const fallback = trimmed.match(/[US]([0-9A-Z])/);
  return fallback ? fallback[1] : null;
}
