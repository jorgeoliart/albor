import { useMemo, useState } from 'react';
import {
  ExternalLink,
  Lock,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { CATEGORY_LABELS } from '../data/samsungCatalog';
import type {
  AppDiskStatsResult,
  MergedPackage,
  PackageActionMode,
  PendingSpaceCleanup,
} from '../types';

const WHATSAPP_PROTECTED_IDS = new Set([
  'com.whatsapp',
  'com.whatsapp.w4b',
]);

interface AppSizesViewProps {
  isConnected: boolean;
  scanning: boolean;
  trimmingCache: boolean;
  diskStats: AppDiskStatsResult | null;
  packages: MergedPackage[];
  selectedIds: string[];
  actionMode: PackageActionMode;
  runningLive: boolean;
  onScan: () => void;
  onTrimCache: () => void;
  onChangeActionMode: (mode: PackageActionMode) => void;
  onOpenAppInPhone: (packageId: string, name: string) => void;
  onToggleSelect: (id: string) => void;
  onRunSingleAction: (
    pkg: MergedPackage,
    action: 'uninstall' | 'disable' | 'restore',
  ) => void;
  onRequestSpaceCleanup: (req: PendingSpaceCleanup) => void;
}

type SortKey = 'total' | 'cache' | 'data' | 'app';

function formatBytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  if (mb >= 10) return `${mb.toFixed(0)} MB`;
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  const kb = bytes / 1024;
  return `${Math.round(kb)} KB`;
}

export function AppSizesView({
  isConnected,
  scanning,
  trimmingCache,
  diskStats,
  packages,
  selectedIds,
  actionMode,
  runningLive,
  onScan,
  onTrimCache,
  onChangeActionMode,
  onOpenAppInPhone,
  onToggleSelect,
  onRunSingleAction,
  onRequestSpaceCleanup,
}: AppSizesViewProps) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('total');
  const [onlyUserApps, setOnlyUserApps] = useState(false);
  const [onlyOver50Mb, setOnlyOver50Mb] = useState(false);

  const packageMap = useMemo(() => {
    const map = new Map<string, MergedPackage>();
    for (const p of packages) map.set(p.id, p);
    return map;
  }, [packages]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const mergedRows = useMemo(() => {
    if (!diskStats) return [];
    const q = search.trim().toLowerCase();

    const rows = diskStats.stats
      .map((stat) => {
        const meta = packageMap.get(stat.id);
        return {
          stat,
          meta,
          name: meta?.name ?? stat.id,
          category: meta?.category ?? 'other_detected',
          risk: meta?.risk ?? 'caution',
        };
      })
      .filter((row) => {
        if (onlyUserApps && row.category !== 'user_installed') return false;
        if (onlyOver50Mb && row.stat.totalBytes < 50 * 1024 * 1024) return false;
        if (!q) return true;
        return (
          row.name.toLowerCase().includes(q) ||
          row.stat.id.toLowerCase().includes(q)
        );
      });

    rows.sort((a, b) => {
      if (sortBy === 'cache') return b.stat.cacheBytes - a.stat.cacheBytes;
      if (sortBy === 'data') return b.stat.dataBytes - a.stat.dataBytes;
      if (sortBy === 'app') return b.stat.appBytes - a.stat.appBytes;
      return b.stat.totalBytes - a.stat.totalBytes;
    });

    return rows;
  }, [diskStats, packageMap, search, sortBy, onlyUserApps, onlyOver50Mb]);

  const maxRowValue = useMemo(() => {
    if (mergedRows.length === 0) return 1;
    const first = mergedRows[0].stat;
    if (sortBy === 'cache') return Math.max(first.cacheBytes, 1);
    if (sortBy === 'data') return Math.max(first.dataBytes, 1);
    if (sortBy === 'app') return Math.max(first.appBytes, 1);
    return Math.max(first.totalBytes, 1);
  }, [mergedRows, sortBy]);

  const topThree = useMemo(() => mergedRows.slice(0, 3), [mergedRows]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--nv-ink)]">
            Peso real por aplicación
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--nv-ink-secondary)]">
            Desglose exacto de APK, datos y caché leído directamente de Android (<code className="text-[var(--nv-ink)]">dumpsys diskstats</code>) sin necesitar root.
          </p>
        </div>
        <button
          type="button"
          disabled={!isConnected || scanning}
          onClick={onScan}
          className="inline-flex items-center gap-2 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning
            ? 'Analizando espacio...'
            : isConnected
              ? diskStats
                ? 'Actualizar análisis'
                : 'Analizar espacio por app'
              : 'Conecta por WebUSB para analizar'}
        </button>
      </div>

      {/* Resumen real total */}
      {diskStats && (
        <section className="space-y-4">
          <div className="grid grid-cols-1 divide-y divide-[var(--nv-border)] rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
            <div className="p-5 sm:border-r sm:border-b lg:border-b-0 border-[var(--nv-border)]">
              <div className="text-[12px] text-[var(--nv-ink-secondary)]">Total en apps</div>
              <div className="mt-1.5 font-mono text-[19px] font-medium tabular-nums text-[var(--nv-ink)]">
                {formatBytes(
                  diskStats.totalAppBytes +
                    diskStats.totalDataBytes +
                    diskStats.totalCacheBytes,
                )}
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--nv-ink-secondary)]">
                {diskStats.stats.length} paquetes medidos
              </div>
            </div>

            <div className="p-5 sm:border-b lg:border-b-0 lg:border-r border-[var(--nv-border)]">
              <div className="text-[12px] text-[var(--nv-ink-secondary)]">Código (APKs)</div>
              <div className="mt-1.5 font-mono text-[19px] font-medium tabular-nums text-[var(--nv-ink)]">
                {formatBytes(diskStats.totalAppBytes)}
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--nv-ink-secondary)]">
                Solo se reduce desinstalando
              </div>
            </div>

            <div className="p-5 sm:border-r border-[var(--nv-border)]">
              <div className="text-[12px] text-[var(--nv-ink-secondary)]">Datos internos</div>
              <div className="mt-1.5 font-mono text-[19px] font-medium tabular-nums text-[var(--nv-ink)]">
                {formatBytes(diskStats.totalDataBytes)}
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--nv-ink-secondary)]">
                Chats, medios y cuentas
              </div>
            </div>

            <div className="p-5 flex flex-col justify-between gap-2.5">
              <div>
                <div className="text-[12px] text-[var(--nv-ink-secondary)]">Caché recuperable</div>
                <div className="mt-1.5 font-mono text-[19px] font-medium tabular-nums text-[var(--nv-copper)]">
                  {formatBytes(diskStats.totalCacheBytes)}
                </div>
                <div className="mt-0.5 text-[12px] text-[var(--nv-ink-secondary)]">
                  Segura de limpiar sin perder datos
                </div>
              </div>
              <button
                type="button"
                disabled={!isConnected || trimmingCache || scanning}
                onClick={onTrimCache}
                title="Ejecuta pm trim-caches 999G y vuelve a medir el espacio real"
                className="inline-flex items-center justify-center rounded border border-[var(--nv-copper)]/50 bg-[var(--nv-copper)]/10 px-3 py-1.5 text-[12px] font-medium text-[var(--nv-copper-text)] hover:bg-[var(--nv-copper)]/20 transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap self-start"
              >
                {trimmingCache ? 'Limpiando caché...' : 'Limpiar caché global'}
              </button>
            </div>
          </div>

          {diskStats.rawNotice && (
            <div className="rounded-md border border-[var(--nv-copper)]/40 bg-[var(--nv-copper)]/10 px-4 py-3 text-[13px] text-[var(--nv-copper-text)]">
              {diskStats.rawNotice}
            </div>
          )}

          {topThree.length > 0 && (
            <div className="text-[13px] text-[var(--nv-ink-secondary)]">
              Mayores consumidores actuales:{' '}
              {topThree.map((r, i) => (
                <span key={r.stat.id}>
                  <strong className="text-[var(--nv-ink)]">{r.name}</strong>{' '}
                  <span className="font-mono tabular-nums text-[var(--nv-line)]">
                    ({formatBytes(r.stat.totalBytes)})
                  </span>
                  {i < topThree.length - 1 ? ' · ' : ''}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Filtros y orden */}
      {diskStats && diskStats.stats.length > 0 && (
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--nv-ink-secondary)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar app o paquete"
                className="w-full rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] py-2 pl-9 pr-3 text-[13px] text-[var(--nv-ink)] placeholder:text-[var(--nv-ink-secondary)] focus:border-[var(--nv-accent)] focus:outline-none"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-[13px] text-[var(--nv-ink-secondary)] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyUserApps}
                onChange={(e) => setOnlyUserApps(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--nv-line-soft)] bg-[var(--nv-bg)] accent-[var(--nv-accent)]"
              />
              Solo instaladas por ti
            </label>

            <label className="inline-flex items-center gap-2 text-[13px] text-[var(--nv-ink-secondary)] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={onlyOver50Mb}
                onChange={(e) => setOnlyOver50Mb(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--nv-line-soft)] bg-[var(--nv-bg)] accent-[var(--nv-accent)]"
              />
              Mayores a 50 MB
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start xl:self-auto">
            <div
              className="inline-flex items-center rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] p-1"
              role="group"
              aria-label="Modo de acción por app"
            >
              <button
                type="button"
                onClick={() => onChangeActionMode('uninstall')}
                className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  actionMode === 'uninstall'
                    ? 'bg-[var(--nv-accent)] text-[var(--nv-btn-text)]'
                    : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                }`}
              >
                Desinstalar (--user 0)
              </button>
              <button
                type="button"
                onClick={() => onChangeActionMode('disable')}
                className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  actionMode === 'disable'
                    ? 'bg-[var(--nv-accent)] text-[var(--nv-btn-text)]'
                    : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                }`}
              >
                Inhabilitar
              </button>
            </div>

            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] p-1"
              role="group"
              aria-label="Ordenar por tamaño"
            >
              {(
                [
                  { id: 'total', label: 'Total' },
                  { id: 'cache', label: 'Solo caché' },
                  { id: 'data', label: 'Solo datos' },
                  { id: 'app', label: 'Solo APK' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`rounded px-2.5 py-1 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    sortBy === opt.id
                      ? 'bg-[var(--nv-elevated)] text-[var(--nv-ink)]'
                      : 'text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tabla detallada */}
      <div className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-x-auto">
        {!diskStats ? (
          <div className="px-6 py-12 text-center text-[13.5px] text-[var(--nv-ink-secondary)]">
            {isConnected
              ? 'Pulsa «Analizar espacio por app» para ver exactamente cuáles apps se están comiendo la memoria interna.'
              : 'Conecta tu Samsung por WebUSB para leer el tamaño real de cada aplicación.'}
          </div>
        ) : mergedRows.length === 0 ? (
          <div className="px-6 py-12 text-center text-[13.5px] text-[var(--nv-ink-secondary)]">
            No hay aplicaciones que coincidan con el filtro actual.
          </div>
        ) : (
          <table className="w-full min-w-[940px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--nv-border)] bg-[var(--nv-elevated)]/70 text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                <th className="px-4 py-2.5">Aplicación / impacto</th>
                <th className="px-3 py-2.5 text-right">APK</th>
                <th className="px-3 py-2.5 text-right">Datos</th>
                <th className="px-3 py-2.5 text-right">Caché</th>
                <th className="px-3 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-right">Acciones seguras</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--nv-border)]">
              {mergedRows.slice(0, 80).map((row) => {
                const metric =
                  sortBy === 'cache'
                    ? row.stat.cacheBytes
                    : sortBy === 'data'
                      ? row.stat.dataBytes
                      : sortBy === 'app'
                        ? row.stat.appBytes
                        : row.stat.totalBytes;
                const barPct = Math.max(2, Math.round((metric / maxRowValue) * 100));
                const isCritical = row.risk === 'critical';
                const inScript = selectedSet.has(row.stat.id);

                return (
                  <tr key={row.stat.id} className="hover:bg-[var(--nv-surface)]">
                    <td className="px-4 py-3 max-w-[320px]">
                      <div className="flex items-center gap-2">
                        {isCritical && (
                          <Lock
                            className="h-3.5 w-3.5 shrink-0 text-[var(--nv-accent)]"
                            aria-label="Sistema protegido"
                          />
                        )}
                        <span className="font-medium text-[var(--nv-ink)] truncate">
                          {row.name}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[var(--nv-ink-secondary)]">
                        <span className="truncate font-mono">{row.stat.id}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">
                          {CATEGORY_LABELS[row.category]}
                        </span>
                        {row.meta?.deviceState === 'disabled' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0 text-[var(--nv-copper)]">
                              Inhabilitada
                            </span>
                          </>
                        )}
                        {row.meta?.deviceState === 'uninstalled' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0 text-[var(--nv-ok)]">
                              Quitada
                            </span>
                          </>
                        )}
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded bg-[var(--nv-bg)]">
                        <div
                          className={`h-full ${
                            sortBy === 'cache' ? 'bg-[var(--nv-copper)]' : 'bg-[var(--nv-accent)]'
                          }`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12px] tabular-nums text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {formatBytes(row.stat.appBytes)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12px] tabular-nums text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {formatBytes(row.stat.dataBytes)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono text-[12px] tabular-nums whitespace-nowrap ${
                        row.stat.cacheBytes >= 50 * 1024 * 1024
                          ? 'text-[var(--nv-copper)] font-medium'
                          : 'text-[var(--nv-ink-secondary)]'
                      }`}
                    >
                      {formatBytes(row.stat.cacheBytes)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] font-medium tabular-nums text-[var(--nv-ink)] whitespace-nowrap">
                      {formatBytes(row.stat.totalBytes)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenAppInPhone(row.stat.id, row.name)}
                          title="Abrir ajustes de almacenamiento de esta app en el teléfono (Stockage → Vider le cache)"
                          className="inline-flex items-center gap-1 rounded border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-2.5 py-1 text-[12px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Abrir
                        </button>
                        {!isCritical && row.meta && (() => {
                          const st = row.meta.deviceState;
                          const isWhatsApp = WHATSAPP_PROTECTED_IDS.has(
                            row.stat.id,
                          );
                          const hasReclaimable =
                            row.stat.dataBytes + row.stat.cacheBytes >=
                            1024 * 1024;

                          if (st === 'uninstalled') {
                            return (
                              <button
                                type="button"
                                disabled={runningLive}
                                onClick={() =>
                                  onRunSingleAction(row.meta!, 'restore')
                                }
                                className="rounded border border-[var(--nv-ok)]/40 px-2.5 py-1 text-[12px] text-[var(--nv-ok)] hover:bg-[var(--nv-ok)]/15 disabled:opacity-40"
                              >
                                Reinstalar
                              </button>
                            );
                          }

                          return (
                            <>
                              {hasReclaimable && !isWhatsApp && (
                                <button
                                  type="button"
                                  disabled={runningLive}
                                  title="Borra datos locales y caché de esta app con pm clear (pide confirmación)"
                                  onClick={() =>
                                    onRequestSpaceCleanup({
                                      kind: 'clear_data',
                                      pkg: row.meta!,
                                      appBytes: row.stat.appBytes,
                                      dataBytes: row.stat.dataBytes,
                                      cacheBytes: row.stat.cacheBytes,
                                    })
                                  }
                                  className="rounded border border-[var(--nv-copper)]/40 px-2.5 py-1 text-[12px] text-[var(--nv-copper-text)] hover:bg-[var(--nv-copper)]/15 disabled:opacity-40"
                                >
                                  Borrar datos
                                </button>
                              )}
                              {st === 'disabled' ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={runningLive}
                                    onClick={() =>
                                      onRunSingleAction(row.meta!, 'restore')
                                    }
                                    className="rounded border border-[var(--nv-ok)]/40 px-2.5 py-1 text-[12px] text-[var(--nv-ok)] hover:bg-[var(--nv-ok)]/15 disabled:opacity-40"
                                  >
                                    Reactivar
                                  </button>
                                  {!isWhatsApp && (
                                    <button
                                      type="button"
                                      disabled={runningLive}
                                      title="Desinstala para tu usuario y borra también sus datos locales y actualizaciones (sin -k)"
                                      onClick={() =>
                                        onRequestSpaceCleanup({
                                          kind: 'uninstall_purge',
                                          pkg: row.meta!,
                                          appBytes: row.stat.appBytes,
                                          dataBytes: row.stat.dataBytes,
                                          cacheBytes: row.stat.cacheBytes,
                                        })
                                      }
                                      className="rounded border border-[var(--nv-line-soft)] px-2.5 py-1 text-[12px] text-[var(--nv-ink)] hover:border-[var(--nv-accent)] hover:text-[var(--nv-accent)] disabled:opacity-40"
                                    >
                                      Desinstalar
                                    </button>
                                  )}
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={runningLive}
                                    title={
                                      actionMode === 'uninstall'
                                        ? 'Desinstala para tu usuario y libera sus datos locales y actualizaciones (pide confirmación)'
                                        : 'Inhabilitar la app de forma reversible (pm disable-user --user 0)'
                                    }
                                    onClick={() => {
                                      if (
                                        actionMode === 'uninstall' &&
                                        !isWhatsApp
                                      ) {
                                        onRequestSpaceCleanup({
                                          kind: 'uninstall_purge',
                                          pkg: row.meta!,
                                          appBytes: row.stat.appBytes,
                                          dataBytes: row.stat.dataBytes,
                                          cacheBytes: row.stat.cacheBytes,
                                        });
                                      } else {
                                        onRunSingleAction(
                                          row.meta!,
                                          actionMode,
                                        );
                                      }
                                    }}
                                    className="rounded border border-[var(--nv-line-soft)] px-2.5 py-1 text-[12px] text-[var(--nv-ink-secondary)] hover:border-[var(--nv-copper)] hover:text-[var(--nv-copper)] disabled:opacity-40"
                                  >
                                    {actionMode === 'uninstall'
                                      ? 'Desinstalar'
                                      : 'Inhabilitar'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onToggleSelect(row.stat.id)}
                                    title="Añadir o quitar del script/lote"
                                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[12px] ${
                                      inScript
                                        ? 'border-[var(--nv-accent)] text-[var(--nv-line)]'
                                        : 'border-[var(--nv-line-soft)] text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]'
                                    }`}
                                  >
                                    <Plus className="h-3 w-3" />
                                    {inScript ? 'En lote' : 'Lote'}
                                  </button>
                                </>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {diskStats && (
        <p className="text-[12.5px] text-[var(--nv-ink-secondary)]">
          Nota: apps preinstaladas como Facebook o YouTube vienen en la partición del sistema, por lo que sin root no se borra el archivo base de fábrica, pero sí puedes quitarlas con <strong>Desinstalar (--user 0)</strong> o congelarlas con <strong>Inhabilitar</strong> de forma reversible. Para vaciar la caché de una sola app sin perder tu cuenta, pulsa <strong>Abrir en móvil</strong> y toca <strong>Stockage → Vider le cache</strong>.
        </p>
      )}
    </div>
  );
}
