import { useMemo, useState } from 'react';
import { Copy, Download, PackageMinus } from 'lucide-react';
import type {
  ActiveView,
  PackageActionMode,
  PackageCatalogItem,
  PerformanceSettings,
} from '../types';
import {
  downloadTextFile,
  generateBatchCleanupScript,
  generateBatchMaintenanceScript,
  generateBatchRestoreScript,
  generatePowerShellCleanupScript,
  generatePowerShellMaintenanceScript,
  generatePowerShellRestoreScript,
} from '../utils/scriptGenerator';

interface ScriptsViewProps {
  selectedPackages: PackageCatalogItem[];
  actionMode: PackageActionMode;
  perfSettings: PerformanceSettings;
  onCopyText: (label: string, text: string) => void;
  onNavigate: (view: ActiveView) => void;
}

type ScriptFormat = 'ps1' | 'bat';
type ScriptKind = 'cleanup' | 'restore' | 'maintenance';

export function ScriptsView({
  selectedPackages,
  actionMode,
  perfSettings,
  onCopyText,
  onNavigate,
}: ScriptsViewProps) {
  const [format, setFormat] = useState<ScriptFormat>('ps1');
  const [kind, setKind] = useState<ScriptKind>('cleanup');

  const scriptText = useMemo(() => {
    if (kind === 'maintenance') {
      return format === 'ps1'
        ? generatePowerShellMaintenanceScript(perfSettings)
        : generateBatchMaintenanceScript(perfSettings);
    }
    if (kind === 'cleanup') {
      return format === 'ps1'
        ? generatePowerShellCleanupScript(selectedPackages, actionMode, perfSettings)
        : generateBatchCleanupScript(selectedPackages, actionMode, perfSettings);
    }
    return format === 'ps1'
      ? generatePowerShellRestoreScript(
          selectedPackages,
          actionMode,
          perfSettings.includeAnimationScalesInScript,
        )
      : generateBatchRestoreScript(
          selectedPackages,
          actionMode,
          perfSettings.includeAnimationScalesInScript,
        );
  }, [selectedPackages, actionMode, perfSettings, format, kind]);

  const filename =
    kind === 'maintenance'
      ? `mantenimiento-mensual-samsung.${format}`
      : kind === 'cleanup'
        ? `limpiar-samsung.${format}`
        : `restaurar-samsung.${format}`;

  const handleDownload = () => {
    downloadTextFile(filename, scriptText);
    onCopyText(`Descarga iniciada`, `Archivo ${filename} guardado.`);
  };

  const activeTweaksCount =
    (perfSettings.includeAnimationScalesInScript ? 1 : 0) +
    (perfSettings.includeTrimCacheInScript ? 1 : 0) +
    (perfSettings.includeDexoptInScript ? 1 : 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--nv-ink)]">
            Generador de scripts para Windows
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--nv-ink-secondary)]">
            Ejecuta la limpieza localmente en tu PC sin depender del navegador. Cada script de limpieza crea un respaldo previo de la lista de paquetes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('bloatware')}
          className="inline-flex items-center gap-2 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <PackageMinus className="h-3.5 w-3.5" />
          Editar paquetes ({selectedPackages.length})
        </button>
      </div>

      {/* Resumen de contenido incluido */}
      <div className="grid grid-cols-1 divide-y divide-[var(--nv-border)] rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
        <div className="p-4">
          <div className="text-[12px] text-[var(--nv-ink-secondary)]">Paquetes incluidos</div>
          <div className="mt-1 font-mono text-[18px] font-medium tabular-nums text-[var(--nv-ink)]">
            {selectedPackages.length}
          </div>
          <div className="mt-0.5 text-[12.5px] text-[var(--nv-ink-secondary)]">
            {actionMode === 'uninstall'
              ? 'Modo desinstalar (--user 0)'
              : 'Modo solo inhabilitar'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[12px] text-[var(--nv-ink-secondary)]">Ajustes de rendimiento</div>
          <div className="mt-1 font-mono text-[18px] font-medium tabular-nums text-[var(--nv-ink)]">
            {activeTweaksCount}
          </div>
          <div className="mt-0.5 text-[12.5px] text-[var(--nv-ink-secondary)]">
            {[
              perfSettings.includeAnimationScalesInScript ? 'Animaciones' : null,
              perfSettings.includeTrimCacheInScript ? 'Caché' : null,
              perfSettings.includeDexoptInScript ? 'ART dexopt' : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Ninguno seleccionado'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[12px] text-[var(--nv-ink-secondary)]">Seguridad</div>
          <div className="mt-1 text-[16px] font-medium text-[var(--nv-ok)]">
            100% reversible
          </div>
          <div className="mt-0.5 text-[12.5px] text-[var(--nv-ink-secondary)]">
            Descarga también el script de restauración
          </div>
        </div>
      </div>

      {/* Selector y vista previa del script */}
      <section className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--nv-border)] px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] p-0.5">
              <button
                type="button"
                onClick={() => setKind('cleanup')}
                className={`rounded px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  kind === 'cleanup'
                    ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                    : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                }`}
              >
                Limpieza
              </button>
              <button
                type="button"
                onClick={() => setKind('restore')}
                className={`rounded px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  kind === 'restore'
                    ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                    : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                }`}
              >
                Restauración
              </button>
              <button
                type="button"
                onClick={() => setKind('maintenance')}
                className={`rounded px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  kind === 'maintenance'
                    ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                    : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                }`}
              >
                Mantenimiento mensual
              </button>
            </div>

            <div className="inline-flex rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] p-0.5">
              <button
                type="button"
                onClick={() => setFormat('ps1')}
                className={`rounded px-3 py-1.5 font-mono text-[12px] transition-colors whitespace-nowrap shrink-0 ${
                  format === 'ps1'
                    ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                    : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                }`}
              >
                PowerShell (.ps1)
              </button>
              <button
                type="button"
                onClick={() => setFormat('bat')}
                className={`rounded px-3 py-1.5 font-mono text-[12px] transition-colors whitespace-nowrap shrink-0 ${
                  format === 'bat'
                    ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                    : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                }`}
              >
                CMD (.bat)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onCopyText(filename, scriptText)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" />
              Copiar código
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[12.5px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar {filename}
            </button>
          </div>
        </div>

        <pre className="max-h-[440px] overflow-auto bg-[var(--nv-bg)] p-5 font-mono text-[12px] leading-relaxed text-[var(--nv-ink)]">
          <code>{scriptText}</code>
        </pre>
      </section>

      {/* Instrucciones breves de ejecución en Windows */}
      <section className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-6 space-y-3">
        <h2 className="text-[16px] font-semibold text-[var(--nv-ink)]">
          Cómo ejecutarlo en Windows paso a paso
        </h2>
        <ol className="space-y-2 text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)] list-decimal list-inside">
          <li>
            Descarga el paquete oficial <strong className="text-[var(--nv-ink)]">SDK Platform Tools para Windows</strong> de Android y extrae la carpeta en tu escritorio.
          </li>
          <li>
            Guarda <code className="text-[var(--nv-ink)]">limpiar-samsung.{format}</code> y{' '}
            <code className="text-[var(--nv-ink)]">restaurar-samsung.{format}</code> dentro de esa misma carpeta (junto a{' '}
            <code className="text-[var(--nv-ink)]">adb.exe</code>).
          </li>
          <li>
            Con el Samsung desbloqueado y <strong className="text-[var(--nv-ink)]">Depuración por USB</strong> activa, haz clic derecho en el script y elige{' '}
            {format === 'ps1' ? (
              <strong className="text-[var(--nv-ink)]">Ejecutar con PowerShell</strong>
            ) : (
              <strong className="text-[var(--nv-ink)]">doble clic</strong>
            )}
            .
          </li>
          <li>
            Acepta el aviso «Permitir depuración por USB» en la pantalla del teléfono y espera a que termine. Si deseas deshacer cualquier cambio, ejecuta el script de restauración.
          </li>
        </ol>
      </section>
    </div>
  );
}
