import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Headphones,
  RotateCcw,
  ShieldAlert,
  Usb,
} from 'lucide-react';
import {
  AUDIO_HARDWARE_FACTS,
  HIFI_MINIMAL_PACKAGE_PRESET_IDS,
  SM_A105M_REFERENCE_DIAG,
  TRANSFORM_ROLES,
  TRANSFORM_STEPS,
} from '../data/transformCatalog';
import type {
  ActiveView,
  AudioPathMode,
  PerformanceSettings,
  RootDiagnosticsResult,
  TransformRoleId,
} from '../types';
import {
  downloadTextFile,
  generateBatchHiFiPrepScript,
  generateBatchRootAuditScript,
  generatePowerShellHiFiPrepScript,
  generatePowerShellRootAuditScript,
} from '../utils/scriptGenerator';
import { MIN_BATTERY_FOR_REBOOT } from '../utils/safetyGate';
import {
  NouveauMeterBar,
  NouveauWidePanel,
} from './NouveauOrnaments';
import { VerifyFilesPanel } from './VerifyFilesPanel';

type TransformSubTab = 'diagnostics' | 'guide' | 'verify' | 'scripts';

interface TransformRootViewProps {
  isConnected: boolean;
  /** Serie del teléfono conectado ahora mismo. */
  deviceSerial: string | null;
  runningDiag: boolean;
  diagnostics: RootDiagnosticsResult | null;
  checkedSteps: string[];
  selectedRole: TransformRoleId;
  audioPath: AudioPathMode;
  binaryNote: string;
  perfSettings: PerformanceSettings;
  onRunDiagnostics: () => void;
  onConnectUsb: () => void;
  onToggleStep: (stepId: string) => void;
  onSelectRole: (role: TransformRoleId) => void;
  onSelectAudioPath: (path: AudioPathMode) => void;
  onChangeBinaryNote: (note: string) => void;
  onRebootMode: (mode: 'download' | 'recovery') => Promise<void>;
  onApplyHiFiPreset: (packageIds: string[]) => void;
  onCopyText: (label: string, text: string) => void;
  onNavigate: (view: ActiveView) => void;
}

export function TransformRootView({
  isConnected,
  deviceSerial,
  runningDiag,
  diagnostics,
  checkedSteps,
  selectedRole,
  audioPath,
  binaryNote,
  perfSettings,
  onRunDiagnostics,
  onConnectUsb,
  onToggleStep,
  onSelectRole,
  onSelectAudioPath,
  onChangeBinaryNote,
  onRebootMode,
  onApplyHiFiPreset,
  onCopyText,
  onNavigate,
}: TransformRootViewProps) {
  const [subTab, setSubTab] = useState<TransformSubTab>('diagnostics');
  const [keepAwakeOnCharge, setKeepAwakeOnCharge] = useState(true);
  const [pendingReboot, setPendingReboot] = useState<'download' | 'recovery' | null>(null);
  const [rebootBusy, setRebootBusy] = useState(false);

  const diag = diagnostics ?? SM_A105M_REFERENCE_DIAG;
  // Una lectura guardada no se presenta como actual.
  const isLive = isConnected && !diag.isReference && diag.serial === deviceSerial;
  const wrongModel = isLive && !/^SM-A105/i.test(diag.model);
  const batteryPct = diag.batteryLevel ?? 0;
  const batteryLow = diag.batteryLevel === null || diag.batteryLevel < MIN_BATTERY_FOR_REBOOT;
  const batteryTone: 'ok' | 'copper' | 'accent' =
    diag.batteryLevel === null
      ? 'copper'
      : diag.batteryLevel < 30
        ? 'accent'
        : diag.batteryLevel < 60
          ? 'copper'
          : 'ok';
  const batteryWord =
    diag.batteryLevel === null
      ? 'Sin lectura'
      : diag.batteryLevel === 0
        ? 'Bloqueada'
        : diag.batteryLevel < 60
          ? 'Baja'
          : 'Óptima';

  const ramUsedPct = useMemo(() => {
    if (!diag.ramTotalMb || diag.ramAvailableMb === null) return null;
    const used = Math.max(0, diag.ramTotalMb - diag.ramAvailableMb);
    return Math.round((used / diag.ramTotalMb) * 100);
  }, [diag.ramAvailableMb, diag.ramTotalMb]);

  const ramTone: 'ok' | 'copper' | 'accent' =
    ramUsedPct === null
      ? 'copper'
      : ramUsedPct >= 82
        ? 'accent'
        : ramUsedPct >= 62
          ? 'copper'
          : 'ok';
  const ramWord =
    ramUsedPct === null
      ? 'Sin lectura'
      : ramUsedPct >= 82
        ? 'Alta'
        : ramUsedPct >= 62
          ? 'Cargada'
          : 'Holgada';

  const activeRole =
    TRANSFORM_ROLES.find((r) => r.id === selectedRole) ?? TRANSFORM_ROLES[0];

  const completedCount = TRANSFORM_STEPS.filter((s) =>
    checkedSteps.includes(s.id),
  ).length;
  const guidePct = Math.round((completedCount / TRANSFORM_STEPS.length) * 100);

  const auditPs1 = useMemo(() => generatePowerShellRootAuditScript(), []);
  const auditBat = useMemo(() => generateBatchRootAuditScript(), []);
  const hifiPs1 = useMemo(
    () => generatePowerShellHiFiPrepScript(keepAwakeOnCharge, perfSettings),
    [keepAwakeOnCharge, perfSettings],
  );
  const hifiBat = useMemo(
    () => generateBatchHiFiPrepScript(keepAwakeOnCharge, perfSettings),
    [keepAwakeOnCharge, perfSettings],
  );

  const handleConfirmReboot = async () => {
    if (!pendingReboot) return;
    setRebootBusy(true);
    try {
      await onRebootMode(pendingReboot);
    } finally {
      setRebootBusy(false);
      setPendingReboot(null);
    }
  };

  return (
    <div className="w-full space-y-8 pb-10">
      {/* Cabecera horizontal de ancho completo: mismo ADN nouveau (curvas finas, cobre y botón píldora) adaptado a escritorio */}
      <NouveauWidePanel className="w-full">
        <div className="px-6 py-7 sm:px-9 sm:py-8 grid gap-7 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          {/* Zona izquierda: identidad, estado y acción principal */}
          <div className="space-y-5">
            <div className="min-w-0">
              <h1 className="nv-title text-[52px] sm:text-[62px] tracking-normal">
                Albor
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-[var(--nv-ink-secondary)]">
                  {isLive && (
                    <span
                      className="h-2 w-2 rounded-full bg-[var(--nv-ok)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-semibold text-[var(--nv-ink)]">
                    {isLive
                      ? `Conectado · ${diag.model}`
                      : diag.isReference
                        ? `Referencia ${diag.model}`
                        : `Lectura guardada · ${diag.model}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Reproductor Hi-Fi dedicado</span>
                  <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {diag.isReference
                    ? 'Última lectura previa'
                    : `Leído ${diag.checkedAt}`}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={isConnected ? onRunDiagnostics : onConnectUsb}
                disabled={runningDiag}
                className="nv-btn-primary min-h-[48px] px-7 py-2.5 text-[15px] whitespace-nowrap"
              >
                {runningDiag
                  ? 'Analizando equipo...'
                  : isConnected
                    ? 'Diagnosticar para Root'
                    : 'Conectar Samsung USB'}
              </button>

              <button
                type="button"
                onClick={() => setSubTab('guide')}
                className="text-[13.5px] font-semibold text-[var(--nv-copper-text)] hover:text-[var(--nv-line)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Ruta paso a paso ({completedCount}/{TRANSFORM_STEPS.length})
              </button>
            </div>

            {wrongModel && (
              <p className="flex items-start gap-2 text-[12.5px] font-medium text-[var(--nv-accent)] max-w-xl">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Este teléfono es {diag.model}, no el SM-A105M. No sigas aquí la guía de root: el firmware es distinto.
                </span>
              </p>
            )}

            {batteryLow && (
              <p className="flex items-start gap-2 text-[12.5px] font-medium text-[var(--nv-accent)] max-w-xl">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {diag.batteryLevel === null
                    ? 'Batería sin lectura.'
                    : `Batería baja (${diag.batteryLevel} %).`}{' '} No desbloquees el bootloader ni uses Odin hasta alcanzar el 60 %.
                </span>
              </p>
            )}
          </div>

          {/* Zona derecha: medidores redondeados y lectura 2x2 con filete vertical cobre */}
          <div className="space-y-5 lg:border-l lg:border-[var(--nv-copper)]/45 lg:pl-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <NouveauMeterBar
                label="Batería"
                valueText={
                  diag.batteryLevel !== null ? `${diag.batteryLevel} %` : '—'
                }
                statusWord={batteryWord}
                percent={batteryPct}
                tone={batteryTone}
              />
              <NouveauMeterBar
                label="Memoria RAM en uso"
                valueText={ramUsedPct !== null ? `${ramUsedPct} %` : '—'}
                statusWord={ramWord}
                percent={ramUsedPct ?? 0}
                tone={ramTone}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-[var(--nv-border)]">
              <div className="min-w-0">
                <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">
                  Procesador
                </div>
                <div className="mt-0.5 text-[14.5px] font-semibold text-[var(--nv-ink)] truncate">
                  {diag.platform === 'No disponible' ? diag.board : diag.platform}
                </div>
              </div>

              <div className="min-w-0 sm:border-l sm:border-[var(--nv-copper)]/55 sm:pl-4">
                <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">
                  Binario
                </div>
                <div className="mt-0.5 font-mono text-[14.5px] font-semibold text-[var(--nv-ink)] tabular-nums">
                  {diag.binaryBit ? `U${diag.binaryBit}` : 'Por leer'}
                </div>
              </div>

              <div className="min-w-0 sm:border-l sm:border-[var(--nv-copper)]/55 sm:pl-4">
                <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">
                  Treble
                </div>
                <div className="mt-0.5 text-[14.5px] font-semibold text-[var(--nv-ink)] tabular-nums">
                  {diag.trebleEnabled === true
                    ? `Sí${diag.vndkVersion ? ` · ${diag.vndkVersion}` : ''}`
                    : diag.trebleEnabled === false
                      ? 'No'
                      : 'Pendiente'}
                </div>
              </div>

              <div className="min-w-0 sm:border-l sm:border-[var(--nv-copper)]/55 sm:pl-4">
                <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">
                  Estado Root
                </div>
                <div className="mt-0.5 text-[14.5px] font-semibold text-[var(--nv-ink)] truncate">
                  {diag.rootDetected === null
                    ? 'Sin lectura'
                    : diag.rootDetected
                      ? 'Con root'
                      : 'Sin root'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--nv-ink-secondary)]">
              <span className="tabular-nums">
                Libre en /data: {diag.storageFreeGb ?? '—'} GB de {diag.storageTotalGb ?? '—'} GB
              </span>
              <span>Solo lectura con adb · flasheo siempre aparte, con Odin</span>
            </div>
          </div>
        </div>
      </NouveauWidePanel>

      {/* Navegación interna de ancho completo */}
      <div
        className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--nv-border)] pb-3"
        role="tablist"
        aria-label="Secciones de transformación"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'diagnostics', label: 'Diagnóstico y audio' },
              { id: 'guide', label: 'Ruta paso a paso' },
              { id: 'verify', label: 'Verificar archivos' },
              { id: 'scripts', label: 'Scripts Windows' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`px-4 py-2 text-[13.5px] font-semibold rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[var(--nv-elevated)] text-[var(--nv-line)] border border-[var(--nv-copper)]/65'
                    : 'text-[var(--nv-ink-secondary)] border border-transparent hover:text-[var(--nv-ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="text-[12.5px] text-[var(--nv-ink-secondary)] tabular-nums">
          Avance de guía: {completedCount}/{TRANSFORM_STEPS.length} fases
        </span>
      </div>

      {/* TAB 1: Diagnóstico y audio — Aprovecha todo el ancho en 2 y 3 columnas */}
      {subTab === 'diagnostics' && (
        <div className="space-y-8">
          {/* Selector de roles en 4 columnas */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-[var(--nv-ink)]">
                Usos posibles para tu Galaxy A10
              </h2>
              <span className="text-[12.5px] text-[var(--nv-ink-secondary)]">
                Haz clic en un rol para ver la estrategia recomendada
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {TRANSFORM_ROLES.map((role) => {
                const isActive = role.id === selectedRole;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => onSelectRole(role.id)}
                    className={`text-left rounded-lg px-4 py-3.5 border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--nv-surface)] border-[var(--nv-copper)] text-[var(--nv-ink)]'
                        : 'bg-[var(--nv-surface)]/55 border-[var(--nv-border)] text-[var(--nv-ink-secondary)] hover:border-[var(--nv-line-soft)] hover:text-[var(--nv-ink)]'
                    }`}
                  >
                    <div className="text-[14px] font-semibold text-[var(--nv-ink)]">
                      {role.shortLabel}
                    </div>
                    <div
                      className={`mt-1 text-[12px] font-medium ${
                        role.a10FitTone === 'ok'
                          ? 'text-[var(--nv-ok)]'
                          : 'text-[var(--nv-copper-text)]'
                      }`}
                    >
                      {role.a10Fit}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Split 2 columnas: Estrategia activa + Tabla técnica */}
          <div className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr] items-start">
            <div className="space-y-6">
              <div className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <div className="text-[12px] text-[var(--nv-copper-text)] font-medium">
                      {activeRole.active ? 'Proyecto principal' : 'Opción alternativa'}
                    </div>
                    <h3 className="mt-0.5 text-[18px] font-semibold text-[var(--nv-ink)]">
                      {activeRole.title}
                    </h3>
                  </div>
                  <span className="text-[12.5px] text-[var(--nv-ink-secondary)]">
                    {activeRole.osRecommendation}
                  </span>
                </div>
                <p className="text-[14px] leading-relaxed text-[var(--nv-ink-secondary)]">
                  {activeRole.summary}
                </p>
                <ul className="space-y-1.5 text-[13.5px] text-[var(--nv-ink)]">
                  {activeRole.keyNotes.map((note, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span
                        className="mt-2 h-1.5 w-1.5 rounded-full bg-[var(--nv-copper)] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[15.5px] font-semibold text-[var(--nv-ink)]">
                    <Headphones className="h-4 w-4 text-[var(--nv-copper)]" />
                    <span>Estrategia de audio Hi-Fi</span>
                  </div>
                  <div className="inline-flex items-center rounded-full border border-[var(--nv-border)] bg-[var(--nv-bg)] p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectAudioPath('jack_35mm')}
                      className={`px-3 py-1 text-[12px] font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                        audioPath === 'jack_35mm'
                          ? 'bg-[var(--nv-elevated)] text-[var(--nv-line)]'
                          : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                      }`}
                    >
                      Nivel 1 · 3.5 mm
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectAudioPath('usb_dac')}
                      className={`px-3 py-1 text-[12px] font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                        audioPath === 'usb_dac'
                          ? 'bg-[var(--nv-elevated)] text-[var(--nv-line)]'
                          : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                      }`}
                    >
                      Nivel 2 · DAC OTG
                    </button>
                  </div>
                </div>
                <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
                  {audioPath === 'jack_35mm'
                    ? 'Salida física de audífonos directa por cable a parlantes activos o amplificador. El DAC interno del Exynos 7884 suena limpio pero básico; al tener root puedes sumar JamesDSP o Viper4Android para ecualización paramétrica precisa sin gastar en hardware.'
                    : 'Usa el Samsung como transporte digital bit-perfect por Micro-USB OTG hacia un DAC USB externo con HiBy Music o USB Audio Player PRO. Si quieres dejarlo conectado 24/7 necesitarás un hub OTG con alimentación externa.'}
                </p>
              </div>
            </div>

            {/* Columna derecha: Ficha técnica */}
            <section className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-6 space-y-3">
              <h3 className="text-[16px] font-semibold text-[var(--nv-ink)]">
                Lectura técnica para Root y ROM
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <tbody className="divide-y divide-[var(--nv-border)]">
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Modelo / Código
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.model} {diag.deviceCode ? `(${diag.deviceCode})` : ''}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Placa / SoC
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.board}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Arquitectura ABI
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.abi}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Bootloader
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.bootloader}
                        {diag.binaryBit ? ` (U${diag.binaryBit})` : ''}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Estado del bootloader
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.flashLocked === 'unlocked'
                          ? 'Desbloqueado'
                          : diag.flashLocked === 'locked'
                            ? 'Bloqueado'
                            : 'Sin lectura'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Desbloqueo OEM
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.oemUnlockProp === '1'
                          ? 'Permitido'
                          : diag.oemUnlockProp === '0'
                            ? 'No permitido'
                            : 'Sin lectura'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Verified Boot
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.verifiedBootState}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Bluetooth audio
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.bluetoothA2dpCodecs ?? 'No reportado'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Puerto IR / USB OTG
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        IR:{' '}
                        {diag.hasIrFeature === null
                          ? 'Sin lectura'
                          : diag.hasIrFeature
                            ? 'Sí'
                            : 'No'} · OTG:{' '}
                        {diag.hasUsbHostFeature === null
                          ? 'Por confirmar'
                          : diag.hasUsbHostFeature
                            ? 'Sí'
                            : 'No'}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 pr-3 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        Tarjeta microSD
                      </td>
                      <td className="py-2.5 font-mono text-[var(--nv-ink)] text-right">
                        {diag.sdCardPath
                          ? `${diag.sdFreeGb ?? '—'} GB libres de ${diag.sdTotalGb ?? '—'} GB`
                          : diag.sdCardChecked
                            ? 'No detectada'
                            : 'Sin lectura'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Matriz honesta de hardware en 3 columnas */}
          <section className="space-y-3.5">
            <h2 className="text-[17px] font-semibold text-[var(--nv-ink)]">
              Evaluación real del hardware (SM-A105M)
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {AUDIO_HARDWARE_FACTS.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-5 space-y-2"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="text-[14px] font-semibold text-[var(--nv-ink)]">
                      {item.label}
                    </div>
                    <span
                      className={`text-[12px] font-semibold whitespace-nowrap ${
                        item.tone === 'ok'
                          ? 'text-[var(--nv-ok)]'
                          : 'text-[var(--nv-copper-text)]'
                      }`}
                    >
                      {item.verdict}
                    </span>
                  </div>
                  <p className="text-[13px] leading-relaxed text-[var(--nv-ink-secondary)]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Ruta paso a paso en split 2 columnas */}
      {subTab === 'guide' && (
        <div className="grid gap-7 xl:grid-cols-[1.35fr_0.65fr] items-start">
          {/* Izquierda: 5 fases */}
          <div className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] px-6 divide-y divide-[var(--nv-border)]">
            {TRANSFORM_STEPS.map((step) => {
              const done = checkedSteps.includes(step.id);
              return (
                <div key={step.id} className="py-5 flex gap-4 items-start">
                  <button
                    type="button"
                    onClick={() => onToggleStep(step.id)}
                    aria-label={
                      done ? `Desmarcar ${step.title}` : `Marcar ${step.title}`
                    }
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                      done
                        ? 'bg-[var(--nv-ok)] border-[var(--nv-ok)] text-[var(--nv-bg)]'
                        : 'bg-transparent border-[var(--nv-line-soft)] hover:border-[var(--nv-line)]'
                    }`}
                  >
                    {done && <Check className="h-4 w-4 stroke-[2.5]" />}
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="text-[12px] text-[var(--nv-copper-text)] font-medium">
                      {step.phase}
                      {done ? ' · Completada' : ''}
                    </div>
                    <h3
                      className={`text-[15.5px] font-semibold ${
                        done
                          ? 'text-[var(--nv-ink-secondary)] line-through decoration-[var(--nv-line-soft)]'
                          : 'text-[var(--nv-ink)]'
                      }`}
                    >
                      {step.title}
                    </h3>
                    <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
                      {step.summary}
                    </p>
                    <ul className="space-y-1 text-[13px] text-[var(--nv-ink)]/90">
                      {step.details.map((d, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span
                            className="mt-[7px] h-1 w-1 rounded-full bg-[var(--nv-line-soft)] shrink-0"
                            aria-hidden="true"
                          />
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                    {step.commandSnippet && (
                      <div className="mt-2 flex items-center justify-between gap-3 rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3.5 py-2">
                        <code className="text-[12.5px] text-[var(--nv-line)] truncate">
                          {step.commandSnippet}
                        </code>
                        <button
                          type="button"
                          onClick={() => onCopyText('Comando', step.commandSnippet!)}
                          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] whitespace-nowrap cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Copiar
                        </button>
                      </div>
                    )}
                    {step.warning && (
                      <div className="mt-2 flex items-start gap-2 text-[12.5px] text-[var(--nv-accent)]">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{step.warning}</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Derecha: Panel de progreso, binario y reinicios */}
          <div className="space-y-5 xl:sticky xl:top-20">
            <section className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-6 space-y-4">
              <h3 className="text-[16px] font-semibold text-[var(--nv-ink)]">
                Progreso y seguridad
              </h3>
              <NouveauMeterBar
                label="Fases completadas"
                valueText={`${completedCount}/${TRANSFORM_STEPS.length}`}
                statusWord={guidePct === 100 ? 'Listo' : null}
                percent={guidePct}
                tone={guidePct === 100 ? 'ok' : 'copper'}
              />
              <div className="pt-2 space-y-2">
                <label
                  htmlFor="binary-note-input"
                  className="block text-[13px] font-semibold text-[var(--nv-ink)]"
                >
                  Binario y firmware anotado
                </label>
                <input
                  id="binary-note-input"
                  type="text"
                  value={binaryNote}
                  onChange={(e) => onChangeBinaryNote(e.target.value)}
                  placeholder="Ej: A105MUBS6CUA1 · binario 6"
                  className="w-full rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3 py-2 font-mono text-[12.5px] text-[var(--nv-ink)] placeholder:text-[var(--nv-ink-secondary)]/70 focus:outline-none focus:border-[var(--nv-line)]"
                />
                <p className="text-[12px] text-[var(--nv-ink-secondary)]">
                  Guardado localmente para no equivocarte de firmware al usar Odin.
                </p>
              </div>
            </section>

            <section className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-[16px] font-semibold text-[var(--nv-ink)]">
                  Reinicio asistido
                </h3>
                <p className="text-[12.5px] text-[var(--nv-ink-secondary)]">
                  Requiere al menos 60 % de batería. Pide confirmación y vuelve a leer el nivel antes de enviar la orden.
                </p>
              </div>
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={!isConnected || batteryLow}
                  onClick={() => setPendingReboot('download')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[var(--nv-copper)] px-4 py-2 text-[13px] font-semibold text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[var(--nv-copper)]" />
                  Reiniciar a Download Mode
                </button>
                <button
                  type="button"
                  disabled={!isConnected || batteryLow}
                  onClick={() => setPendingReboot('recovery')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[var(--nv-border)] px-4 py-2 text-[13px] font-semibold text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[var(--nv-line)]" />
                  Reiniciar a Recovery
                </button>
                {isConnected && batteryLow && (
                  <p className="flex items-start gap-2 text-[12.5px] text-[var(--nv-accent)]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {diag.batteryLevel === null
                        ? 'Bloqueado: no hay lectura de batería.'
                        : `Bloqueado: la última lectura marca ${diag.batteryLevel} % de batería.`}{' '}
                      Pulsa «Diagnosticar para Root» para actualizarla.
                    </span>
                  </p>
                )}
                {!isConnected && (
                  <button
                    type="button"
                    onClick={onConnectUsb}
                    className="inline-flex items-center justify-center gap-2 pt-1 text-[12.5px] font-medium text-[var(--nv-copper-text)] hover:text-[var(--nv-line)] cursor-pointer whitespace-nowrap"
                  >
                    <Usb className="h-3.5 w-3.5" />
                    Conectar por USB primero
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {subTab === 'verify' && (
        <VerifyFilesPanel diagnostics={diagnostics} onCopyText={onCopyText} />
      )}

      {/* TAB 4: Scripts Windows en 3 columnas equilibradas */}
      {subTab === 'scripts' && (
        <div className="grid gap-6 lg:grid-cols-3 items-stretch">
          <section className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-copper)]/65 p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="text-[12px] text-[var(--nv-copper-text)] font-medium">
                Sin root · Reversible
              </div>
              <h3 className="text-[17px] font-semibold text-[var(--nv-ink)]">
                Perfil de limpieza para música
              </h3>
              <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
                Preselecciona {HIFI_MINIMAL_PACKAGE_PRESET_IDS.length} apps seguras innecesarias para un reproductor (Bixby, redes, Office, juegos, notas y navegador) para revisarlas antes de desinstalar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onApplyHiFiPreset(HIFI_MINIMAL_PACKAGE_PRESET_IDS);
                onNavigate('bloatware');
              }}
              className="nv-btn-primary w-full py-2.5 px-5 text-[14px] whitespace-nowrap"
            >
              Cargar perfil audio
            </button>
          </section>

          <section className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="text-[12px] text-[var(--nv-ink-secondary)] font-medium">
                Solo lectura
              </div>
              <h3 className="text-[17px] font-semibold text-[var(--nv-ink)]">
                Auditoría y respaldo pre-Root
              </h3>
              <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
                Guarda modelo, binario exacto del bootloader, Project Treble, batería, espacio y la lista completa de paquetes en un informe local antes de tocar el bootloader.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('auditoria-preroot-samsung.ps1', auditPs1)
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nv-copper)] bg-[var(--nv-elevated)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--nv-ink)] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[var(--nv-copper)]" />
                .ps1
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('auditoria-preroot-samsung.bat', auditBat)
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nv-border)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] transition cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[var(--nv-line)]" />
                .bat
              </button>
              <button
                type="button"
                onClick={() => onCopyText('Script auditoría .ps1', auditPs1)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] cursor-pointer whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar
              </button>
            </div>
          </section>

          <section className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="space-y-2">
                <div className="text-[12px] text-[var(--nv-ink-secondary)] font-medium">
                  Reversible
                </div>
                <h3 className="text-[17px] font-semibold text-[var(--nv-ink)]">
                  Preparación transporte Hi-Fi
                </h3>
                <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
                  Crea <code className="text-[var(--nv-line)]">Music/HiFi</code> en memoria interna o microSD, ajusta animaciones ágiles y limpia cachés temporales.
                </p>
              </div>
              <label className="flex items-center gap-2 text-[12.5px] text-[var(--nv-ink)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={keepAwakeOnCharge}
                  onChange={(e) => setKeepAwakeOnCharge(e.target.checked)}
                  className="h-4 w-4 accent-[var(--nv-accent)]"
                />
                <span>Pantalla activa al cargar</span>
              </label>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('preparar-hifi-samsung.ps1', hifiPs1)
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nv-copper)] bg-[var(--nv-elevated)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--nv-ink)] hover:brightness-110 transition cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[var(--nv-copper)]" />
                .ps1
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('preparar-hifi-samsung.bat', hifiBat)
                }
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--nv-border)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] transition cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5 text-[var(--nv-line)]" />
                .bat
              </button>
              <button
                type="button"
                onClick={() => onCopyText('Script Hi-Fi .ps1', hifiPs1)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-medium text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] cursor-pointer whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Modal de confirmación de reinicio a Download / Recovery */}
      {pendingReboot && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'var(--nv-overlay)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="reboot-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--nv-copper)] bg-[var(--nv-surface)] p-6 space-y-4">
            <h3
              id="reboot-modal-title"
              className="text-[18px] font-semibold text-[var(--nv-ink)]"
            >
              {pendingReboot === 'download'
                ? 'Reiniciar a Download Mode'
                : 'Reiniciar a Recovery'}
            </h3>
            <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
              {pendingReboot === 'download'
                ? 'El Samsung se reiniciará en la pantalla celeste de descarga (Odin). Para salir sin cambiar nada, mantén pulsado Encendido + Volumen abajo durante 7 segundos.'
                : 'El Samsung se reiniciará en el menú de recuperación. No elijas Wipe Data si no tienes respaldo.'}
            </p>
            {batteryLow && (
              <div className="flex items-start gap-2 rounded-lg border border-[var(--nv-accent)]/60 bg-[var(--nv-accent)]/10 p-3 text-[12.5px] text-[var(--nv-accent)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Reinicio bloqueado: la batería no llega al 60 % o no se pudo leer. Carga el teléfono y repite el diagnóstico.
                </span>
              </div>
            )}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingReboot(null)}
                className="rounded-full border border-[var(--nv-border)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={rebootBusy || batteryLow}
                onClick={handleConfirmReboot}
                className="nv-btn-primary px-5 py-2 text-[13.5px]"
              >
                {rebootBusy ? 'Reiniciando...' : 'Confirmar reinicio'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
