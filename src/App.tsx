import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, Unplug, Usb } from 'lucide-react';
import { AppSizesView } from './components/AppSizesView';
import { BloatwareView } from './components/BloatwareView';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { ConfirmSpaceCleanupModal } from './components/ConfirmSpaceCleanupModal';
import { ConsoleHistoryView } from './components/ConsoleHistoryView';
import { PerformanceView } from './components/PerformanceView';
import { ScriptsView } from './components/ScriptsView';
import { Sidebar } from './components/Sidebar';
import { SnapshotsView } from './components/SnapshotsView';
import {
  StorageWhatsAppView,
  type StorageMoveProgress,
} from './components/StorageWhatsAppView';
import { TransformRootView } from './components/TransformRootView';
import { UsbGuideView } from './components/UsbGuideView';
import {
  PRESET_SELECTIONS,
  SAMSUNG_BLOATWARE_CATALOG,
  isCriticalPackageId,
} from './data/samsungCatalog';
import { formatAdbError } from './services/adbClient';
import { LocalAdbSession, LocalApiError } from './services/localSession';
import type {
  ActiveView,
  AppDiskStatsResult,
  AudioPathMode,
  ConnectionState,
  ConsoleEntry,
  DeviceProfile,
  DeviceSnapshot,
  HistoryEntry,
  MergedPackage,
  PackageActionMode,
  PackageCatalogItem,
  PackageDeviceState,
  PendingBatchAction,
  PendingSpaceCleanup,
  PerformanceSettings,
  RootDiagnosticsResult,
  SdDiagnosticsResult,
  StorageFolderStat,
  StorageScanResult,
  ThemeMode,
  TransformRoleId,
} from './types';
import {
  buildRestoreCommand,
  buildUninstallCommand,
  sanitizePackageId,
} from './utils/scriptGenerator';

const STORAGE_KEYS = {
  theme: 'samsung_adb_theme_v1',
  checklist: 'samsung_adb_usb_checklist_v1',
  selected: 'samsung_adb_selected_pkgs_v1',
  customPackages: 'samsung_adb_custom_pkgs_v1',
  actionMode: 'samsung_adb_action_mode_v1',
  perf: 'samsung_adb_perf_v1',
  history: 'samsung_adb_history_v1',
  snapshots: 'samsung_adb_snapshots_v1',
  rootDiag: 'samsung_adb_root_diag_v2',
  transformSteps: 'samsung_adb_transform_steps_v1',
  transformRole: 'samsung_adb_transform_role_v1',
  audioPath: 'samsung_adb_audio_path_v1',
  binaryNote: 'samsung_adb_binary_note_v1',
};

const DEFAULT_PERF: PerformanceSettings = {
  windowAnimationScale: '0.5',
  transitionAnimationScale: '0.5',
  animatorDurationScale: '0.5',
  includeAnimationScalesInScript: true,
  includeTrimCacheInScript: true,
  includeDexoptInScript: true,
};

const VIEW_TITLES: Record<ActiveView, string> = {
  transform: 'Transformación y Root',
  usb: 'Conexión y guía USB',
  bloatware: 'Limpiar bloatware',
  performance: 'Rendimiento',
  storage: 'WhatsApp y espacio',
  app_sizes: 'Peso por app',
  compare: 'Comparativa antes/después',
  scripts: 'Scripts Windows',
  console: 'Consola e historial',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function nowTime(): string {
  return new Date().toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatDiscoveredPackageName(id: string): string {
  const parts = id.split('.').filter(Boolean);
  const last = parts[parts.length - 1] || id;
  const cleaned = last
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2');
  const titled = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (id.startsWith('com.samsung.') || id.startsWith('com.sec.')) {
    return `${titled} (Samsung)`;
  }
  if (id.startsWith('com.google.')) {
    return `${titled} (Google)`;
  }
  return titled;
}

export default function App() {
  const adbRef = useRef<LocalAdbSession | null>(null);
  if (!adbRef.current) {
    adbRef.current = new LocalAdbSession();
  }

  const [activeView, setActiveView] = useState<ActiveView>('transform');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEYS.theme);
      return raw === 'light' ? 'light' : 'midnight';
    } catch {
      return 'midnight';
    }
  });
  const [rootDiagnostics, setRootDiagnostics] =
    useState<RootDiagnosticsResult | null>(() =>
      loadJson<RootDiagnosticsResult | null>(STORAGE_KEYS.rootDiag, null),
    );
  const [runningRootDiag, setRunningRootDiag] = useState(false);
  const [transformSteps, setTransformSteps] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_KEYS.transformSteps, []),
  );
  const [selectedRole, setSelectedRole] = useState<TransformRoleId>(() =>
    loadJson<TransformRoleId>(STORAGE_KEYS.transformRole, 'hifi'),
  );
  const [audioPath, setAudioPath] = useState<AudioPathMode>(() =>
    loadJson<AudioPathMode>(STORAGE_KEYS.audioPath, 'jack_35mm'),
  );
  const [binaryNote, setBinaryNote] = useState<string>(() =>
    loadJson<string>(STORAGE_KEYS.binaryNote, ''),
  );

  const [connectionState, setConnectionState] =
    useState<ConnectionState>('disconnected');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [deviceProfile, setDeviceProfile] = useState<DeviceProfile | null>(null);
  const [devicePackageStates, setDevicePackageStates] = useState<
    Map<string, PackageDeviceState>
  >(new Map());
  const [thirdPartyPackages, setThirdPartyPackages] = useState<Set<string>>(
    new Set(),
  );

  const [checkedSteps, setCheckedSteps] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_KEYS.checklist, []),
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_KEYS.selected, PRESET_SELECTIONS[0].packageIds),
  );
  const [customPackages, setCustomPackages] = useState<PackageCatalogItem[]>(() =>
    loadJson<PackageCatalogItem[]>(STORAGE_KEYS.customPackages, []),
  );
  const [actionMode, setActionMode] = useState<PackageActionMode>(() =>
    loadJson<PackageActionMode>(STORAGE_KEYS.actionMode, 'uninstall'),
  );
  const [perfSettings, setPerfSettings] = useState<PerformanceSettings>(() => ({
    ...DEFAULT_PERF,
    ...loadJson<Partial<PerformanceSettings>>(STORAGE_KEYS.perf, {}),
  }));
  const [history, setHistory] = useState<HistoryEntry[]>(() =>
    loadJson<HistoryEntry[]>(STORAGE_KEYS.history, []),
  );
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);

  const [pendingBatch, setPendingBatch] = useState<PendingBatchAction | null>(
    null,
  );
  const [pendingSpaceCleanup, setPendingSpaceCleanup] =
    useState<PendingSpaceCleanup | null>(null);
  const [runningLive, setRunningLive] = useState(false);
  const [runningPerfAction, setRunningPerfAction] = useState<string | null>(null);
  const [runningShell, setRunningShell] = useState(false);
  const [storageScan, setStorageScan] = useState<StorageScanResult | null>(null);
  const [scanningStorage, setScanningStorage] = useState(false);
  const [sdDiagnostics, setSdDiagnostics] = useState<SdDiagnosticsResult | null>(null);
  const [diagnosingSd, setDiagnosingSd] = useState(false);
  const [busyStorageAction, setBusyStorageAction] = useState<string | null>(null);
  const [moveProgress, setMoveProgress] = useState<StorageMoveProgress | null>(null);
  const [storageMoveError, setStorageMoveError] = useState<string | null>(null);
  const moveCancelRef = useRef(false);
  const [appDiskStats, setAppDiskStats] = useState<AppDiskStatsResult | null>(null);
  const [scanningAppSizes, setScanningAppSizes] = useState(false);
  const [snapshots, setSnapshots] = useState<DeviceSnapshot[]>(() =>
    loadJson<DeviceSnapshot[]>(STORAGE_KEYS.snapshots, []),
  );
  const [capturingSnapshot, setCapturingSnapshot] = useState(false);
  const [toast, setToast] = useState<{ title: string; message?: string } | null>(
    null,
  );
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((title: string, message?: string) => {
    setToast({ title, message });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  /** Avisa y devuelve true mientras el servidor local no ofrezca acciones de escritura. */
  const blockedByReadOnly = useCallback((): boolean => {
    if (adbRef.current?.canWrite) return false;
    showToast(
      'Modo solo lectura',
      'Albor todavía no ejecuta cambios en el teléfono. Los scripts de Windows siguen disponibles.',
    );
    return true;
  }, [showToast]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.checklist,
        JSON.stringify(checkedSteps),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [checkedSteps]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.selected,
        JSON.stringify(selectedIds),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [selectedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.customPackages,
        JSON.stringify(customPackages),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [customPackages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.actionMode,
        JSON.stringify(actionMode),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [actionMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.perf,
        JSON.stringify(perfSettings),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [perfSettings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.history,
        JSON.stringify(history.slice(0, 200)),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [history]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.snapshots,
        JSON.stringify(snapshots.slice(0, 30)),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [snapshots]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'midnight');
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch {
      // Ignore storage quota errors.
    }
  }, [theme]);

  useEffect(() => {
    try {
      if (rootDiagnostics) {
        window.localStorage.setItem(
          STORAGE_KEYS.rootDiag,
          JSON.stringify(rootDiagnostics),
        );
      }
    } catch {
      // Ignore storage quota errors.
    }
  }, [rootDiagnostics]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.transformSteps,
        JSON.stringify(transformSteps),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [transformSteps]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.transformRole,
        JSON.stringify(selectedRole),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [selectedRole]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.audioPath,
        JSON.stringify(audioPath),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [audioPath]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.binaryNote,
        JSON.stringify(binaryNote),
      );
    } catch {
      // Ignore storage quota errors.
    }
  }, [binaryNote]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      adbRef.current?.disconnect();
    };
  }, []);

  const appendLog = useCallback(
    (entry: Omit<ConsoleEntry, 'id' | 'timestamp'>) => {
      setLogs((prev) => [
        ...prev.slice(-149),
        {
          id: makeId(),
          timestamp: nowTime(),
          ...entry,
        },
      ]);
    },
    [],
  );

  const appendHistory = useCallback(
    (entry: Omit<HistoryEntry, 'id' | 'timestamp'>) => {
      setHistory((prev) => [
        {
          id: makeId(),
          timestamp: nowTime(),
          ...entry,
        },
        ...prev.slice(0, 199),
      ]);
    },
    [],
  );

  const copyText = useCallback(
    async (label: string, text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`${label} copiado`);
      } catch {
        showToast(label, 'Copia manualmente desde la vista previa.');
      }
    },
    [showToast],
  );

  const isConnected = connectionState === 'connected' && deviceProfile !== null;

  const allPackages = useMemo<MergedPackage[]>(() => {
    const combined = [...customPackages, ...SAMSUNG_BLOATWARE_CATALOG];
    const seen = new Set<string>();
    const result: MergedPackage[] = [];
    for (const item of combined) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const state = isConnected
        ? devicePackageStates.get(item.id) ?? 'unknown'
        : 'unknown';
      result.push({ ...item, deviceState: state });
    }

    if (isConnected && devicePackageStates.size > 0) {
      const extras: MergedPackage[] = [];
      devicePackageStates.forEach((state, id) => {
        if (seen.has(id)) return;
        seen.add(id);
        const critical = isCriticalPackageId(id);
        const isUserApp = thirdPartyPackages.has(id);
        extras.push({
          id,
          name: formatDiscoveredPackageName(id),
          category: critical
            ? 'system_core'
            : isUserApp
              ? 'user_installed'
              : 'other_detected',
          risk: critical ? 'critical' : 'caution',
          summary: isUserApp
            ? 'Aplicación instalada por el usuario (descubierta directamente en tu Samsung).'
            : critical
              ? 'Componente del sistema protegido automáticamente para evitar fallos de arranque.'
              : 'Paquete del sistema o del operador detectado en tu Samsung. Investiga antes de desinstalar.',
          impact: isUserApp
            ? 'Desinstalarla libera espacio real en la memoria interna. Puedes volver a instalarla desde Play Store.'
            : critical
              ? 'Bloqueado por seguridad.'
              : 'Reversible con «cmd package install-existing», aunque se recomienda usar «Solo inhabilitar» si tienes dudas.',
          recommendedAction: isUserApp ? 'uninstall' : 'disable',
          deviceState: state,
        });
      });

      extras.sort((a, b) => {
        if (a.category === 'user_installed' && b.category !== 'user_installed') return -1;
        if (b.category === 'user_installed' && a.category !== 'user_installed') return 1;
        return a.name.localeCompare(b.name, 'es');
      });
      result.push(...extras);
    }

    return result;
  }, [customPackages, isConnected, devicePackageStates, thirdPartyPackages]);

  const selectedPackages = useMemo(
    () =>
      allPackages.filter(
        (p) => selectedIds.includes(p.id) && p.risk !== 'critical',
      ),
    [allPackages, selectedIds],
  );

  const refreshDeviceData = useCallback(async () => {
    const session = adbRef.current;
    if (!session || !session.isConnected) return;
    try {
      const profile = await session.readDeviceProfile();
      const { states, thirdParty } = await session.readPackageStates();
      setDeviceProfile(profile);
      setDevicePackageStates(states);
      setThirdPartyPackages(thirdParty);
      appendLog({
        command: 'lectura de perfil y paquetes',
        output: `${profile.manufacturer} ${profile.model} · Android ${profile.androidVersion} · ${states.size} paquetes detectados (${thirdParty.size} de usuario).`,
        status: 'info',
        source: 'system',
      });
    } catch (err) {
      showToast('No se pudo actualizar la lectura', formatAdbError(err));
    }
  }, [appendLog, showToast]);

  const handleConnect = useCallback(async () => {
    const session = adbRef.current;
    if (!session) return;
    setConnectionError(null);

    try {
      await session.connect(
        (stage) => setConnectionState(stage),
        () => {
          setConnectionState('disconnected');
          setDeviceProfile(null);
          setDevicePackageStates(new Map());
          setThirdPartyPackages(new Set());
          appendLog({
            command: 'conexión USB',
            output: 'El dispositivo Samsung se desconectó.',
            status: 'info',
            source: 'system',
          });
          showToast('Samsung desconectado');
        },
      );

      setConnectionState('connected');
      const profile = await session.readDeviceProfile();
      const { states, thirdParty } = await session.readPackageStates();
      setDeviceProfile(profile);
      setDevicePackageStates(states);
      setThirdPartyPackages(thirdParty);
      appendLog({
        command: 'conexión adb',
        output: `Conectado a ${profile.manufacturer} ${profile.model} (Android ${profile.androidVersion}, API ${profile.sdkLevel}). ${states.size} paquetes leídos (${thirdParty.size} de usuario).`,
        status: 'ok',
        source: 'adb',
      });
      showToast('Samsung conectado', `${profile.model} · Android ${profile.androidVersion}`);
      setRootDiagnostics(await session.readRootDiagnostics());
    } catch (err) {
      const msg = formatAdbError(err);
      if (err instanceof LocalApiError && err.code === 'CANCELLED') return;
      await session.disconnect();
      setDeviceProfile(null);
      setConnectionState('error');
      setConnectionError(msg);
      appendLog({
        command: 'conexión adb',
        output: msg,
        status: 'error',
        source: 'adb',
      });
    }
  }, [appendLog, showToast]);

  const handleDisconnect = useCallback(async () => {
    await adbRef.current?.disconnect();
    setConnectionState('disconnected');
    setConnectionError(null);
    setDeviceProfile(null);
    setDevicePackageStates(new Map());
    setThirdPartyPackages(new Set());
    setStorageScan(null);
    setSdDiagnostics(null);
    moveCancelRef.current = true;
    setMoveProgress(null);
    setStorageMoveError(null);
    setAppDiskStats(null);
    appendLog({
      command: 'desconectar',
      output: 'Sesión cerrada.',
      status: 'info',
      source: 'system',
    });
    showToast('Sesión desconectada');
  }, [appendLog, showToast]);

  const handleScanAppSizes = useCallback(async () => {
    const session = adbRef.current;
    if (!session || !session.isConnected) return;
    setScanningAppSizes(true);
    try {
      const result = await session.readAppDiskStats();
      setAppDiskStats(result);
      const totalMb = Math.round(
        (result.totalAppBytes + result.totalDataBytes + result.totalCacheBytes) /
          (1024 * 1024),
      );
      const cacheMb = Math.round(result.totalCacheBytes / (1024 * 1024));
      appendLog({
        command: 'dumpsys diskstats',
        output: `${result.stats.length} paquetes medidos · Total ${totalMb} MB · Caché ${cacheMb} MB.`,
        status: result.stats.length > 0 ? 'ok' : 'info',
        source: 'adb',
      });
      showToast('Análisis por app completado');
    } catch (err) {
      showToast('Error al analizar peso por app', formatAdbError(err));
    } finally {
      setScanningAppSizes(false);
    }
  }, [appendLog, showToast]);

  const handleOpenAppInPhone = useCallback(
    async (packageId: string, name: string) => {
      const session = adbRef.current;
      if (!session || !session.isConnected || blockedByReadOnly()) return;
      try {
        await session.openAppStorageSettings(packageId);
        appendLog({
          command: `abrir ajustes de ${packageId}`,
          output: 'Pantalla de información de la app abierta en el Samsung.',
          status: 'ok',
          source: 'adb',
        });
        showToast(
          `Abierto en tu Samsung: ${name}`,
          'Toca Stockage → Vider le cache para liberar caché sin borrar cuentas.',
        );
      } catch (err) {
        showToast('No se pudo abrir en el teléfono', formatAdbError(err));
      }
    },
    [appendLog, showToast],
  );

  const handleCaptureSnapshot = useCallback(
    async (label: string) => {
      const session = adbRef.current;
      if (!session || !session.isConnected) return;
      setCapturingSnapshot(true);
      try {
        const profile = await session.readDeviceProfile();
        const sdVol = await session.readSdVolume();
        const { states } = await session.readPackageStates();
        const scales = await session.readAnimationScales();
        const disk = await session.readAppDiskStats();

        setDeviceProfile(profile);
        setDevicePackageStates(states);
        if (disk.stats.length > 0) setAppDiskStats(disk);

        let installedCount = 0;
        let disabledCount = 0;
        states.forEach((st) => {
          if (st === 'installed') installedCount += 1;
          else if (st === 'disabled') disabledCount += 1;
        });

        const snapshot: DeviceSnapshot = {
          id: makeId(),
          label,
          createdAt: new Date().toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }),
          model: profile.model,
          androidVersion: profile.androidVersion,
          phoneFreeGb: profile.storageFreeGb,
          phoneTotalGb: profile.storageTotalGb,
          sdFreeGb: sdVol?.freeGb ?? null,
          sdTotalGb: sdVol?.totalGb ?? null,
          ramAvailableMb: profile.ramAvailableMb,
          ramTotalMb: profile.ramTotalMb,
          totalCacheMb:
            disk.stats.length > 0
              ? Math.round(disk.totalCacheBytes / (1024 * 1024))
              : null,
          totalAppDataMb:
            disk.stats.length > 0
              ? Math.round(disk.totalDataBytes / (1024 * 1024))
              : null,
          installedCount,
          disabledCount,
          animationScaleSummary: `${scales.window}x / ${scales.transition}x / ${scales.animator}x`,
          batteryLevel: profile.batteryLevel,
          batteryTempC: profile.batteryTempC,
        };

        setSnapshots((prev) => [snapshot, ...prev.slice(0, 29)]);
        appendLog({
          command: 'instantánea guardada',
          output: `«${label}» · Phone libre: ${snapshot.phoneFreeGb ?? '-'} GB · RAM libre: ${snapshot.ramAvailableMb ?? '-'} MB · Caché: ${snapshot.totalCacheMb ?? '-'} MB.`,
          status: 'ok',
          source: 'adb',
        });
        showToast('Instantánea guardada', label);
      } catch (err) {
        showToast('Error al capturar instantánea', formatAdbError(err));
      } finally {
        setCapturingSnapshot(false);
      }
    },
    [appendLog, showToast],
  );

  const handleScanStorage = useCallback(async () => {
    const session = adbRef.current;
    if (!session || !session.isConnected) return;
    setScanningStorage(true);
    try {
      const result = await session.scanStorageAndWhatsApp();
      setStorageScan(result);
      appendLog({
        command: 'escaneo WhatsApp y almacenamiento',
        output: `${result.folders.length} carpetas analizadas · ${result.largestFiles.length} archivo(s) > 2 MB encontrados${result.sdCardPath ? ` · SD: ${result.sdCardPath}` : ' · Sin tarjeta SD detectada'}.`,
        status: 'ok',
        source: 'adb',
      });
      showToast('Escaneo completado');
    } catch (err) {
      showToast('Error al escanear espacio', formatAdbError(err));
    } finally {
      setScanningStorage(false);
    }
  }, [appendLog, showToast]);

  const handleDiagnoseSd = useCallback(async () => {
    const session = adbRef.current;
    if (!session || !session.isConnected || blockedByReadOnly()) return;
    setDiagnosingSd(true);
    try {
      const diag = await session.diagnoseSdCard(storageScan?.sdCardPath);
      setSdDiagnostics(diag);
      appendLog({
        command: 'diagnóstico microSD y USB',
        output: `${diag.verdict.toUpperCase()} · mount=${diag.mountMode} (${diag.fsType ?? 'n/d'}) · usb=${diag.usbState ?? 'n/d'} · write=${diag.writeOk} verify=${diag.readVerifyOk} delete=${diag.deleteOk}${diag.errorDetail ? ` · ${diag.errorDetail}` : ''}`,
        status: diag.verdict === 'healthy' ? 'ok' : 'error',
        source: 'adb',
      });
      showToast(
        diag.verdict === 'healthy'
          ? 'microSD saludable'
          : diag.verdict === 'warning'
            ? 'microSD con alertas'
            : 'Problema detectado en microSD',
        diag.summary,
      );
    } catch (err) {
      showToast('Error al diagnosticar microSD', formatAdbError(err));
    } finally {
      setDiagnosingSd(false);
    }
  }, [appendLog, showToast, storageScan?.sdCardPath]);

  const handleEmptyFolder = useCallback(
    async (folder: StorageFolderStat) => {
      const session = adbRef.current;
      if (!session || !session.isConnected || blockedByReadOnly()) return;
      setBusyStorageAction(folder.id);
      try {
        const res = await session.emptyMediaFolder(folder.path);
        const ok = res.exitCode === 0;
        appendLog({
          command: `vaciar ${folder.path}`,
          output: res.output || (ok ? 'Carpeta vaciada.' : 'Error'),
          status: ok ? 'ok' : 'error',
          source: 'adb',
        });
        showToast(ok ? `${folder.label} vaciada` : 'No se pudo vaciar');
        if (ok) await handleScanStorage();
      } catch (err) {
        showToast('Error al vaciar carpeta', formatAdbError(err));
      } finally {
        setBusyStorageAction(null);
      }
    },
    [appendLog, handleScanStorage, showToast],
  );

  const handleMoveFolderToSd = useCallback(
    async (folder: StorageFolderStat) => {
      const session = adbRef.current;
      if (!session || !session.isConnected || !storageScan?.sdCardPath) return;
      if (blockedByReadOnly()) return;

      const sdFreeMb = storageScan.sdVolume
        ? storageScan.sdVolume.freeGb * 1024
        : null;
      if (sdFreeMb !== null && folder.sizeMb + 200 > sdFreeMb) {
        const msg = `La carpeta pesa ${(folder.sizeMb / 1024).toFixed(2)} GB y Card solo tiene ${storageScan.sdVolume?.freeGb} GB libres.`;
        setStorageMoveError(msg);
        showToast('Espacio insuficiente en la SD', msg);
        return;
      }

      moveCancelRef.current = false;
      setStorageMoveError(null);
      setBusyStorageAction(folder.id);
      setMoveProgress({
        folderId: folder.id,
        label: folder.label,
        moved: 0,
        total: folder.fileCount,
        failed: 0,
        currentName: '',
      });

      try {
        const result = await session.moveFolderMediaToSdChunked(
          folder.path,
          storageScan.sdCardPath,
          folder.id,
          {
            shouldCancel: () => moveCancelRef.current,
            onProgress: (info) => {
              setMoveProgress({
                folderId: folder.id,
                label: folder.label,
                moved: info.moved,
                total: info.total,
                failed: info.failed,
                currentName: info.currentName,
              });
            },
          },
        );

        const summary = `Movidos: ${result.moved}/${result.total}${result.failed > 0 ? ` · Errores: ${result.failed}` : ''}${result.cancelled ? ' · Detenido por el usuario' : ''}${result.targetDir ? ` · Destino: ${result.targetDir}` : ''}`;

        appendLog({
          command: `mover ${folder.path} → SD`,
          output: result.error ? `${summary}\n${result.error}` : summary,
          status: result.error ? 'error' : 'ok',
          source: 'adb',
        });

        if (result.error) {
          setStorageMoveError(result.error);
          showToast(
            result.moved > 0
              ? `Detenido tras mover ${result.moved} archivo(s)`
              : 'Error al copiar a la SD',
            result.error,
          );
        } else if (result.cancelled) {
          showToast(
            `Transferencia detenida (${result.moved}/${result.total})`,
            'Los archivos ya verificados quedaron en la SD. Puedes reanudar cuando quieras.',
          );
        } else {
          showToast(
            `${folder.label} movida a Card`,
            `${result.moved} archivo(s) verificados y liberados de Phone.`,
          );
        }

        if (result.moved > 0) {
          await handleScanStorage();
        }
      } catch (err) {
        const msg = formatAdbError(err);
        setStorageMoveError(msg);
        appendLog({
          command: `mover ${folder.path} → SD`,
          output: msg,
          status: 'error',
          source: 'adb',
        });
        showToast('Error al mover a SD', msg);
      } finally {
        setBusyStorageAction(null);
        setMoveProgress(null);
      }
    },
    [appendLog, handleScanStorage, showToast, storageScan],
  );

  const handleDeleteSelectedFiles = useCallback(
    async (paths: string[]) => {
      const session = adbRef.current;
      if (!session || !session.isConnected || blockedByReadOnly()) return;
      setBusyStorageAction('files');
      try {
        const { deleted, errors } = await session.deleteMediaFiles(paths);
        appendLog({
          command: `borrar ${paths.length} archivo(s)`,
          output:
            errors.length > 0
              ? `Borrados: ${deleted}. Errores:\n${errors.join('\n')}`
              : `${deleted} archivo(s) eliminados.`,
          status: errors.length > 0 ? 'error' : 'ok',
          source: 'adb',
        });
        showToast(`${deleted} de ${paths.length} archivo(s) borrados`);
        await handleScanStorage();
      } catch (err) {
        showToast('Error al borrar archivos', formatAdbError(err));
      } finally {
        setBusyStorageAction(null);
      }
    },
    [appendLog, handleScanStorage, showToast],
  );

  const executePackageCommand = useCallback(
    async (
      pkg: { id: string; name: string },
      action: 'uninstall' | 'disable' | 'restore',
      restoreHint?: string,
    ): Promise<boolean> => {
      const session = adbRef.current;
      if (!session || !session.isConnected) return false;

      if (action !== 'restore' && isCriticalPackageId(pkg.id)) {
        appendLog({
          command: `bloqueado: ${pkg.id}`,
          output: 'Operación cancelada por seguridad: paquete crítico protegido.',
          status: 'error',
          source: 'system',
        });
        return false;
      }

      const cmd =
        action === 'restore'
          ? restoreHint || buildRestoreCommand(pkg.id, actionMode)
          : buildUninstallCommand(pkg.id, action);

      try {
        const res = await session.runShell(cmd);
        const lower = res.output.toLowerCase();
        const success =
          res.exitCode === 0 &&
          !lower.includes('failure') &&
          !lower.includes('exception') &&
          !lower.includes('unknown package');

        appendLog({
          command: `adb shell ${cmd}`,
          output: res.output || (success ? 'Success' : 'Sin salida'),
          status: success ? 'ok' : 'error',
          source: 'adb',
        });

        appendHistory({
          packageId: pkg.id,
          packageName: pkg.name,
          action,
          command: cmd,
          restoreCommand:
            action === 'restore'
              ? undefined
              : buildRestoreCommand(pkg.id, action),
          source: 'adb',
          success,
          note: res.output || undefined,
        });

        if (success) {
          setDevicePackageStates((prev) => {
            const next = new Map(prev);
            next.set(
              pkg.id,
              action === 'uninstall'
                ? 'uninstalled'
                : action === 'disable'
                  ? 'disabled'
                  : 'installed',
            );
            return next;
          });
        }
        return success;
      } catch (err) {
        const msg = formatAdbError(err);
        appendLog({
          command: `adb shell ${cmd}`,
          output: msg,
          status: 'error',
          source: 'adb',
        });
        return false;
      }
    },
    [actionMode, appendHistory, appendLog],
  );

  const handleConfirmBatch = useCallback(async () => {
    if (!pendingBatch) return;
    setRunningLive(true);
    let okCount = 0;
    for (const pkg of pendingBatch.packages) {
      const ok = await executePackageCommand(pkg, pendingBatch.mode);
      if (ok) okCount += 1;
    }
    setRunningLive(false);
    setPendingBatch(null);
    showToast(
      `Proceso completado: ${okCount}/${pendingBatch.packages.length}`,
      'Revisa la consola e historial para más detalle.',
    );
  }, [executePackageCommand, pendingBatch, showToast]);

  const handleRunSinglePackage = useCallback(
    async (pkg: MergedPackage, action: 'uninstall' | 'disable' | 'restore') => {
      if (blockedByReadOnly()) return;
      setRunningLive(true);
      const ok = await executePackageCommand(pkg, action);
      setRunningLive(false);
      showToast(
        ok ? `${pkg.name} actualizado` : `Error en ${pkg.name}`,
        ok ? 'Cambio registrado en el historial.' : 'Revisa la consola ADB.',
      );
    },
    [executePackageCommand, showToast],
  );

  const handleConfirmSpaceCleanup = useCallback(async () => {
    const req = pendingSpaceCleanup;
    const session = adbRef.current;
    if (!req || !session || !session.isConnected) return;

    if (
      isCriticalPackageId(req.pkg.id) ||
      req.pkg.id === 'com.whatsapp' ||
      req.pkg.id === 'com.whatsapp.w4b'
    ) {
      showToast(
        'Acción bloqueada por seguridad',
        'No se permite borrar datos ni desinstalar paquetes críticos o WhatsApp desde esta tabla.',
      );
      setPendingSpaceCleanup(null);
      return;
    }

    setRunningLive(true);
    const isClearData = req.kind === 'clear_data';
    let cmd = isClearData
      ? `pm clear --user 0 ${req.pkg.id}`
      : `pm uninstall --user 0 ${req.pkg.id}`;

    try {
      let res = await session.runShell(cmd);
      let lower = res.output.toLowerCase();

      if (
        isClearData &&
        (lower.includes('unknown option') ||
          lower.includes('unexpected argument') ||
          lower.includes('usage:'))
      ) {
        cmd = `pm clear ${req.pkg.id}`;
        res = await session.runShell(cmd);
        lower = res.output.toLowerCase();
      }

      const success =
        res.exitCode === 0 &&
        !lower.includes('failure') &&
        !lower.includes('exception') &&
        !lower.includes('failed') &&
        !lower.includes('unknown package');

      appendLog({
        command: `adb shell ${cmd}`,
        output: res.output || (success ? 'Success' : 'Sin salida'),
        status: success ? 'ok' : 'error',
        source: 'adb',
      });

      appendHistory({
        packageId: req.pkg.id,
        packageName: req.pkg.name,
        action: isClearData ? 'clear_data' : 'uninstall',
        command: cmd,
        restoreCommand: isClearData
          ? undefined
          : `cmd package install-existing ${req.pkg.id}`,
        source: 'adb',
        success,
        note: res.output || undefined,
      });

      if (success) {
        if (!isClearData) {
          setDevicePackageStates((prev) => {
            const next = new Map(prev);
            next.set(req.pkg.id, 'uninstalled');
            return next;
          });
        }
        const [updatedDisk, updatedProfile] = await Promise.all([
          session.readAppDiskStats(),
          session.readDeviceProfile(),
        ]);
        setAppDiskStats(updatedDisk);
        setDeviceProfile(updatedProfile);
        showToast(
          isClearData
            ? `Datos borrados: ${req.pkg.name}`
            : `Desinstalada y liberada: ${req.pkg.name}`,
          updatedProfile.storageFreeGb !== null
            ? `Espacio libre interno actual: ${updatedProfile.storageFreeGb} GB.`
            : 'Revisa la consola ADB para ver el detalle.',
        );
      } else {
        showToast(
          `No se pudo completar en ${req.pkg.name}`,
          res.output || 'Revisa la consola ADB.',
        );
      }
    } catch (err) {
      showToast('Error ejecutando limpieza', formatAdbError(err));
    } finally {
      setRunningLive(false);
      setPendingSpaceCleanup(null);
    }
  }, [appendHistory, appendLog, pendingSpaceCleanup, showToast]);

  const handleRestoreHistoryEntry = useCallback(
    async (entry: HistoryEntry) => {
      if (blockedByReadOnly()) return;
      setRunningLive(true);
      const ok = await executePackageCommand(
        { id: entry.packageId, name: entry.packageName },
        'restore',
        entry.restoreCommand,
      );
      setRunningLive(false);
      showToast(
        ok ? `${entry.packageName} restaurado` : 'No se pudo restaurar',
      );
    },
    [executePackageCommand, showToast],
  );

  const handleReadScales = useCallback(async () => {
    const session = adbRef.current;
    if (!session || !session.isConnected) return;
    setRunningPerfAction('read');
    try {
      const scales = await session.readAnimationScales();
      setPerfSettings((prev) => ({
        ...prev,
        windowAnimationScale: scales.window,
        transitionAnimationScale: scales.transition,
        animatorDurationScale: scales.animator,
      }));
      appendLog({
        command: 'settings get global *_animation_scale',
        output: `Ventana: ${scales.window}x · Transición: ${scales.transition}x · Animador: ${scales.animator}x`,
        status: 'ok',
        source: 'adb',
      });
      showToast('Escalas actuales leídas del Samsung');
    } catch (err) {
      showToast('Error al leer escalas', formatAdbError(err));
    } finally {
      setRunningPerfAction(null);
    }
  }, [appendLog, showToast]);

  const applyScaleValues = useCallback(
    async (w: string, t: string, a: string, label: string) => {
      const session = adbRef.current;
      if (!session || !session.isConnected || blockedByReadOnly()) return;
      setRunningPerfAction('scales');
      try {
        const cmds = [
          `settings put global window_animation_scale ${w}`,
          `settings put global transition_animation_scale ${t}`,
          `settings put global animator_duration_scale ${a}`,
        ];
        for (const cmd of cmds) {
          const res = await session.runShell(cmd);
          appendLog({
            command: `adb shell ${cmd}`,
            output: res.output || 'OK',
            status: res.exitCode === 0 ? 'ok' : 'error',
            source: 'adb',
          });
        }
        appendHistory({
          packageId: 'system.animations',
          packageName: label,
          action: 'setting',
          command: cmds.join(' && '),
          source: 'adb',
          success: true,
        });
        showToast(label, `Ventana ${w}x · Transición ${t}x · Animador ${a}x`);
      } catch (err) {
        showToast('Error al aplicar escalas', formatAdbError(err));
      } finally {
        setRunningPerfAction(null);
      }
    },
    [appendHistory, appendLog, showToast],
  );

  const handleTrimCache = useCallback(
    async (refreshDiskStats = false) => {
      const session = adbRef.current;
      if (!session || !session.isConnected || blockedByReadOnly()) return;
      setRunningPerfAction('trim');
      const cmd = 'pm trim-caches 999G';
      try {
        const res = await session.runShell(cmd);
        appendLog({
          command: `adb shell ${cmd}`,
          output: res.output || 'Caché liberada.',
          status: res.exitCode === 0 ? 'ok' : 'error',
          source: 'adb',
        });
        if (refreshDiskStats) {
          const beforeMb = appDiskStats
            ? Math.round(appDiskStats.totalCacheBytes / (1024 * 1024))
            : null;
          const updated = await session.readAppDiskStats();
          setAppDiskStats(updated);
          const afterMb = Math.round(updated.totalCacheBytes / (1024 * 1024));
          if (beforeMb !== null && beforeMb > afterMb) {
            showToast(
              'Caché global liberada',
              `Antes ${beforeMb} MB → ahora ${afterMb} MB (−${beforeMb - afterMb} MB).`,
            );
          } else {
            showToast(
              'Limpieza de caché ejecutada',
              `Caché medida actual: ${afterMb} MB. Android decide qué temporales libera de inmediato.`,
            );
          }
        } else {
          showToast('Limpieza de caché ejecutada');
        }
      } catch (err) {
        showToast('Error al limpiar caché', formatAdbError(err));
      } finally {
        setRunningPerfAction(null);
      }
    },
    [appDiskStats, appendLog, showToast],
  );

  const handleRunDexopt = useCallback(async () => {
    const session = adbRef.current;
    if (!session || !session.isConnected || blockedByReadOnly()) return;
    setRunningPerfAction('dexopt');
    const cmd = 'cmd package bg-dexopt-job';
    try {
      const res = await session.runShell(cmd);
      appendLog({
        command: `adb shell ${cmd}`,
        output: res.output || 'Optimización ART completada.',
        status: res.exitCode === 0 ? 'ok' : 'error',
        source: 'adb',
      });
      showToast('Optimización ART finalizada');
    } catch (err) {
      showToast('Error en optimización ART', formatAdbError(err));
    } finally {
      setRunningPerfAction(null);
    }
  }, [appendLog, showToast]);

  const handleRunCustomCommand = useCallback(
    async (command: string) => {
      const session = adbRef.current;
      if (!session || !session.isConnected) return;
      setRunningShell(true);
      try {
        const res = await session.runConsoleCommand(command);
        appendLog({
          command: `adb shell ${command}`,
          output: res.output || '(sin salida)',
          status: res.exitCode === 0 ? 'ok' : 'error',
          source: 'adb',
        });
      } catch (err) {
        appendLog({
          command: `adb shell ${command}`,
          output: formatAdbError(err),
          status: 'error',
          source: 'adb',
        });
      } finally {
        setRunningShell(false);
      }
    },
    [appendLog],
  );

  const handleToggleSelectPackage = useCallback((id: string) => {
    if (isCriticalPackageId(id)) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const handleAddCustomPackage = useCallback(
    (rawId: string, name: string) => {
      const id = sanitizePackageId(rawId);
      if (isCriticalPackageId(id)) {
        showToast('Paquete protegido', 'No se puede agregar un componente crítico del sistema.');
        return;
      }
      if (
        customPackages.some((p) => p.id === id) ||
        SAMSUNG_BLOATWARE_CATALOG.some((p) => p.id === id)
      ) {
        showToast('El paquete ya está en la lista');
        return;
      }
      const next: PackageCatalogItem = {
        id,
        name,
        category: 'background',
        risk: 'caution',
        summary: 'Paquete agregado manualmente por el usuario (ej. app de operador o región).',
        impact: 'Verifica su función antes de desinstalarlo. Si lo necesitas, usa el script de restauración.',
        isCustom: true,
      };
      setCustomPackages((prev) => [next, ...prev]);
      setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      showToast('Paquete añadido', id);
    },
    [customPackages, showToast],
  );

  const handleRemoveCustomPackage = useCallback((id: string) => {
    setCustomPackages((prev) => prev.filter((p) => p.id !== id));
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  }, []);

  const handleRunRootDiagnostics = useCallback(async () => {
    if (!adbRef.current?.isConnected) {
      showToast('Conecta el Samsung por USB para leer su estado real');
      return;
    }
    setRunningRootDiag(true);
    try {
      const result = await adbRef.current.readRootDiagnostics();
      setRootDiagnostics(result);
      if (result.bootloader && result.bootloader !== 'No disponible' && !binaryNote) {
        setBinaryNote(
          `${result.bootloader}${result.binaryBit ? ` · binario U${result.binaryBit}` : ''}`,
        );
      }
      appendLog({
        command: 'Diagnóstico Root (solo lectura)',
        output: `Modelo: ${result.model} · SoC: ${result.platform} · Bootloader: ${result.bootloader} · Treble: ${result.trebleEnabled ? 'Sí' : 'No/ND'} · Batería: ${result.batteryLevel ?? 'ND'}%`,
        status: 'ok',
        source: 'adb',
      });
      showToast('Diagnóstico actualizado', `${result.model} · ${result.batteryLevel ?? '—'} % batería`);
    } catch (err) {
      const msg = formatAdbError(err);
      appendLog({
        command: 'Diagnóstico Root',
        output: msg,
        status: 'error',
        source: 'adb',
      });
      showToast('No se pudo leer el equipo', msg);
    } finally {
      setRunningRootDiag(false);
    }
  }, [appendLog, binaryNote, showToast]);

  const handleRebootMode = useCallback(
    async (mode: 'download' | 'recovery') => {
      if (!adbRef.current?.isConnected) {
        showToast('Sin dispositivo conectado');
        return;
      }
      if (blockedByReadOnly()) return;
      try {
        await adbRef.current.rebootToMode(mode);
        appendLog({
          command: `adb reboot ${mode}`,
          output: `Orden enviada para reiniciar a ${mode === 'download' ? 'Download Mode' : 'Recovery'}.`,
          status: 'ok',
          source: 'adb',
        });
        appendHistory({
          packageId: `reboot.${mode}`,
          packageName: mode === 'download' ? 'Download Mode' : 'Recovery',
          action: 'setting',
          command: `adb reboot ${mode}`,
          source: 'adb',
          success: true,
        });
        showToast(
          `Reiniciando a ${mode === 'download' ? 'Download Mode' : 'Recovery'}`,
        );
      } catch (err) {
        const msg = formatAdbError(err);
        appendLog({
          command: `adb reboot ${mode}`,
          output: msg,
          status: 'error',
          source: 'adb',
        });
        showToast('No se reinició el Samsung', msg);
      }
    },
    [appendHistory, appendLog, showToast],
  );

  const handleApplyHiFiPreset = useCallback(
    (ids: string[]) => {
      const safe = ids.filter((id) => !isCriticalPackageId(id));
      if (isConnected && devicePackageStates.size > 0) {
        const installedOnly = safe.filter(
          (id) => devicePackageStates.get(id) === 'installed',
        );
        setSelectedIds(installedOnly.length > 0 ? installedOnly : safe);
        showToast(
          installedOnly.length > 0
            ? `Perfil audio listo: ${installedOnly.length} app(s) instaladas`
            : `Perfil audio cargado (${safe.length} apps sugeridas)`,
        );
        return;
      }
      setSelectedIds(safe);
      showToast(`Perfil audio cargado: ${safe.length} paquetes seguros`);
    },
    [devicePackageStates, isConnected, showToast],
  );

  return (
    <div className="min-h-screen flex bg-[var(--nv-bg)] text-[var(--nv-ink)] transition-colors duration-150">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        connectionState={connectionState}
        deviceProfile={deviceProfile}
        selectedCount={selectedPackages.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior minimalista de una sola fila */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[var(--nv-border)] bg-[var(--nv-bg)]/95 px-4 backdrop-blur-sm sm:px-8 transition-colors duration-150">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir navegación"
              className="lg:hidden rounded-md border border-[var(--nv-border)] p-1.5 text-[var(--nv-ink-secondary)] hover:bg-[var(--nv-elevated)] hover:text-[var(--nv-ink)] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-[13.5px] min-w-0">
              <span className="hidden sm:inline text-[var(--nv-ink-secondary)] whitespace-nowrap">
                Albor
              </span>
              <span className="hidden sm:inline text-[var(--nv-copper)]/70" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[var(--nv-ink)] truncate">
                {VIEW_TITLES[activeView]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={() =>
                setTheme((prev) => (prev === 'midnight' ? 'light' : 'midnight'))
              }
              aria-label={
                theme === 'midnight'
                  ? 'Cambiar a tema claro'
                  : 'Cambiar a tema oscuro'
              }
              className="text-[12.5px] font-medium text-[var(--nv-ink-secondary)] hover:text-[var(--nv-line)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'midnight' ? '☀ Claro' : '☾ Oscuro'}
            </button>

            {isConnected ? (
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--nv-line-soft)] bg-[var(--nv-surface)] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Unplug className="h-3.5 w-3.5" />
                Desconectar
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  connectionState === 'connecting' ||
                  connectionState === 'awaiting_auth'
                }
                onClick={handleConnect}
                className="nv-btn-primary px-4 py-1.5 text-[12.5px] whitespace-nowrap shrink-0"
              >
                <Usb className="h-3.5 w-3.5" />
                {connectionState === 'awaiting_auth'
                  ? 'Autorizando...'
                  : connectionState === 'connecting'
                    ? 'Conectando...'
                    : 'Conectar USB'}
              </button>
            )}
          </div>
        </header>

        {connectionState === 'awaiting_auth' && (
          <div className="border-b border-[var(--nv-copper)]/40 bg-[var(--nv-copper)]/10 px-4 py-2.5 sm:px-8">
            <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-3 text-[13px] text-[var(--nv-copper-text)]">
              <span>
                Esperando autorización en tu Samsung: desbloquea la pantalla y pulsa{' '}
                <strong>Permitir</strong> en el aviso de Depuración USB.
              </span>
              <button
                type="button"
                onClick={handleDisconnect}
                className="rounded-full border border-[var(--nv-copper)]/60 px-3 py-1 text-[12px] font-medium text-[var(--nv-copper-text)] hover:bg-[var(--nv-copper)]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancelar espera
              </button>
            </div>
          </div>
        )}

        {isConnected && (
          <div className="border-b border-[var(--nv-border)] bg-[var(--nv-surface)] px-4 py-2 text-[12.5px] text-[var(--nv-ink-secondary)] sm:px-8">
            <strong className="font-semibold text-[var(--nv-copper-text)]">Modo solo lectura.</strong>{' '}
            Albor consulta el teléfono, pero todavía no puede modificarlo.
          </div>
        )}

        <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 py-6 sm:px-8 sm:py-8">
          {activeView === 'transform' && (
            <TransformRootView
              isConnected={isConnected}
              deviceSerial={deviceProfile?.serial ?? null}
              runningDiag={runningRootDiag}
              diagnostics={rootDiagnostics}
              checkedSteps={transformSteps}
              selectedRole={selectedRole}
              audioPath={audioPath}
              binaryNote={binaryNote}
              perfSettings={perfSettings}
              onRunDiagnostics={handleRunRootDiagnostics}
              onConnectUsb={handleConnect}
              onToggleStep={(stepId) =>
                setTransformSteps((prev) =>
                  prev.includes(stepId)
                    ? prev.filter((item) => item !== stepId)
                    : [...prev, stepId],
                )
              }
              onSelectRole={setSelectedRole}
              onSelectAudioPath={setAudioPath}
              onChangeBinaryNote={setBinaryNote}
              onRebootMode={handleRebootMode}
              onApplyHiFiPreset={handleApplyHiFiPreset}
              onCopyText={copyText}
              onNavigate={setActiveView}
            />
          )}
          {activeView === 'usb' && (
            <UsbGuideView
              connectionState={connectionState}
              connectionError={connectionError}
              deviceProfile={deviceProfile}
              checkedSteps={checkedSteps}
              onToggleStep={(id) =>
                setCheckedSteps((prev) =>
                  prev.includes(id)
                    ? prev.filter((item) => item !== id)
                    : [...prev, id],
                )
              }
              onResetChecklist={() => setCheckedSteps([])}
              onConnect={handleConnect}
              onRefreshDevice={refreshDeviceData}
              onNavigate={setActiveView}
              onCopyText={copyText}
            />
          )}

          {activeView === 'bloatware' && (
            <BloatwareView
              packages={allPackages}
              selectedIds={selectedIds}
              actionMode={actionMode}
              isConnected={isConnected}
              runningLive={runningLive}
              onChangeActionMode={setActionMode}
              onToggleSelect={handleToggleSelectPackage}
              onApplyPreset={(ids) => {
                const safe = ids.filter((id) => !isCriticalPackageId(id));
                if (isConnected && devicePackageStates.size > 0) {
                  const installedOnly = safe.filter(
                    (id) => devicePackageStates.get(id) === 'installed',
                  );
                  setSelectedIds(installedOnly);
                  if (installedOnly.length === 0) {
                    showToast(
                      'Ninguno de ese perfil está instalado',
                      'Prueba la pestaña «Todos» o activa «Solo instalados ahora».',
                    );
                  } else {
                    showToast(
                      `Perfil aplicado: ${installedOnly.length} instalado(s) de ${safe.length}`,
                    );
                  }
                  return;
                }
                setSelectedIds(safe);
                showToast(`Perfil aplicado: ${safe.length} paquetes seguros`);
              }}
              onClearSelection={() => setSelectedIds([])}
              onAddCustomPackage={handleAddCustomPackage}
              onRemoveCustomPackage={handleRemoveCustomPackage}
              onRequestBatchRun={(items) => {
                if (blockedByReadOnly()) return;
                setPendingBatch({ mode: actionMode, packages: items });
              }}
              onRunSingleAction={handleRunSinglePackage}
              onCopyText={copyText}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'performance' && (
            <PerformanceView
              settings={perfSettings}
              isConnected={isConnected}
              deviceProfile={deviceProfile}
              runningAction={runningPerfAction}
              onUpdateSettings={(patch) =>
                setPerfSettings((prev) => ({ ...prev, ...patch }))
              }
              onReadScales={handleReadScales}
              onApplyScales={() =>
                applyScaleValues(
                  perfSettings.windowAnimationScale,
                  perfSettings.transitionAnimationScale,
                  perfSettings.animatorDurationScale,
                  'Escalas de animación aplicadas',
                )
              }
              onResetScales={() => {
                if (blockedByReadOnly()) return;
                setPerfSettings((prev) => ({
                  ...prev,
                  windowAnimationScale: '1.0',
                  transitionAnimationScale: '1.0',
                  animatorDurationScale: '1.0',
                }));
                applyScaleValues(
                  '1.0',
                  '1.0',
                  '1.0',
                  'Escalas restablecidas a 1.0x',
                );
              }}
              onTrimCache={() => handleTrimCache(false)}
              onRunDexopt={handleRunDexopt}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'storage' && (
            <StorageWhatsAppView
              isConnected={isConnected}
              scanning={scanningStorage}
              diagnosingSd={diagnosingSd}
              busyAction={busyStorageAction}
              scanResult={storageScan}
              sdDiagnostics={sdDiagnostics}
              moveProgress={moveProgress}
              moveError={storageMoveError}
              onScan={handleScanStorage}
              onDiagnoseSd={handleDiagnoseSd}
              onEmptyFolder={handleEmptyFolder}
              onMoveFolderToSd={handleMoveFolderToSd}
              onCancelMove={() => {
                moveCancelRef.current = true;
              }}
              onClearMoveError={() => setStorageMoveError(null)}
              onDeleteSelectedFiles={handleDeleteSelectedFiles}
            />
          )}

          {activeView === 'app_sizes' && (
            <AppSizesView
              isConnected={isConnected}
              scanning={scanningAppSizes}
              trimmingCache={runningPerfAction === 'trim'}
              diskStats={appDiskStats}
              packages={allPackages}
              selectedIds={selectedIds}
              actionMode={actionMode}
              runningLive={runningLive}
              onScan={handleScanAppSizes}
              onTrimCache={() => handleTrimCache(true)}
              onChangeActionMode={setActionMode}
              onOpenAppInPhone={handleOpenAppInPhone}
              onToggleSelect={handleToggleSelectPackage}
              onRunSingleAction={handleRunSinglePackage}
              onRequestSpaceCleanup={(request) => {
                if (blockedByReadOnly()) return;
                setPendingSpaceCleanup(request);
              }}
            />
          )}

          {activeView === 'compare' && (
            <SnapshotsView
              isConnected={isConnected}
              capturing={capturingSnapshot}
              snapshots={snapshots}
              onCaptureSnapshot={handleCaptureSnapshot}
              onDeleteSnapshot={(id) =>
                setSnapshots((prev) => prev.filter((s) => s.id !== id))
              }
              onClearSnapshots={() => {
                setSnapshots([]);
                showToast('Instantáneas borradas');
              }}
              onNotify={showToast}
            />
          )}

          {activeView === 'scripts' && (
            <ScriptsView
              selectedPackages={selectedPackages}
              actionMode={actionMode}
              perfSettings={perfSettings}
              onCopyText={copyText}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'console' && (
            <ConsoleHistoryView
              isConnected={isConnected}
              runningCommand={runningShell}
              logs={logs}
              history={history}
              onRunCustomCommand={handleRunCustomCommand}
              onClearLogs={() => setLogs([])}
              onRestoreHistoryEntry={handleRestoreHistoryEntry}
              onClearHistory={() => {
                setHistory([]);
                showToast('Historial borrado');
              }}
              onCopyText={copyText}
            />
          )}
        </main>
      </div>

      <ConfirmActionModal
        pending={pendingBatch}
        running={runningLive}
        onCancel={() => setPendingBatch(null)}
        onConfirm={handleConfirmBatch}
      />

      <ConfirmSpaceCleanupModal
        pending={pendingSpaceCleanup}
        running={runningLive}
        onCancel={() => setPendingSpaceCleanup(null)}
        onConfirm={handleConfirmSpaceCleanup}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border border-[var(--nv-copper)]/70 bg-[var(--nv-surface)] px-4 py-3 text-[13px] text-[var(--nv-ink)] shadow-lg"
        >
          <div className="font-semibold">{toast.title}</div>
          {toast.message && (
            <div className="mt-0.5 text-[12px] text-[var(--nv-ink-secondary)]">
              {toast.message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
