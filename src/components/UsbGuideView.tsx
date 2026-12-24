import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileCode2,
  RefreshCw,
  RotateCcw,
  Search,
  Usb,
} from 'lucide-react';
import { USB_DIAGNOSTIC_STEPS } from '../data/samsungCatalog';
import {
  probeRawUsbDevice,
  type RawUsbProbeResult,
} from '../services/adbClient';
import type {
  ActiveView,
  ConnectionState,
  DeviceProfile,
  WebUsbSupportInfo,
} from '../types';

interface UsbGuideViewProps {
  connectionState: ConnectionState;
  connectionError: string | null;
  deviceProfile: DeviceProfile | null;
  webUsbSupport: WebUsbSupportInfo;
  checkedSteps: string[];
  onToggleStep: (id: string) => void;
  onResetChecklist: () => void;
  onConnect: () => void;
  onRefreshDevice: () => void;
  onNavigate: (view: ActiveView) => void;
  onCopyText: (label: string, text: string) => void;
}

export function UsbGuideView({
  connectionState,
  connectionError,
  deviceProfile,
  webUsbSupport,
  checkedSteps,
  onToggleStep,
  onResetChecklist,
  onConnect,
  onRefreshDevice,
  onNavigate,
  onCopyText,
}: UsbGuideViewProps) {
  const [probeResult, setProbeResult] = useState<RawUsbProbeResult | null>(null);
  const [probing, setProbing] = useState(false);

  const handleProbeUsb = async () => {
    setProbing(true);
    try {
      const result = await probeRawUsbDevice();
      setProbeResult(result);
    } finally {
      setProbing(false);
    }
  };

  const isConnected = connectionState === 'connected' && deviceProfile !== null;
  const completedCount = checkedSteps.length;
  const totalSteps = USB_DIAGNOSTIC_STEPS.length;
  const progressPct = Math.round((completedCount / totalSteps) * 100);

  return (
    <div className="space-y-8">
      {/* Estado de conexión / perfil real */}
      <section className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)]">
        <div className="flex flex-col gap-4 border-b border-[var(--nv-border)] p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight text-[var(--nv-ink)]">
              {isConnected
                ? `${deviceProfile.manufacturer} ${deviceProfile.model}`
                : 'Diagnóstico USB y conexión Samsung'}
            </h1>
            <p className="mt-1 text-[14px] text-[var(--nv-ink-secondary)]">
              {isConnected
                ? `Conectado a las ${deviceProfile.connectedAt} · Serie ${deviceProfile.serial}`
                : 'Soluciona por qué el Explorador de Windows aparece vacío y decide si administrarás el equipo por WebUSB o con scripts locales.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isConnected ? (
              <>
                <button
                  type="button"
                  onClick={onRefreshDevice}
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Actualizar lectura
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('bloatware')}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors whitespace-nowrap shrink-0"
                >
                  Ir a limpiar bloatware
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('scripts')}
                  className="inline-flex items-center gap-2 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors whitespace-nowrap shrink-0"
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  Modo scripts Windows
                </button>
                <button
                  type="button"
                  disabled={
                    !webUsbSupport.supported ||
                    connectionState === 'connecting' ||
                    connectionState === 'awaiting_auth'
                  }
                  onClick={onConnect}
                  className="inline-flex items-center gap-2 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Usb className="h-3.5 w-3.5" />
                  {connectionState === 'awaiting_auth'
                    ? 'Autoriza en el Samsung...'
                    : connectionState === 'connecting'
                      ? 'Abriendo selector USB...'
                      : 'Conectar por WebUSB'}
                </button>
              </>
            )}
          </div>
        </div>

        {isConnected ? (
          <div className="grid grid-cols-1 divide-y divide-[var(--nv-border)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
            <div className="p-5 sm:border-r sm:border-b lg:border-b-0 border-[var(--nv-border)]">
              <div className="text-[12px] text-[var(--nv-ink-secondary)]">Sistema operativo</div>
              <div className="mt-1.5 font-mono text-[18px] font-medium tabular-nums text-[var(--nv-ink)]">
                Android {deviceProfile.androidVersion}
              </div>
              <div className="mt-1 text-[12.5px] text-[var(--nv-ink-secondary)]">
                {deviceProfile.oneUiVersion
                  ? `One UI ${deviceProfile.oneUiVersion} · API ${deviceProfile.sdkLevel}`
                  : `API ${deviceProfile.sdkLevel} · Parche ${deviceProfile.securityPatch}`}
              </div>
            </div>

            <div className="p-5 sm:border-b lg:border-b-0 lg:border-r border-[var(--nv-border)]">
              <div className="text-[12px] text-[var(--nv-ink-secondary)]">Batería</div>
              <div className="mt-1.5 font-mono text-[18px] font-medium tabular-nums text-[var(--nv-ink)]">
                {deviceProfile.batteryLevel !== null
                  ? `${deviceProfile.batteryLevel}%`
                  : 'No disponible'}
              </div>
              <div className="mt-1 text-[12.5px] text-[var(--nv-ink-secondary)]">
                {deviceProfile.batteryStatus}
                {deviceProfile.batteryTempC !== null
                  ? ` · ${deviceProfile.batteryTempC} °C`
                  : ''}
              </div>
            </div>

            <div className="p-5 sm:border-r border-[var(--nv-border)]">
              <div className="text-[12px] text-[var(--nv-ink-secondary)]">Almacenamiento (/data)</div>
              <div className="mt-1.5 font-mono text-[18px] font-medium tabular-nums text-[var(--nv-ink)]">
                {deviceProfile.storageFreeGb !== null
                  ? `${deviceProfile.storageFreeGb} GB libres`
                  : 'No disponible'}
              </div>
              <div className="mt-1 text-[12.5px] text-[var(--nv-ink-secondary)]">
                {deviceProfile.storageTotalGb !== null &&
                deviceProfile.storageUsedGb !== null
                  ? `${deviceProfile.storageUsedGb} GB usados de ${deviceProfile.storageTotalGb} GB`
                  : 'Lectura no reportada'}
              </div>
            </div>

            <div className="p-5">
              <div className="text-[12px] text-[var(--nv-ink-secondary)]">Memoria RAM</div>
              <div className="mt-1.5 font-mono text-[18px] font-medium tabular-nums text-[var(--nv-ink)]">
                {deviceProfile.ramTotalMb !== null
                  ? `${(deviceProfile.ramTotalMb / 1024).toFixed(1)} GB`
                  : 'No disponible'}
              </div>
              <div className="mt-1 text-[12.5px] text-[var(--nv-ink-secondary)]">
                {deviceProfile.ramAvailableMb !== null
                  ? `${deviceProfile.ramAvailableMb} MB disponibles`
                  : 'Código: ' + (deviceProfile.deviceCode || 'Samsung')}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="border border-[var(--nv-border)] bg-[var(--nv-bg)] rounded-md p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-medium text-[var(--nv-ink)]">
                    1. WebUSB directo desde el navegador
                  </span>
                  <span
                    className={`text-[12px] font-medium ${
                      webUsbSupport.supported
                        ? 'text-[var(--nv-ok)]'
                        : 'text-[var(--nv-copper)]'
                    }`}
                  >
                    {webUsbSupport.supported ? 'Disponible' : 'Restringido aquí'}
                  </span>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--nv-ink-secondary)]">
                  {webUsbSupport.supported
                    ? 'Tu navegador permite conectar el Samsung por cable USB sin instalar nada en Windows. Al pulsar «Conectar por WebUSB» acepta la ventana del teléfono.'
                    : webUsbSupport.reason}
                </p>
              </div>

              <div className="border border-[var(--nv-border)] bg-[var(--nv-bg)] rounded-md p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-medium text-[var(--nv-ink)]">
                    2. Scripts locales para Windows (.ps1 / .bat)
                  </span>
                  <span className="text-[12px] font-medium text-[var(--nv-ok)]">
                    Siempre disponible
                  </span>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--nv-ink-secondary)]">
                  Arma tu selección de bloatware y ajustes de rendimiento aquí mismo y descarga dos archivos: uno de limpieza con respaldo automático y otro de restauración total.
                </p>
              </div>
            </div>

            {connectionState === 'awaiting_auth' && (
              <div className="flex items-start gap-3 rounded-md border border-[var(--nv-copper)]/40 bg-[var(--nv-copper)]/10 p-4 text-[13px] text-[var(--nv-copper-text)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-copper)]" />
                <span>
                  Mira la pantalla de tu Samsung: marca{' '}
                  <strong>Permitir siempre desde esta computadora</strong> y pulsa{' '}
                  <strong>Aceptar</strong> en el aviso de Depuración por USB.
                </span>
              </div>
            )}

            {connectionError && (
              <div className="space-y-3 rounded-md border border-[var(--nv-accent)]/40 bg-[var(--nv-accent)]/10 p-4 text-[13px] text-[var(--nv-accent)]">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-accent)]" />
                  <div className="space-y-2 flex-1">
                    <p>{connectionError}</p>
                    <p className="text-[12.5px] text-[var(--nv-ink)]/80">
                      Si la ventana del navegador salió vacía, puedes comprobar en un segundo si tu PC ve el cable del Samsung aunque todavía no tenga ADB activo:
                    </p>
                    {webUsbSupport.supported && (
                      <button
                        type="button"
                        disabled={probing}
                        onClick={handleProbeUsb}
                        className="inline-flex items-center gap-2 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-surface)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] transition-colors disabled:opacity-50 whitespace-nowrap"
                      >
                        <Search className="h-3.5 w-3.5" />
                        {probing
                          ? 'Escaneando USB...'
                          : 'Probar detección USB sin filtro ADB'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {probeResult && (
              <div
                className={`rounded-md border p-4 text-[13px] space-y-1 ${
                  probeResult.hasAdbInterface
                    ? 'border-[var(--nv-ok)]/40 bg-[var(--nv-ok)]/10 text-[var(--nv-ok)]'
                    : 'border-[var(--nv-copper)]/40 bg-[var(--nv-copper)]/10 text-[var(--nv-copper-text)]'
                }`}
              >
                <div className="font-medium">
                  Resultado del escaneo USB: {probeResult.label}
                  {probeResult.vendorHex ? ` (${probeResult.vendorHex})` : ''}
                </div>
                <p className="text-[12.5px] leading-relaxed opacity-90">
                  {probeResult.detail}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Guía paso a paso Explorador vacío */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-[18px] font-semibold text-[var(--nv-ink)]">
              ¿Windows muestra el Samsung vacío? Revisa estos 6 pasos
            </h2>
            <p className="mt-1 text-[13.5px] text-[var(--nv-ink-secondary)]">
              Tu progreso se guarda localmente en este navegador.
            </p>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <span className="font-mono text-[12.5px] tabular-nums text-[var(--nv-ink-secondary)]">
              {completedCount}/{totalSteps} completados ({progressPct}%)
            </span>
            {completedCount > 0 && (
              <button
                type="button"
                onClick={onResetChecklist}
                className="inline-flex items-center gap-1.5 text-[12.5px] text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] transition-colors whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reiniciar lista
              </button>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] divide-y divide-[var(--nv-border)]">
          {USB_DIAGNOSTIC_STEPS.map((step, index) => {
            const done = checkedSteps.includes(step.id);
            return (
              <div
                key={step.id}
                className={`p-5 transition-colors ${
                  done ? 'bg-[var(--nv-bg)]' : 'hover:bg-[var(--nv-surface)]'
                }`}
              >
                <div className="flex items-start gap-4">
                  <button
                    type="button"
                    onClick={() => onToggleStep(step.id)}
                    aria-pressed={done}
                    aria-label={
                      done
                        ? `Marcar paso ${index + 1} como pendiente`
                        : `Marcar paso ${index + 1} como completado`
                    }
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                      done
                        ? 'border-[var(--nv-ok)] bg-[var(--nv-ok)] text-[var(--nv-bg)]'
                        : 'border-[var(--nv-line-soft)] bg-[var(--nv-bg)] text-transparent hover:border-[var(--nv-line)]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleStep(step.id)}
                        className={`text-left text-[14.5px] font-semibold transition-colors ${
                          done
                            ? 'text-[var(--nv-ink-secondary)] line-through'
                            : 'text-[var(--nv-ink)] hover:text-[var(--nv-line)]'
                        }`}
                      >
                        {index + 1}. {step.title}
                      </button>
                      <span className="text-[12px] text-[var(--nv-ink-secondary)]">
                        {step.problemSolved}
                      </span>
                    </div>

                    <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)] max-w-[78ch]">
                      {step.instructions}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-[12.5px] text-[var(--nv-ink-secondary)]">
                      <span>Consejo: {step.tip}</span>
                      {step.commandOrPath && (
                        <button
                          type="button"
                          onClick={() =>
                            onCopyText('Comando de Windows', step.commandOrPath!)
                          }
                          className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--nv-line)] hover:text-[var(--nv-line)]"
                        >
                          <Copy className="h-3 w-3" />
                          {step.commandOrPath}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
