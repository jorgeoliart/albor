import { AlertTriangle, X } from 'lucide-react';
import type { PendingBatchAction } from '../types';
import { buildUninstallCommand } from '../utils/scriptGenerator';

interface ConfirmActionModalProps {
  pending: PendingBatchAction | null;
  running: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmActionModal({
  pending,
  running,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  if (!pending) return null;

  const isUninstall = pending.mode === 'uninstall';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div
        className="fixed inset-0 bg-[var(--nv-overlay)]"
        onClick={running ? undefined : onCancel}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)]">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--nv-border)] px-6 py-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--nv-copper)]" />
            <div>
              <h2
                id="confirm-modal-title"
                className="text-[16px] font-semibold text-[var(--nv-ink)]"
              >
                {isUninstall
                  ? `Confirmar desinstalación de ${pending.packages.length} paquete(s)`
                  : `Confirmar inhabilitación de ${pending.packages.length} paquete(s)`}
              </h2>
              <p className="mt-1 text-[13px] text-[var(--nv-ink-secondary)]">
                {isUninstall
                  ? 'Se aplicará solo al usuario principal (--user 0). Ningún archivo se borra de la partición del sistema y todo puede restaurarse luego.'
                  : 'Las aplicaciones quedarán congeladas y sin ejecutarse en segundo plano. Puedes volver a habilitarlas cuando quieras.'}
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

        <div className="max-h-[300px] overflow-y-auto px-6 py-4 space-y-2">
          {pending.packages.map((pkg) => (
            <div
              key={pkg.id}
              className="flex flex-col gap-1 border-b border-[var(--nv-border)]/80 pb-2 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-[13.5px] font-medium text-[var(--nv-ink)]">
                  {pkg.name}
                </span>
                <span
                  className={`text-[12px] font-medium ${
                    pkg.risk === 'safe' ? 'text-[var(--nv-ok)]' : 'text-[var(--nv-copper)]'
                  }`}
                >
                  {pkg.risk === 'safe' ? 'Seguro' : 'Precaución'}
                </span>
              </div>
              <code className="text-[11.5px] text-[var(--nv-ink-secondary)] break-all">
                {buildUninstallCommand(pkg.id, pending.mode)}
              </code>
            </div>
          ))}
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
            className="rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {running
              ? 'Ejecutando por USB...'
              : isUninstall
                ? 'Ejecutar desinstalación'
                : 'Ejecutar inhabilitación'}
          </button>
        </div>
      </div>
    </div>
  );
}
