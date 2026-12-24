import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  SdDiagnosticsResult,
  StorageFolderStat,
  StorageScanResult,
} from '../types';

export interface StorageMoveProgress {
  folderId: string;
  label: string;
  moved: number;
  total: number;
  failed: number;
  currentName: string;
}

interface StorageWhatsAppViewProps {
  isConnected: boolean;
  scanning: boolean;
  diagnosingSd: boolean;
  busyAction: string | null;
  scanResult: StorageScanResult | null;
  sdDiagnostics: SdDiagnosticsResult | null;
  moveProgress: StorageMoveProgress | null;
  moveError: string | null;
  onScan: () => void;
  onDiagnoseSd: () => void;
  onEmptyFolder: (folder: StorageFolderStat) => void;
  onMoveFolderToSd: (folder: StorageFolderStat) => void;
  onCancelMove: () => void;
  onClearMoveError: () => void;
  onDeleteSelectedFiles: (paths: string[]) => void;
}

function formatSize(mb: number): string {
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
}

export function StorageWhatsAppView({
  isConnected,
  scanning,
  diagnosingSd,
  busyAction,
  scanResult,
  sdDiagnostics,
  moveProgress,
  moveError,
  onScan,
  onDiagnoseSd,
  onEmptyFolder,
  onMoveFolderToSd,
  onCancelMove,
  onClearMoveError,
  onDeleteSelectedFiles,
}: StorageWhatsAppViewProps) {
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [confirmFolder, setConfirmFolder] = useState<{
    folder: StorageFolderStat;
    action: 'empty' | 'move';
  } | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedTotalMb = useMemo(() => {
    if (!scanResult) return 0;
    const set = new Set(selectedPaths);
    return scanResult.largestFiles
      .filter((f) => set.has(f.path))
      .reduce((acc, f) => acc + f.sizeMb, 0);
  }, [scanResult, selectedPaths]);

  const toggleFile = (path: string) => {
    setSelectedPaths((prev) =>
      prev.includes(path) ? prev.filter((p) => p !== path) : [...prev, path],
    );
  };

  const handleConfirmDeleteSelected = () => {
    setConfirmDelete(false);
    if (selectedPaths.length === 0) return;
    onDeleteSelectedFiles(selectedPaths);
    setSelectedPaths([]);
  };

  const sdWarning =
    scanResult?.sdVolume &&
    scanResult.sdVolume.totalGb > 0 &&
    scanResult.sdVolume.freeGb / scanResult.sdVolume.totalGb < 0.2;

  const phoneCritical =
    scanResult?.phoneVolume && scanResult.phoneVolume.freeGb < 2.5;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--nv-ink)]">
            WhatsApp, descargas y tarjeta microSD
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--nv-ink-secondary)]">
            Detecta qué carpetas de WhatsApp y videos pesados llenan tu memoria interna. Nunca toca tus chats (<code className="text-[var(--nv-ink)]">Databases</code>) ni copias de seguridad.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            disabled={!isConnected || diagnosingSd || scanning || busyAction !== null}
            onClick={onDiagnoseSd}
            className="inline-flex items-center gap-2 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-3.5 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Activity className={`h-3.5 w-3.5 ${diagnosingSd ? 'animate-pulse text-[var(--nv-line)]' : ''}`} />
            {diagnosingSd ? 'Probando microSD...' : 'Diagnosticar microSD'}
          </button>
          <button
            type="button"
            disabled={!isConnected || scanning || diagnosingSd || busyAction !== null}
            onClick={onScan}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning
              ? 'Escaneando carpetas...'
              : isConnected
                ? scanResult
                  ? 'Volver a escanear'
                  : 'Escanear WhatsApp y SD'
                : 'Conecta el Samsung para escanear'}
          </button>
        </div>
      </div>

      {/* Volúmenes Phone y Card */}
      {scanResult && (scanResult.phoneVolume || scanResult.sdVolume) && (
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {[scanResult.phoneVolume, scanResult.sdVolume]
            .filter(Boolean)
            .map((vol) => {
              if (!vol) return null;
              const pct =
                vol.totalGb > 0
                  ? Math.min(100, Math.round((vol.usedGb / vol.totalGb) * 100))
                  : 0;
              const isDanger = pct >= 85 || vol.freeGb < 2;
              return (
                <div
                  key={vol.path}
                  className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--nv-ink)]">
                      <HardDrive className="h-4 w-4 text-[var(--nv-line)]" />
                      {vol.label}
                    </div>
                    <span
                      className={`font-mono text-[12px] font-medium tabular-nums ${
                        isDanger ? 'text-[var(--nv-accent)]' : 'text-[var(--nv-ok)]'
                      }`}
                    >
                      {vol.freeGb} GB libres
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded bg-[var(--nv-bg)] border border-[var(--nv-border)]">
                    <div
                      className={`h-full transition-all ${
                        isDanger ? 'bg-[var(--nv-accent)]' : 'bg-[var(--nv-accent)]'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[12.5px] text-[var(--nv-ink-secondary)] tabular-nums">
                    <span>
                      {vol.usedGb} GB usados de {vol.totalGb} GB ({pct}%)
                    </span>
                    <code className="text-[11.5px] text-[var(--nv-ink-secondary)]">{vol.path}</code>
                  </div>
                </div>
              );
            })}
        </section>
      )}

      {/* Diagnóstico real de microSD y modo USB/MTP */}
      {sdDiagnostics && (
        <section
          className={`rounded-lg border bg-[var(--nv-surface)] p-5 space-y-4 ${
            sdDiagnostics.verdict === 'critical' || sdDiagnostics.verdict === 'missing'
              ? 'border-[var(--nv-accent)]/40'
              : sdDiagnostics.verdict === 'warning'
                ? 'border-[var(--nv-copper)]/40'
                : 'border-[var(--nv-ok)]/35'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              {sdDiagnostics.verdict === 'healthy' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-ok)]" />
              ) : (
                <AlertTriangle
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    sdDiagnostics.verdict === 'warning'
                      ? 'text-[var(--nv-copper)]'
                      : 'text-[var(--nv-accent)]'
                  }`}
                />
              )}
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--nv-ink)]">
                  Diagnóstico de tarjeta microSD y modo USB
                </h2>
                <p className="mt-0.5 text-[13px] text-[var(--nv-ink-secondary)]">
                  {sdDiagnostics.summary}
                </p>
              </div>
            </div>
            <span className="font-mono text-[11.5px] text-[var(--nv-ink-secondary)]">
              {sdDiagnostics.checkedAt}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3.5 py-2.5">
              <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">Montaje / formato</div>
              <div
                className={`mt-1 font-mono text-[13px] font-medium ${
                  sdDiagnostics.mountMode === 'ro'
                    ? 'text-[var(--nv-accent)]'
                    : sdDiagnostics.mountMode === 'rw'
                      ? 'text-[var(--nv-ok)]'
                      : 'text-[var(--nv-ink)]'
                }`}
              >
                {sdDiagnostics.mountMode === 'rw'
                  ? 'Lectura/escritura (rw)'
                  : sdDiagnostics.mountMode === 'ro'
                    ? 'Solo lectura (ro)'
                    : 'No determinado'}
              </div>
              <div className="mt-0.5 font-mono text-[11.5px] text-[var(--nv-ink-secondary)]">
                {sdDiagnostics.fsType || 'fs desconocido'}
              </div>
            </div>

            <div className="rounded border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3.5 py-2.5">
              <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">Escritura / lectura 1 MB</div>
              <div
                className={`mt-1 font-mono text-[13px] font-medium ${
                  sdDiagnostics.writeOk && sdDiagnostics.readVerifyOk && sdDiagnostics.deleteOk
                    ? 'text-[var(--nv-ok)]'
                    : 'text-[var(--nv-accent)]'
                }`}
              >
                {sdDiagnostics.writeOk ? 'OK' : 'Fallo'} /{' '}
                {sdDiagnostics.readVerifyOk ? 'OK' : 'Fallo'} /{' '}
                {sdDiagnostics.deleteOk ? 'Borra' : 'No borra'}
              </div>
              <div className="mt-0.5 font-mono text-[11.5px] text-[var(--nv-ink-secondary)] tabular-nums">
                {sdDiagnostics.writeSpeedMbPs !== null
                  ? `~${sdDiagnostics.writeSpeedMbPs} MB/s escr.`
                  : 'Sin velocidad medida'}
              </div>
            </div>

            <div className="rounded border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3.5 py-2.5">
              <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">Modo USB en Windows</div>
              <div
                className={`mt-1 font-mono text-[13px] font-medium ${
                  sdDiagnostics.mtpEnabled === false
                    ? 'text-[var(--nv-copper)]'
                    : sdDiagnostics.mtpEnabled
                      ? 'text-[var(--nv-ok)]'
                      : 'text-[var(--nv-ink)]'
                }`}
              >
                {sdDiagnostics.mtpEnabled === true
                  ? 'MTP activo'
                  : sdDiagnostics.mtpEnabled === false
                    ? 'Sin MTP (por eso vacío)'
                    : 'Desconocido'}
              </div>
              <div className="mt-0.5 font-mono text-[11.5px] text-[var(--nv-ink-secondary)] truncate">
                {sdDiagnostics.usbState || 'sys.usb.state n/d'}
              </div>
            </div>

            <div className="rounded border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3.5 py-2.5">
              <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">Respaldos previos en SD</div>
              <div className="mt-1 font-mono text-[13px] font-medium text-[var(--nv-ink)] tabular-nums">
                {sdDiagnostics.leftoverBackups.length === 0
                  ? 'Ninguno'
                  : `${sdDiagnostics.leftoverBackups.length} carpeta(s)`}
              </div>
              <div className="mt-0.5 font-mono text-[11.5px] text-[var(--nv-ink-secondary)] truncate">
                {sdDiagnostics.leftoverBackups
                  .map((b) => `${b.name} (${formatSize(b.sizeMb)})`)
                  .join(', ') || 'Sin copias parciales'}
              </div>
            </div>
          </div>

          {sdDiagnostics.errorDetail && (
            <div className="rounded border border-[var(--nv-accent)]/35 bg-[var(--nv-bg)] px-3.5 py-2.5 font-mono text-[12px] text-[var(--nv-accent)] break-all">
              {sdDiagnostics.errorDetail}
            </div>
          )}

          {sdDiagnostics.kernelIssues.length > 0 && (
            <div className="space-y-1">
              <div className="text-[12px] font-medium text-[var(--nv-copper-text)]">
                Alertas recientes de almacenamiento en Android:
              </div>
              <div className="rounded border border-[var(--nv-copper)]/35 bg-[var(--nv-bg)] px-3.5 py-2 font-mono text-[11.5px] text-[var(--nv-copper-text)]/90 space-y-1 break-all">
                {sdDiagnostics.kernelIssues.map((line, idx) => (
                  <div key={idx}>{line}</div>
                ))}
              </div>
            </div>
          )}

          {sdDiagnostics.mtpEnabled === false && (
            <p className="text-[12.5px] text-[var(--nv-copper-text)]">
              Tu celular no tiene activo el modo <strong>MTP</strong> en este momento, por eso el Explorador de Windows aparece vacío. Desbloquea la pantalla, desliza la notificación USB y elige <strong>Transferencia de archivos / Android Auto</strong>.
            </p>
          )}
        </section>
      )}

      {/* Alertas reales de espacio */}
      {phoneCritical && (
        <div className="flex items-start gap-3 rounded-md border border-[var(--nv-accent)]/40 bg-[var(--nv-accent)]/10 p-4 text-[13px] text-[var(--nv-accent)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-accent)]" />
          <span>
            Tu memoria interna (<strong>Phone</strong>) tiene menos de 2,5 GB libres. Vacía primero <em>WhatsApp Videos enviados</em> o mueve videos pesados hacia la tarjeta microSD.
          </span>
        </div>
      )}

      {sdWarning && (
        <div className="flex items-start gap-3 rounded-md border border-[var(--nv-copper)]/40 bg-[var(--nv-copper)]/10 p-4 text-[13px] text-[var(--nv-copper-text)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-copper)]" />
          <span>
            Tu tarjeta microSD (<strong>Card</strong>) también está por llenarse (menos del 20% libre). Revisa los archivos más pesados o pasa una copia a tu laptop.
          </span>
        </div>
      )}

      {moveProgress && (
        <div className="rounded-lg border border-[var(--nv-accent)]/40 bg-[var(--nv-surface)] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[14px] font-semibold text-[var(--nv-ink)]">
                Moviendo «{moveProgress.label}» a la tarjeta microSD…
              </div>
              <div className="mt-0.5 font-mono text-[12px] text-[var(--nv-ink-secondary)] tabular-nums">
                {moveProgress.moved} de {moveProgress.total} movidos y verificados
                {moveProgress.failed > 0 ? ` · ${moveProgress.failed} con error` : ''}
                {moveProgress.currentName ? ` · ${moveProgress.currentName}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={onCancelMove}
              className="rounded border border-[var(--nv-copper)]/50 px-3 py-1.5 text-[12px] font-medium text-[var(--nv-copper-text)] hover:bg-[var(--nv-copper)]/15 whitespace-nowrap shrink-0"
            >
              Detener
            </button>
          </div>
          <div className="h-2 w-full overflow-hidden rounded bg-[var(--nv-bg)] border border-[var(--nv-border)]">
            <div
              className="h-full bg-[var(--nv-accent)] transition-all"
              style={{
                width: `${
                  moveProgress.total > 0
                    ? Math.min(
                        100,
                        Math.round(
                          ((moveProgress.moved + moveProgress.failed) /
                            moveProgress.total) *
                            100,
                        ),
                      )
                    : 0
                }%`,
              }}
            />
          </div>
          <div className="text-[12px] text-[var(--nv-ink-secondary)]">
            Mantén la pantalla del Samsung encendida y desbloqueada. Si detienes, los archivos ya verificados quedan en la SD y puedes reanudar luego.
          </div>
        </div>
      )}

      {moveError && (
        <div className="flex items-start justify-between gap-3 rounded-md border border-[var(--nv-accent)]/40 bg-[var(--nv-accent)]/10 p-4 text-[13px] text-[var(--nv-accent)]">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-accent)]" />
            <div className="min-w-0">
              <div className="font-medium">No se completó la copia a la tarjeta SD</div>
              <div className="mt-1 font-mono text-[12px] break-all text-[var(--nv-accent)]/90">
                {moveError}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClearMoveError}
            className="rounded border border-[var(--nv-accent)]/40 px-2.5 py-1 text-[11.5px] font-medium text-[var(--nv-accent)] hover:bg-[var(--nv-accent)]/20 whitespace-nowrap shrink-0"
          >
            Ocultar
          </button>
        </div>
      )}

      {/* Tabla de carpetas */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-[18px] font-semibold text-[var(--nv-ink)]">
            Carpetas detectadas
          </h2>
          {scanResult && (
            <span className="font-mono text-[12px] text-[var(--nv-ink-secondary)]">
              Escaneado a las {scanResult.scannedAt}
              {scanResult.whatsappBasePath
                ? ` · ${scanResult.whatsappBasePath}`
                : ' · WhatsApp no encontrado'}
            </span>
          )}
        </div>

        <div className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-x-auto">
          {!scanResult ? (
            <div className="px-6 py-12 text-center text-[13.5px] text-[var(--nv-ink-secondary)]">
              {isConnected
                ? 'Pulsa «Escanear WhatsApp y SD» arriba para medir el peso real de cada carpeta.'
                : 'Conecta tu Samsung para ver cuánto ocupa cada carpeta de WhatsApp, Descargas y Cámara.'}
            </div>
          ) : scanResult.folders.length === 0 ? (
            <div className="px-6 py-12 text-center text-[13.5px] text-[var(--nv-ink-secondary)]">
              No se encontraron carpetas multimedia accesibles en este dispositivo.
            </div>
          ) : (
            <table className="w-full min-w-[700px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--nv-border)] bg-[var(--nv-elevated)]/70 text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                  <th className="px-4 py-2.5">Carpeta</th>
                  <th className="px-3 py-2.5 text-right">Peso</th>
                  <th className="px-3 py-2.5 text-right">Archivos</th>
                  <th className="px-4 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nv-border)]">
                {scanResult.folders.map((folder) => (
                  <tr key={folder.id} className="hover:bg-[var(--nv-surface)]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 font-medium text-[var(--nv-ink)]">
                        <FolderOpen className="h-3.5 w-3.5 text-[var(--nv-ink-secondary)] shrink-0" />
                        <span>{folder.label}</span>
                        {folder.safeToEmpty && (
                          <span className="text-[11.5px] font-normal text-[var(--nv-ok)]">
                            seguro vaciar
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[12px] text-[var(--nv-ink-secondary)]">
                        {folder.note}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[13px] tabular-nums text-[var(--nv-ink)] whitespace-nowrap">
                      {formatSize(folder.sizeMb)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {folder.fileCount}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {scanResult.sdCardPath && folder.fileCount > 0 && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              setConfirmFolder({ folder, action: 'move' })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-2.5 py-1 text-[12px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] disabled:opacity-40"
                          >
                            <ArrowRight className="h-3 w-3" />
                            {busyAction === folder.id ? 'Procesando...' : 'Mover a SD'}
                          </button>
                        )}
                        {folder.fileCount > 0 && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() =>
                              setConfirmFolder({ folder, action: 'empty' })
                            }
                            className="inline-flex items-center gap-1 rounded border border-[var(--nv-line-soft)] px-2.5 py-1 text-[12px] font-medium text-[var(--nv-ink-secondary)] hover:border-[var(--nv-accent)] hover:text-[var(--nv-accent)] disabled:opacity-40"
                          >
                            <Trash2 className="h-3 w-3" />
                            Vaciar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Archivos más pesados */}
      {scanResult && scanResult.largestFiles.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-semibold text-[var(--nv-ink)]">
                Archivos más pesados (&gt; 2 MB)
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--nv-ink-secondary)]">
                Marca solo los videos o descargas que ya no necesites para liberar espacio de forma ordenada.
              </p>
            </div>
            {selectedPaths.length > 0 && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-2 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[12.5px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors disabled:opacity-45 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Borrar {selectedPaths.length} ({formatSize(selectedTotalMb)})
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--nv-border)] bg-[var(--nv-elevated)]/70 text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                  <th className="w-11 px-4 py-2.5">
                    <span className="sr-only">Seleccionar</span>
                  </th>
                  <th className="px-3 py-2.5">Archivo</th>
                  <th className="px-3 py-2.5">Ubicación</th>
                  <th className="px-4 py-2.5 text-right">Peso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nv-border)]">
                {scanResult.largestFiles.map((file) => {
                  const checked = selectedPaths.includes(file.path);
                  return (
                    <tr
                      key={file.path}
                      onClick={() => toggleFile(file.path)}
                      className="cursor-pointer hover:bg-[var(--nv-surface)]"
                    >
                      <td
                        className="px-4 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFile(file.path)}
                          aria-label={`Seleccionar ${file.name}`}
                          className="h-4 w-4 rounded border-[var(--nv-line-soft)] bg-[var(--nv-bg)] accent-[var(--nv-accent)]"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[12px] text-[var(--nv-ink)] break-all">
                        {file.name}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        {file.folderLabel}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-ink)] whitespace-nowrap">
                        {formatSize(file.sizeMb)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Guía permanente en WhatsApp (menús en francés) */}
      <section className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-6 space-y-3">
        <h2 className="text-[16px] font-semibold text-[var(--nv-ink)]">
          Cómo evitar que WhatsApp vuelva a llenar el celular
        </h2>
        <p className="text-[13.5px] text-[var(--nv-ink-secondary)]">
          Sin acceso root, Android no permite redirigir WhatsApp directamente a la tarjeta SD de forma permanente. La solución real combina estos dos ajustes en tu Samsung (menú en francés):
        </p>
        <ol className="space-y-2 text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)] list-decimal list-inside">
          <li>
            <strong className="text-[var(--nv-ink)]">Desactiva descargas automáticas</strong>: abre WhatsApp → <strong className="text-[var(--nv-ink)]">Paramètres → Stockage et données → Téléchargement automatique</strong> y desmarca <em>Vidéos</em> y <em>Photos</em> en datos móviles y Wi-Fi (así solo se guarda lo que tú decides abrir).
          </li>
          <li>
            <strong className="text-[var(--nv-ink)]">Limpieza interna mensual</strong>: en <strong className="text-[var(--nv-ink)]">Stockage et données → Gérer le stockage</strong>, WhatsApp agrupa solo los archivos <em>Transférés plusieurs fois</em> y <em>Plus de 5 Mo</em> para borrar memes y videos repetidos en dos toques.
          </li>
          <li>
            <strong className="text-[var(--nv-ink)]">Cuando se llene la SD</strong>: vuelve a conectar el cable aquí y usa <strong>Escanear WhatsApp y SD</strong> o copia <code className="text-[var(--nv-ink)]">Respaldo-WhatsApp</code> desde <code className="text-[var(--nv-ink)]">Card</code> hacia tu laptop.
          </li>
        </ol>
      </section>

      {/* Confirmación de borrado de archivos */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-files-title"
        >
          <div
            className="fixed inset-0 bg-[var(--nv-overlay)]"
            onClick={() => setConfirmDelete(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-6 space-y-4">
            <h3
              id="delete-files-title"
              className="text-[16px] font-semibold text-[var(--nv-ink)]"
            >
              ¿Borrar {selectedPaths.length} archivo(s) del teléfono?
            </h3>
            <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
              Se eliminarán {formatSize(selectedTotalMb)} de forma permanente. No pasan por la papelera y Albor no puede recuperarlos.
            </p>
            <ul className="max-h-48 overflow-y-auto rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] p-3 font-mono text-[12px] text-[var(--nv-ink)] space-y-1">
              {selectedPaths.map((path) => (
                <li key={path} className="break-all">
                  {path}
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-md border border-[var(--nv-line-soft)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSelected}
                className="rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)]"
              >
                Sí, borrar para siempre
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmación de carpeta */}
      {confirmFolder && (() => {
        const isMove = confirmFolder.action === 'move';
        const targetLabel =
          confirmFolder.folder.id === 'camera'
            ? 'Card/Respaldo-Camara'
            : confirmFolder.folder.id === 'downloads'
              ? 'Card/Respaldo-Descargas'
              : `Card/Respaldo-WhatsApp/${confirmFolder.folder.id}`;
        const sdFreeMb = scanResult?.sdVolume
          ? scanResult.sdVolume.freeGb * 1024
          : null;
        const notEnoughSpace =
          isMove &&
          sdFreeMb !== null &&
          confirmFolder.folder.sizeMb + 200 > sdFreeMb;
        const veryLargeMove = isMove && confirmFolder.folder.sizeMb > 2048;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
          >
            <div
              className="fixed inset-0 bg-[var(--nv-overlay)]"
              onClick={() => setConfirmFolder(null)}
              aria-hidden="true"
            />
            <div className="relative z-10 w-full max-w-lg rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-6 space-y-4">
              <h3 className="text-[16px] font-semibold text-[var(--nv-ink)]">
                {isMove
                  ? `¿Mover «${confirmFolder.folder.label}» a la tarjeta SD?`
                  : `¿Vaciar «${confirmFolder.folder.label}»?`}
              </h3>
              <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
                {isMove
                  ? `Se copiarán ${confirmFolder.folder.fileCount} archivo(s) (${formatSize(confirmFolder.folder.sizeMb)}) a ${targetLabel} y luego se borrarán del teléfono.`
                  : `Se eliminarán ${confirmFolder.folder.fileCount} archivo(s) (${formatSize(confirmFolder.folder.sizeMb)}) directamente de esta carpeta. Tus chats y bases de datos no se tocan.`}
              </p>

              {notEnoughSpace && scanResult?.sdVolume && (
                <div className="flex items-start gap-2.5 rounded-md border border-[var(--nv-accent)]/40 bg-[var(--nv-accent)]/10 p-3 text-[12.5px] text-[var(--nv-accent)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-accent)]" />
                  <span>
                    No cabe en tu microSD: la carpeta pesa{' '}
                    <strong>{formatSize(confirmFolder.folder.sizeMb)}</strong> y{' '}
                    <strong>Card</strong> solo tiene{' '}
                    <strong>{scanResult.sdVolume.freeGb} GB libres</strong>.
                    Muévela por partes a tu PC desde el Explorador de Windows o
                    respalda primero en Google Fotos.
                  </span>
                </div>
              )}

              {!notEnoughSpace && veryLargeMove && (
                <div className="flex items-start gap-2.5 rounded-md border border-[var(--nv-copper)]/40 bg-[var(--nv-copper)]/10 p-3 text-[12.5px] text-[var(--nv-copper-text)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-copper)]" />
                  <span>
                    Esta carpeta supera los 2 GB ({confirmFolder.folder.fileCount}{' '}
                    archivos). Se moverá en lotes pequeños verificando cada
                    archivo antes de borrarlo del teléfono. Mantén la pantalla
                    encendida; puedes pulsar <strong>Detener</strong> en
                    cualquier momento y reanudar después.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmFolder(null)}
                  className="rounded-md border border-[var(--nv-line-soft)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)]"
                >
                  {notEnoughSpace ? 'Entendido' : 'Cancelar'}
                </button>
                <button
                  type="button"
                  disabled={notEnoughSpace}
                  onClick={() => {
                    const target = confirmFolder;
                    setConfirmFolder(null);
                    if (target.action === 'move') {
                      onMoveFolderToSd(target.folder);
                    } else {
                      onEmptyFolder(target.folder);
                    }
                  }}
                  className={`rounded-md px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] disabled:opacity-40 disabled:cursor-not-allowed ${
                    isMove
                      ? 'bg-[var(--nv-accent)] hover:bg-[var(--nv-accent-shadow)]'
                      : 'bg-[var(--nv-accent)] hover:bg-[var(--nv-accent-shadow)]'
                  }`}
                >
                  {isMove ? 'Sí, mover a Card' : 'Sí, vaciar carpeta'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
