import { useMemo, useState } from 'react';
import {
  Copy,
  FileCode2,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  PRESET_SELECTIONS,
  RISK_LABELS,
} from '../data/samsungCatalog';
import type {
  ActiveView,
  MergedPackage,
  PackageActionMode,
  PackageCategory,
  RiskLevel,
} from '../types';
import {
  buildRestoreCommand,
  buildUninstallCommand,
  sanitizePackageId,
} from '../utils/scriptGenerator';

interface BloatwareViewProps {
  packages: MergedPackage[];
  selectedIds: string[];
  actionMode: PackageActionMode;
  isConnected: boolean;
  runningLive: boolean;
  onChangeActionMode: (mode: PackageActionMode) => void;
  onToggleSelect: (id: string) => void;
  onApplyPreset: (ids: string[]) => void;
  onClearSelection: () => void;
  onAddCustomPackage: (id: string, name: string) => void;
  onRemoveCustomPackage: (id: string) => void;
  onRequestBatchRun: (items: MergedPackage[]) => void;
  onRunSingleAction: (pkg: MergedPackage, action: 'uninstall' | 'disable' | 'restore') => void;
  onCopyText: (label: string, text: string) => void;
  onNavigate: (view: ActiveView) => void;
}

type RiskFilter = 'all' | RiskLevel;

export function BloatwareView({
  packages,
  selectedIds,
  actionMode,
  isConnected,
  runningLive,
  onChangeActionMode,
  onToggleSelect,
  onApplyPreset,
  onClearSelection,
  onAddCustomPackage,
  onRemoveCustomPackage,
  onRequestBatchRun,
  onRunSingleAction,
  onCopyText,
  onNavigate,
}: BloatwareViewProps) {
  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PackageCategory>('all');
  const [onlyInstalled, setOnlyInstalled] = useState(false);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customId, setCustomId] = useState('');
  const [customName, setCustomName] = useState('');
  const [customError, setCustomError] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const counts = useMemo(() => {
    let safe = 0;
    let caution = 0;
    let critical = 0;
    for (const p of packages) {
      if (p.risk === 'safe') safe += 1;
      else if (p.risk === 'caution') caution += 1;
      else critical += 1;
    }
    return { all: packages.length, safe, caution, critical };
  }, [packages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return packages.filter((p) => {
      if (riskFilter !== 'all' && p.risk !== riskFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (isConnected && onlyInstalled && p.deviceState !== 'installed') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q)
      );
    });
  }, [packages, search, riskFilter, categoryFilter, isConnected, onlyInstalled]);

  const inspectedPackage = useMemo(
    () => packages.find((p) => p.id === inspectedId) ?? null,
    [packages, inspectedId],
  );

  const selectedPackages = useMemo(
    () => packages.filter((p) => selectedSet.has(p.id) && p.risk !== 'critical'),
    [packages, selectedSet],
  );

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sanitizePackageId(customId);
    if (!cleaned || !cleaned.includes('.') || cleaned.length < 5) {
      setCustomError('Ingresa un identificador de paquete válido (ej. com.ejemplo.app).');
      return;
    }
    setCustomError(null);
    onAddCustomPackage(cleaned, customName.trim() || cleaned);
    setCustomId('');
    setCustomName('');
    setShowCustomForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--nv-ink)]">
            Gestor de bloatware Samsung
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--nv-ink-secondary)]">
            {isConnected
              ? 'Mostrando el estado real cruzado con los paquetes instalados en tu Samsung.'
              : 'Modo catálogo local: selecciona los paquetes que quieres quitar para generar tu script o ejecútalos al conectar el teléfono.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-3 py-2 text-[12.5px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir paquete
          </button>
          <div
            className="inline-flex items-center rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] p-0.5"
            role="group"
            aria-label="Modo de acción para paquetes"
          >
            <button
              type="button"
              onClick={() => onChangeActionMode('uninstall')}
              className={`rounded px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                actionMode === 'uninstall'
                  ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                  : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
              }`}
            >
              Desinstalar (--user 0)
            </button>
            <button
              type="button"
              onClick={() => onChangeActionMode('disable')}
              className={`rounded px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                actionMode === 'disable'
                  ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                  : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
              }`}
            >
              Solo inhabilitar
            </button>
          </div>
        </div>
      </div>

      {/* Formulario paquete personalizado */}
      {showCustomForm && (
        <form
          onSubmit={handleCustomSubmit}
          className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-semibold text-[var(--nv-ink)]">
              Agregar paquete personalizado (ej. apps de operador)
            </h2>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="rounded p-1 text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              type="text"
              value={customId}
              onChange={(e) => setCustomId(e.target.value)}
              placeholder="com.operador.app"
              className="rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-bg)] px-3 py-2 font-mono text-[13px] text-[var(--nv-ink)] placeholder:text-[var(--nv-ink-secondary)] focus:border-[var(--nv-accent)] focus:outline-none"
            />
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Nombre descriptivo (opcional)"
              className="rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-bg)] px-3 py-2 text-[13px] text-[var(--nv-ink)] placeholder:text-[var(--nv-ink-secondary)] focus:border-[var(--nv-accent)] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors whitespace-nowrap"
            >
              Agregar al catálogo
            </button>
          </div>
          {customError && (
            <p className="text-[12.5px] text-[var(--nv-accent)]">{customError}</p>
          )}
        </form>
      )}

      {/* Perfiles rápidos de selección segura */}
      <div className="flex flex-wrap items-center gap-3 border-y border-[var(--nv-border)] py-3">
        <span className="text-[12.5px] text-[var(--nv-ink-secondary)] whitespace-nowrap">
          Perfiles rápidos (solo seguros):
        </span>
        {PRESET_SELECTIONS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onApplyPreset(preset.packageIds)}
            title={preset.description}
            className="rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] px-3 py-1.5 text-[12.5px] font-medium text-[var(--nv-ink)] hover:border-[var(--nv-accent)] hover:text-[var(--nv-line)] transition-colors whitespace-nowrap shrink-0"
          >
            {preset.label}
          </button>
        ))}
        {selectedPackages.length > 0 && (
          <button
            type="button"
            onClick={onClearSelection}
            className="text-[12.5px] text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] transition-colors whitespace-nowrap"
          >
            Limpiar selección ({selectedPackages.length})
          </button>
        )}
      </div>

      {/* Filtros y búsqueda */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nv-ink-secondary)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar app o paquete (ej. bixby)"
              className="w-full rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] py-2 pl-9 pr-3 text-[13px] text-[var(--nv-ink)] placeholder:text-[var(--nv-ink-secondary)] focus:border-[var(--nv-accent)] focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'all' | PackageCategory)
            }
            aria-label="Filtrar por categoría"
            className="rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] px-3 py-2 text-[13px] text-[var(--nv-ink)] focus:border-[var(--nv-accent)] focus:outline-none"
          >
            <option value="all">Todas las categorías</option>
            {(Object.keys(CATEGORY_LABELS) as PackageCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          {isConnected && (
            <label className="inline-flex items-center gap-2 text-[13px] text-[var(--nv-ink-secondary)] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyInstalled}
                onChange={(e) => setOnlyInstalled(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--nv-line-soft)] bg-[var(--nv-bg)] accent-[var(--nv-accent)]"
              />
              Solo instalados ahora
            </label>
          )}
        </div>

        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] p-1 self-start"
          role="tablist"
          aria-label="Filtrar por nivel de seguridad"
        >
          {(
            [
              { id: 'all', label: `Todos (${counts.all})` },
              { id: 'safe', label: `Seguro (${counts.safe})` },
              { id: 'caution', label: `Precaución (${counts.caution})` },
              { id: 'critical', label: `Crítico (${counts.critical})` },
            ] as const
          ).map((tab) => {
            const active = riskFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRiskFilter(tab.id)}
                className={`rounded px-2.5 py-1 text-[12px] font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                    : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Barra de acción sobre selección */}
      {selectedPackages.length > 0 && (
        <div className="flex flex-col gap-3 rounded-lg border border-[var(--nv-accent)]/40 bg-[var(--nv-surface)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-[13.5px] text-[var(--nv-ink)]">
            <span className="font-mono font-semibold tabular-nums text-[var(--nv-line)]">
              {selectedPackages.length}
            </span>{' '}
            paquete(s) listos para{' '}
            {actionMode === 'uninstall' ? 'desinstalar (--user 0)' : 'inhabilitar'}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('scripts')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors whitespace-nowrap"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Ver script Windows
            </button>
            {isConnected && (
              <button
                type="button"
                disabled={runningLive}
                onClick={() => onRequestBatchRun(selectedPackages)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--nv-accent)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {actionMode === 'uninstall' ? 'Desinstalar en Samsung' : 'Inhabilitar en Samsung'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Tabla principal + panel lateral de detalle */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        <div
          className={`rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-x-auto ${
            inspectedPackage ? 'xl:col-span-8' : 'xl:col-span-12'
          }`}
        >
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--nv-border)] bg-[var(--nv-elevated)]/70 text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                <th className="w-11 px-4 py-2.5">
                  <span className="sr-only">Seleccionar</span>
                </th>
                <th className="px-3 py-2.5">Aplicación / paquete</th>
                <th className="px-3 py-2.5">Categoría</th>
                <th className="px-3 py-2.5">Nivel</th>
                {isConnected && <th className="px-3 py-2.5">Estado real</th>}
                <th className="px-4 py-2.5 text-right">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--nv-border)] text-[13px]">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={isConnected ? 6 : 5}
                    className="px-6 py-12 text-center text-[var(--nv-ink-secondary)]"
                  >
                    <p>No se encontraron paquetes con los filtros actuales.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setRiskFilter('all');
                        setCategoryFilter('all');
                        setOnlyInstalled(false);
                      }}
                      className="mt-3 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)]"
                    >
                      Restablecer filtros
                    </button>
                  </td>
                </tr>
              ) : (
                filtered.map((pkg) => {
                  const locked = pkg.risk === 'critical';
                  const checked = selectedSet.has(pkg.id);
                  const active = inspectedId === pkg.id;
                  return (
                    <tr
                      key={pkg.id}
                      onClick={() => setInspectedId(pkg.id)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-[var(--nv-elevated)]' : 'hover:bg-[var(--nv-surface)]'
                      }`}
                    >
                      <td
                        className="px-4 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {locked ? (
                          <span
                            title="Paquete crítico protegido contra desinstalación"
                            className="inline-flex h-4 w-4 items-center justify-center text-[var(--nv-accent)]"
                          >
                            <Lock className="h-3.5 w-3.5" />
                          </span>
                        ) : (
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleSelect(pkg.id)}
                            aria-label={`Seleccionar ${pkg.name}`}
                            className="h-4 w-4 rounded border-[var(--nv-line-soft)] bg-[var(--nv-bg)] accent-[var(--nv-accent)] cursor-pointer"
                          />
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-[var(--nv-ink)] leading-snug">
                          {pkg.name}
                          {pkg.isCustom && (
                            <span className="ml-2 text-[11.5px] font-normal text-[var(--nv-line)]">
                              personalizado
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11.5px] text-[var(--nv-ink-secondary)] truncate max-w-[340px]">
                          {pkg.id}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                        {CATEGORY_LABELS[pkg.category]}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`text-[12px] font-medium ${
                            pkg.risk === 'safe'
                              ? 'text-[var(--nv-ok)]'
                              : pkg.risk === 'caution'
                                ? 'text-[var(--nv-copper)]'
                                : 'text-[var(--nv-accent)]'
                          }`}
                        >
                          {RISK_LABELS[pkg.risk]}
                        </span>
                      </td>
                      {isConnected && (
                        <td className="px-3 py-2.5 whitespace-nowrap text-[12px]">
                          {pkg.deviceState === 'installed' && (
                            <span className="text-[var(--nv-ink)]">Instalado</span>
                          )}
                          {pkg.deviceState === 'disabled' && (
                            <span className="text-[var(--nv-copper)]">Inhabilitado</span>
                          )}
                          {pkg.deviceState === 'uninstalled' && (
                            <span className="text-[var(--nv-ink-secondary)]">Removido</span>
                          )}
                          {pkg.deviceState === 'unknown' && (
                            <span className="text-[var(--nv-ink-secondary)]">No presente</span>
                          )}
                        </td>
                      )}
                      <td className="px-4 py-2.5 text-right whitespace-nowrap">
                        <span className="text-[12px] text-[var(--nv-line)]">
                          {active ? 'Abierto' : 'Inspeccionar'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Panel lateral de detalle */}
        {inspectedPackage && (
          <aside className="xl:col-span-4 rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-5 space-y-5 sticky top-20">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--nv-border)] pb-4">
              <div className="min-w-0">
                <div
                  className={`text-[12px] font-medium ${
                    inspectedPackage.risk === 'safe'
                      ? 'text-[var(--nv-ok)]'
                      : inspectedPackage.risk === 'caution'
                        ? 'text-[var(--nv-copper)]'
                        : 'text-[var(--nv-accent)]'
                  }`}
                >
                  {RISK_LABELS[inspectedPackage.risk]} ·{' '}
                  {CATEGORY_LABELS[inspectedPackage.category]}
                </div>
                <h2 className="mt-1 text-[17px] font-semibold text-[var(--nv-ink)]">
                  {inspectedPackage.name}
                </h2>
                <code className="mt-0.5 block text-[12px] text-[var(--nv-ink-secondary)] break-all">
                  {inspectedPackage.id}
                </code>
              </div>
              <button
                type="button"
                onClick={() => setInspectedId(null)}
                aria-label="Cerrar ficha de paquete"
                className="rounded p-1 text-[var(--nv-ink-secondary)] hover:bg-[var(--nv-elevated)] hover:text-[var(--nv-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-[13px] leading-relaxed">
              <div>
                <div className="text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                  Qué hace este paquete
                </div>
                <p className="mt-1 text-[var(--nv-ink)]">{inspectedPackage.summary}</p>
              </div>
              <div>
                <div className="text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                  Impacto al quitarlo
                </div>
                <p className="mt-1 text-[var(--nv-ink-secondary)]">{inspectedPackage.impact}</p>
              </div>
              {inspectedPackage.oldDeviceTip && (
                <div className="rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] p-3 text-[12.5px] text-[var(--nv-ink-secondary)]">
                  Equipo antiguo: {inspectedPackage.oldDeviceTip}
                </div>
              )}
            </div>

            {inspectedPackage.risk === 'critical' ? (
              <div className="flex items-start gap-2.5 rounded-md border border-[var(--nv-accent)]/40 bg-[var(--nv-accent)]/10 p-3 text-[12.5px] text-[var(--nv-accent)]">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nv-accent)]" />
                <span>
                  Este componente está protegido y no puede seleccionarse ni desinstalarse desde la consola para evitar que el teléfono quede bloqueado.
                </span>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12px] text-[var(--nv-ink-secondary)]">
                    <span>Comando de {actionMode === 'uninstall' ? 'desinstalación' : 'inhabilitación'}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onCopyText(
                          'Comando ADB',
                          `adb shell ${buildUninstallCommand(inspectedPackage.id, actionMode)}`,
                        )
                      }
                      className="inline-flex items-center gap-1 text-[var(--nv-line)] hover:text-[var(--nv-line)]"
                    >
                      <Copy className="h-3 w-3" />
                      Copiar
                    </button>
                  </div>
                  <code className="block rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3 py-2 text-[11.5px] text-[var(--nv-ink)] break-all">
                    adb shell {buildUninstallCommand(inspectedPackage.id, actionMode)}
                  </code>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12px] text-[var(--nv-ink-secondary)]">
                    <span>Comando para restaurar</span>
                    <button
                      type="button"
                      onClick={() =>
                        onCopyText(
                          'Comando de restauración',
                          `adb shell ${buildRestoreCommand(inspectedPackage.id, actionMode)}`,
                        )
                      }
                      className="inline-flex items-center gap-1 text-[var(--nv-line)] hover:text-[var(--nv-line)]"
                    >
                      <Copy className="h-3 w-3" />
                      Copiar
                    </button>
                  </div>
                  <code className="block rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3 py-2 text-[11.5px] text-[var(--nv-ink-secondary)] break-all">
                    adb shell {buildRestoreCommand(inspectedPackage.id, actionMode)}
                  </code>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onToggleSelect(inspectedPackage.id)}
                    className={`flex-1 rounded-md px-3 py-2 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                      selectedSet.has(inspectedPackage.id)
                        ? 'border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                        : 'bg-[var(--nv-accent)] text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)]'
                    }`}
                  >
                    {selectedSet.has(inspectedPackage.id)
                      ? 'Quitar de la selección'
                      : 'Añadir al script / lote'}
                  </button>
                  {inspectedPackage.isCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        onRemoveCustomPackage(inspectedPackage.id);
                        setInspectedId(null);
                      }}
                      title="Eliminar paquete personalizado"
                      className="rounded-md border border-[var(--nv-line-soft)] p-2 text-[var(--nv-ink-secondary)] hover:border-[var(--nv-accent)] hover:text-[var(--nv-accent)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {isConnected && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--nv-border)] pt-4">
                    <button
                      type="button"
                      disabled={runningLive}
                      onClick={() =>
                        onRunSingleAction(inspectedPackage, actionMode)
                      }
                      className="flex-1 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-3 py-2 text-[12.5px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] disabled:opacity-45 whitespace-nowrap"
                    >
                      {actionMode === 'uninstall'
                        ? 'Desinstalar ahora'
                        : 'Inhabilitar ahora'}
                    </button>
                    <button
                      type="button"
                      disabled={runningLive}
                      onClick={() =>
                        onRunSingleAction(inspectedPackage, 'restore')
                      }
                      className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--nv-line-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] disabled:opacity-45 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restaurar
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
