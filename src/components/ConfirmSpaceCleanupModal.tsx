import { AlertTriangle, X } from 'lucide-react';
import type { PendingSpaceCleanup } from '../types';

interface ConfirmSpaceCleanupModalProps {
  pending: PendingSpaceCleanup | null;
  running: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 10) return `${mb.toFixed(0)} MB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} KB`;
}

export function ConfirmSpaceCleanupModal({
  pending,
  running,
  onCancel,
  onConfirm,
}: ConfirmSpaceCleanupModalProps) {
  if (!pending) return null;

  const isClearData = pending.kind === 'clear_data';
  const command = isClearData
    ? `pm clear --user 0 ${pending.pkg.id}`
    : `pm uninstall --user 0 ${pending.pkg.id}`;
  const reclaimableBytes = pending.dataBytes + pending.cacheBytes;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="space-cleanup-title"
    >
      <div
        className="fixed inset-0 bg-[var(--nv-overlay)]"
        onClick={running ? undefined : onCancel}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-xl rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)]">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--nv-border)] px-6 py-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--nv-copper)]" />
            <div>
              <h2
                id="space-cleanup-title"
                className="text-[16px] font-semibold text-[var(--nv-ink)]"
              >
                {isClearData
                  ? `Borrar datos y caché de ${pending.pkg.name}`
                  : `Desinstalar y liberar datos de ${pending.pkg.name}`}
              </h2>
              <p className="mt-1 text-[13px] text-[var(--nv-ink-secondary)]">
                {isClearData
                  ? 'Libera los datos locales y la caché sin desinstalar la app. No borra tus cuentas ni tus archivos guardados en la nube (por ejemplo, OneDrive, Facebook o YouTube).'
                  : 'Quita la app para tu usuario actual y además elimina sus datos locales, caché y actualizaciones para recuperar espacio real. Podrás restaurarla luego con install-existing.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onCancel}
            aria-label="Cerrar ventana"
            className="rounded p-1.5 text-[var(--nv-ink-secondary)] hover:bg-[var(--nv-elevated)] hover:text-[var(--nv-ink)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-4 space-y-4">
          <div className="grid grid-cols-3 divide-x divide-[var(--nv-border)] rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] text-center">
            <div className="p-3">
              <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">Datos locales</div>
              <div className="mt-1 font-mono text-[14px] font-medium tabular-nums text-[var(--nv-ink)]">
                {formatBytes(pending.dataBytes)}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">Caché</div>
              <div className="mt-1 font-mono text-[14px] font-medium tabular-nums text-[var(--nv-copper)]">
                {formatBytes(pending.cacheBytes)}
              </div>
            </div>
            <div className="p-3">
              <div className="text-[11.5px] text-[var(--nv-ink-secondary)]">Recuperable</div>
              <div className="mt-1 font-mono text-[14px] font-medium tabular-nums text-[var(--nv-ok)]">
                {formatBytes(reclaimableBytes)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[12px] text-[var(--nv-ink-secondary)]">
              Comando ADB exacto que se ejecutará:
            </div>
            <code className="block rounded border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3 py-2 text-[12px] text-[var(--nv-line)] break-all">
              adb shell {command}
            </code>
          </div>

          <p className="text-[12.5px] text-[var(--nv-ink-secondary)]">
            Si tenías sesión abierta o descargas sin conexión dentro de{' '}
            <strong className="text-[var(--nv-ink-secondary)]">{pending.pkg.name}</strong> en
            este celular, se borrarán localmente y tendrás que volver a iniciar
            sesión si vuelves a usarla.
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[var(--nv-border)] px-6 py-4">
          <button
            type="button"
            disabled={running}
            onClick={onCancel}
            className="rounded-md border border-[var(--nv-line-soft)] bg-transparent px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={running}
            onClick={onConfirm}
            className="rounded-md bg-[var(--nv-copper)] px-4 py-2 text-[13px] font-medium text-[var(--nv-bg)] hover:bg-[var(--nv-copper-text)] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {running
              ? 'Liberando espacio...'
              : isClearData
                ? 'Borrar datos y caché'
                : 'Desinstalar y liberar datos'}
          </button>
        </div>
      </div>
    </div>
  );
}
