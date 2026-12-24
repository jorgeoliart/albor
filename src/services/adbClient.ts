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
} from '../types';
import {
  SafetyGateError,
  getBatteryBlockReason,
} from '../utils/safetyGate';

export interface ShellResult {
  output: string;
  exitCode: number;
}

/** Canal hacia un teléfono concreto. En Albor lo implementa el servidor local con adb.exe. */
export interface AdbTransport {
  serial: string;
  /** Rechaza solo si falla la conexión; un comando fallido devuelve su exitCode. */
  shell(command: string): Promise<ShellResult>;
}

export function formatAdbError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export class SamsungAdbSession {
  constructor(private readonly transport: AdbTransport) {}

  runShell(command: string): Promise<ShellResult> {
    return this.transport.shell(command);
  }

  async scanStorageAndWhatsApp(): Promise<StorageScanResult> {
    // Detect Phone & SD volumes
    const storageListOut = (await this.safeShell('ls -1 /storage')).trim();
    const sdCandidates = storageListOut
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^[0-9A-F]{4}-[0-9A-F]{4}$/i.test(s));
    const sdCardPath = sdCandidates.length > 0 ? `/storage/${sdCandidates[0]}` : null;

    const phoneDf = await this.safeShell('df -k /data');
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
      const sdDf = await this.safeShell(`df -k ${shellQuote(sdCardPath)}`);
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
      const check = await this.safeShell(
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
      const exists = await this.safeShell(
        `[ -d ${shellQuote(spec.path)} ] && echo OK`,
      );
      if (!exists.includes('OK')) continue;

      const duOut = await this.safeShell(
        `du -sk ${shellQuote(spec.path)} 2>/dev/null`,
      );
      const countOut = await this.safeShell(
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
      const out = await this.safeShell(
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
      const res = await this.runShell(`rm -f ${shellQuote(p)}`);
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
    return this.runShell(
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
    const probeRes = await this.runShell(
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
    const listRes = await this.runShell(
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

      const res = await this.runShell(cmd);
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
      const storageListOut = (await this.safeShell('ls -1 /storage')).trim();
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
    const mountOut = await this.safeShell(`mount | grep -i ${shellQuote(sdId)}`);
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
      await this.safeShell(
        `dd if=/dev/urandom of=${qSrc} bs=65536 count=16 2>/dev/null || dd if=/dev/zero of=${qSrc} bs=65536 count=16 2>/dev/null`,
      );
      const srcHashOut = await this.safeShell(
        `md5sum ${qSrc} 2>/dev/null || sha256sum ${qSrc} 2>/dev/null`,
      );
      const srcHash = srcHashOut.trim().split(/\s+/)[0] || '';

      const wStart = performance.now();
      const wRes = await this.runShell(`cp ${qSrc} ${qDst} 2>&1 && sync`);
      const wSec = Math.max((performance.now() - wStart) / 1000, 0.05);

      if (wRes.exitCode === 0 && !/permission denied|read-only|i\/o error|no space/i.test(wRes.output)) {
        writeOk = true;
        writeSpeedMbPs = Math.round((testSizeMb / wSec) * 10) / 10;

        const rStart = performance.now();
        const dstHashOut = await this.safeShell(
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

      const rmRes = await this.runShell(`rm -f ${qDst} 2>&1`);
      deleteOk = rmRes.exitCode === 0 && !rmRes.output.toLowerCase().includes('error');
    } catch (err) {
      errorDetail = formatAdbError(err);
    } finally {
      await this.safeShell(`rm -f ${qSrc} ${qDst} 2>/dev/null`);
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
      const exists = await this.safeShell(`[ -d ${shellQuote(full)} ] && echo OK`);
      if (!exists.includes('OK')) continue;
      const duOut = await this.safeShell(`du -sk ${shellQuote(full)} 2>/dev/null`);
      const countOut = await this.safeShell(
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
    const logOut = await this.safeShell(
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
      serial: this.transport.serial,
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
    const storageListOut = (await this.safeShell('ls -1 /storage')).trim();
    const sdCandidates = storageListOut
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^[0-9A-F]{4}-[0-9A-F]{4}$/i.test(s));
    const sdCardPath = sdCandidates.length > 0 ? `/storage/${sdCandidates[0]}` : null;
    if (!sdCardPath) return null;

    const sdDf = await this.safeShell(`df -k ${shellQuote(sdCardPath)}`);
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
    const raw = await this.safeShell('dumpsys diskstats');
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
    return this.runShell(
      `am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d package:${safeId}`,
    );
  }

  async readRootDiagnostics(): Promise<RootDiagnosticsResult> {
    const checkedAt = new Date().toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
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
      this.safeShell('which su 2>/dev/null || ls /system/xbin/su /system/bin/su 2>/dev/null; echo SU_CHECKED'),
      this.safeShell('pm list features 2>/dev/null'),
      this.safeShell('dumpsys battery'),
      this.safeShell('df -k /data'),
      this.safeShell('cat /proc/meminfo'),
      this.safeShell('ls -1 /storage 2>/dev/null'),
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

    const sdVolume = sdCardPath ? await this.readSdVolume() : null;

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
      serial: this.transport.serial,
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
      rootDetected: suOut.includes('SU_CHECKED') ? Boolean(cleanSu) : null,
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
      // /storage siempre contiene al menos «emulated» y «self».
      sdCardChecked: /emulated|self/.test(storageListOut),
      sdCardPath,
      sdFreeGb: sdVolume?.freeGb ?? null,
      sdTotalGb: sdVolume?.totalGb ?? null,
      isReference: false,
    };
  }

  async rebootToMode(mode: 'download' | 'recovery'): Promise<ShellResult> {
    await this.assertBatteryAllowsReboot();
    return this.runShell(`reboot ${mode}`);
  }

  /** Lee la batería en el momento; nunca se fía de un diagnóstico guardado. */
  private async assertBatteryAllowsReboot(): Promise<void> {
    const { level } = parseBatteryInfo(await this.safeShell('dumpsys battery'));
    const reason = getBatteryBlockReason(level);
    if (reason) throw new SafetyGateError(reason);
  }

  private async safeProp(key: string): Promise<string> {
    const res = await this.runShell(`getprop ${key}`);
    return res.exitCode === 0 ? res.output.trim() : '';
  }

  /** Los fallos de conexión se propagan: nunca se confunden con «no hay dato». */
  private async safeShell(command: string): Promise<string> {
    return (await this.runShell(command)).output;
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
