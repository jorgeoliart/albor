export type ActiveView =
  | 'transform'
  | 'usb'
  | 'bloatware'
  | 'performance'
  | 'storage'
  | 'app_sizes'
  | 'compare'
  | 'scripts'
  | 'console';

export type ThemeMode = 'midnight' | 'light';

export type RiskLevel = 'safe' | 'caution' | 'critical';

export type PackageCategory =
  | 'bixby'
  | 'third_party'
  | 'samsung_duplicates'
  | 'background'
  | 'user_installed'
  | 'other_detected'
  | 'system_core';

export type PackageDeviceState =
  | 'unknown'
  | 'installed'
  | 'disabled'
  | 'uninstalled';

export type PackageActionMode = 'uninstall' | 'disable';

export interface PackageCatalogItem {
  id: string;
  name: string;
  category: PackageCategory;
  risk: RiskLevel;
  summary: string;
  impact: string;
  oldDeviceTip?: string;
  recommendedAction?: PackageActionMode;
  isCustom?: boolean;
}

export interface MergedPackage extends PackageCatalogItem {
  deviceState: PackageDeviceState;
}

export interface DeviceProfile {
  serial: string;
  manufacturer: string;
  brand: string;
  model: string;
  deviceCode: string;
  androidVersion: string;
  sdkLevel: number;
  oneUiVersion: string | null;
  securityPatch: string;
  batteryLevel: number | null;
  batteryStatus: string;
  batteryTempC: number | null;
  storageTotalGb: number | null;
  storageUsedGb: number | null;
  storageFreeGb: number | null;
  ramTotalMb: number | null;
  ramAvailableMb: number | null;
  connectedAt: string;
}

export type AnimationScale = '1.0' | '0.5' | '0.0';

export interface PerformanceSettings {
  windowAnimationScale: AnimationScale;
  transitionAnimationScale: AnimationScale;
  animatorDurationScale: AnimationScale;
  includeAnimationScalesInScript: boolean;
  includeTrimCacheInScript: boolean;
  includeDexoptInScript: boolean;
}

export interface ConsoleEntry {
  id: string;
  timestamp: string;
  command: string;
  output: string;
  status: 'ok' | 'error' | 'info';
  source: 'adb' | 'system';
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  packageId: string;
  packageName: string;
  action: 'uninstall' | 'disable' | 'restore' | 'setting' | 'clear_data';
  command: string;
  restoreCommand?: string;
  source: 'adb' | 'script';
  success: boolean;
  note?: string;
}

export interface UsbCheckStep {
  id: string;
  title: string;
  problemSolved: string;
  instructions: string;
  tip: string;
  commandOrPath?: string;
}

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'awaiting_auth'
  | 'connected'
  | 'error';

/** Teléfono tal como lo lista `adb devices -l`. */
export interface LocalDevice {
  serial: string;
  state: string;
  model: string | null;
}

export interface LocalFile {
  name: string;
  sizeBytes: number;
}

export interface LocalFileList {
  dir: string;
  freeBytes: number;
  files: LocalFile[];
}

export interface VerifyResult {
  sha256: string;
  /** MD5 que Samsung incrusta al final de los .tar.md5. */
  samsungMd5: 'ok' | 'mismatch' | 'missing' | 'not_applicable';
}

export interface PendingBatchAction {
  mode: PackageActionMode;
  packages: MergedPackage[];
}

export interface PendingSpaceCleanup {
  kind: 'clear_data' | 'uninstall_purge';
  pkg: MergedPackage;
  appBytes: number;
  dataBytes: number;
  cacheBytes: number;
}

export interface StorageFolderStat {
  id: string;
  label: string;
  path: string;
  sizeMb: number;
  fileCount: number;
  safeToEmpty: boolean;
  note: string;
}

export interface LargeMediaFile {
  path: string;
  name: string;
  folderLabel: string;
  sizeMb: number;
}

export interface StorageVolumeInfo {
  label: string;
  path: string;
  totalGb: number;
  usedGb: number;
  freeGb: number;
}

export interface StorageScanResult {
  scannedAt: string;
  whatsappBasePath: string | null;
  sdCardPath: string | null;
  phoneVolume: StorageVolumeInfo | null;
  sdVolume: StorageVolumeInfo | null;
  folders: StorageFolderStat[];
  largestFiles: LargeMediaFile[];
}

export interface SdDiagnosticsResult {
  checkedAt: string;
  sdCardPath: string | null;
  mountLine: string | null;
  fsType: string | null;
  mountMode: 'rw' | 'ro' | 'unknown';
  usbState: string | null;
  mtpEnabled: boolean | null;
  writeOk: boolean;
  readVerifyOk: boolean;
  deleteOk: boolean;
  writeSpeedMbPs: number | null;
  readSpeedMbPs: number | null;
  testSizeMb: number;
  leftoverBackups: { name: string; sizeMb: number; fileCount: number }[];
  kernelIssues: string[];
  verdict: 'healthy' | 'warning' | 'critical' | 'missing';
  summary: string;
  errorDetail: string | null;
}

export interface AppDiskStat {
  id: string;
  appBytes: number;
  dataBytes: number;
  cacheBytes: number;
  totalBytes: number;
}

export interface AppDiskStatsResult {
  scannedAt: string;
  stats: AppDiskStat[];
  totalAppBytes: number;
  totalDataBytes: number;
  totalCacheBytes: number;
  rawNotice: string | null;
}

export interface DeviceSnapshot {
  id: string;
  label: string;
  createdAt: string;
  model: string;
  androidVersion: string;
  phoneFreeGb: number | null;
  phoneTotalGb: number | null;
  sdFreeGb: number | null;
  sdTotalGb: number | null;
  ramAvailableMb: number | null;
  ramTotalMb: number | null;
  totalCacheMb: number | null;
  totalAppDataMb: number | null;
  installedCount: number;
  disabledCount: number;
  animationScaleSummary: string;
  batteryLevel: number | null;
  batteryTempC: number | null;
}

export type TransformRoleId = 'hifi' | 'home_panel' | 'mini_server' | 'wifi_remote';

export type AudioPathMode = 'jack_35mm' | 'usb_dac';

export interface RootDiagnosticsResult {
  /** Serie del equipo leído; permite distinguir una lectura actual de una guardada. */
  serial: string | null;
  checkedAt: string;
  model: string;
  deviceCode: string;
  board: string;
  platform: string;
  abi: string;
  bootloader: string;
  binaryBit: string | null;
  flashLocked: 'locked' | 'unlocked' | 'unknown';
  verifiedBootState: string;
  trebleEnabled: boolean | null;
  vndkVersion: string | null;
  /** null = la comprobación no se pudo completar. */
  rootDetected: boolean | null;
  suPath: string | null;
  oemUnlockProp: string | null;
  bluetoothA2dpCodecs: string | null;
  hasUsbHostFeature: boolean | null;
  hasIrFeature: boolean | null;
  batteryLevel: number | null;
  batteryStatus: string;
  batteryTempC: number | null;
  ramTotalMb: number | null;
  ramAvailableMb: number | null;
  storageFreeGb: number | null;
  storageTotalGb: number | null;
  /** false = no se pudo listar /storage, así que no se sabe si hay tarjeta. */
  sdCardChecked: boolean;
  sdCardPath: string | null;
  sdFreeGb: number | null;
  sdTotalGb: number | null;
  isReference: boolean;
}

export interface TransformRoleSpec {
  id: TransformRoleId;
  title: string;
  shortLabel: string;
  summary: string;
  osRecommendation: string;
  a10Fit: string;
  a10FitTone: 'ok' | 'copper' | 'accent';
  keyNotes: string[];
  active: boolean;
}

export interface TransformStepSpec {
  id: string;
  phase: string;
  title: string;
  summary: string;
  details: string[];
  warning?: string;
  commandSnippet?: string;
}

