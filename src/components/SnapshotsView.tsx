import { useEffect, useMemo, useState } from 'react';
import { Camera, Download, Trash2 } from 'lucide-react';
import type { DeviceSnapshot } from '../types';
import { downloadTextFile } from '../utils/scriptGenerator';

interface SnapshotsViewProps {
  isConnected: boolean;
  capturing: boolean;
  snapshots: DeviceSnapshot[];
  onCaptureSnapshot: (label: string) => void;
  onDeleteSnapshot: (id: string) => void;
  onClearSnapshots: () => void;
  onNotify: (title: string, message?: string) => void;
}

function formatDelta(
  diff: number | null,
  unit: string,
  higherIsBetter: boolean,
  decimals = 1,
): { text: string; tone: 'good' | 'bad' | 'neutral' } {
  if (diff === null || !Number.isFinite(diff)) {
    return { text: 'Sin dato', tone: 'neutral' };
  }
  const rounded = Number(diff.toFixed(decimals));
  if (Math.abs(rounded) === 0) {
    return { text: `Sin cambio (0 ${unit})`, tone: 'neutral' };
  }
  const sign = rounded > 0 ? '+' : '';
  const good = higherIsBetter ? rounded > 0 : rounded < 0;
  return {
    text: `${sign}${rounded} ${unit}`,
    tone: good ? 'good' : 'bad',
  };
}

export function SnapshotsView({
  isConnected,
  capturing,
  snapshots,
  onCaptureSnapshot,
  onDeleteSnapshot,
  onClearSnapshots,
  onNotify,
}: SnapshotsViewProps) {
  const [label, setLabel] = useState('');
  const [baseId, setBaseId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');

  useEffect(() => {
    if (snapshots.length === 0) {
      setBaseId('');
      setAfterId('');
      return;
    }
    if (!snapshots.some((s) => s.id === baseId)) {
      // Oldest as default baseline
      setBaseId(snapshots[snapshots.length - 1].id);
    }
    if (!snapshots.some((s) => s.id === afterId)) {
      // Newest as default after
      setAfterId(snapshots[0].id);
    }
  }, [snapshots, baseId, afterId]);

  const baseSnap = useMemo(
    () => snapshots.find((s) => s.id === baseId) ?? null,
    [snapshots, baseId],
  );
  const afterSnap = useMemo(
    () => snapshots.find((s) => s.id === afterId) ?? null,
    [snapshots, afterId],
  );

  const handleCapture = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultLabel =
      snapshots.length === 0
        ? 'Línea base'
        : `Revisión #${snapshots.length + 1}`;
    onCaptureSnapshot(label.trim() || defaultLabel);
    setLabel('');
  };

  const handleExportReport = () => {
    if (!baseSnap || !afterSnap) return;
    const rows = [
      `# Reporte de comparativa Samsung (${afterSnap.model})`,
      ``,
      `- **Base**: ${baseSnap.label} (${baseSnap.createdAt})`,
      `- **Después**: ${afterSnap.label} (${afterSnap.createdAt})`,
      `- **Android**: ${afterSnap.androidVersion}`,
      ``,
      `| Métrica | Antes | Después | Diferencia |`,
      `| --- | --- | --- | --- |`,
      `| Espacio libre Phone | ${baseSnap.phoneFreeGb ?? '-'} GB | ${afterSnap.phoneFreeGb ?? '-'} GB | ${formatDelta(baseSnap.phoneFreeGb !== null && afterSnap.phoneFreeGb !== null ? afterSnap.phoneFreeGb - baseSnap.phoneFreeGb : null, 'GB', true).text} |`,
      `| Espacio libre Card (SD) | ${baseSnap.sdFreeGb ?? '-'} GB | ${afterSnap.sdFreeGb ?? '-'} GB | ${formatDelta(baseSnap.sdFreeGb !== null && afterSnap.sdFreeGb !== null ? afterSnap.sdFreeGb - baseSnap.sdFreeGb : null, 'GB', true).text} |`,
      `| RAM disponible | ${baseSnap.ramAvailableMb ?? '-'} MB | ${afterSnap.ramAvailableMb ?? '-'} MB | ${formatDelta(baseSnap.ramAvailableMb !== null && afterSnap.ramAvailableMb !== null ? afterSnap.ramAvailableMb - baseSnap.ramAvailableMb : null, 'MB', true, 0).text} |`,
      `| Caché total apps | ${baseSnap.totalCacheMb ?? '-'} MB | ${afterSnap.totalCacheMb ?? '-'} MB | ${formatDelta(baseSnap.totalCacheMb !== null && afterSnap.totalCacheMb !== null ? afterSnap.totalCacheMb - baseSnap.totalCacheMb : null, 'MB', false, 0).text} |`,
      `| Apps activas | ${baseSnap.installedCount} | ${afterSnap.installedCount} | ${formatDelta(afterSnap.installedCount - baseSnap.installedCount, 'apps', false, 0).text} |`,
      `| Apps inhabilitadas | ${baseSnap.disabledCount} | ${afterSnap.disabledCount} | ${formatDelta(afterSnap.disabledCount - baseSnap.disabledCount, 'apps', true, 0).text} |`,
      `| Temperatura batería | ${baseSnap.batteryTempC ?? '-'} °C | ${afterSnap.batteryTempC ?? '-'} °C | ${formatDelta(baseSnap.batteryTempC !== null && afterSnap.batteryTempC !== null ? afterSnap.batteryTempC - baseSnap.batteryTempC : null, '°C', false).text} |`,
      `| Escalas de animación | ${baseSnap.animationScaleSummary} | ${afterSnap.animationScaleSummary} | — |`,
    ].join('\n');
    downloadTextFile('reporte-comparativa-samsung.md', rows);
    onNotify('Reporte exportado', 'reporte-comparativa-samsung.md');
  };

  const comparisonRows = useMemo(() => {
    if (!baseSnap || !afterSnap) return [];
    const diff = (a: number | null, b: number | null) =>
      a !== null && b !== null ? b - a : null;

    return [
      {
        label: 'Espacio libre en Phone',
        before: baseSnap.phoneFreeGb !== null ? `${baseSnap.phoneFreeGb} GB` : '—',
        after: afterSnap.phoneFreeGb !== null ? `${afterSnap.phoneFreeGb} GB` : '—',
        delta: formatDelta(diff(baseSnap.phoneFreeGb, afterSnap.phoneFreeGb), 'GB', true, 2),
      },
      {
        label: 'Espacio libre en Card (SD)',
        before: baseSnap.sdFreeGb !== null ? `${baseSnap.sdFreeGb} GB` : '—',
        after: afterSnap.sdFreeGb !== null ? `${afterSnap.sdFreeGb} GB` : '—',
        delta: formatDelta(diff(baseSnap.sdFreeGb, afterSnap.sdFreeGb), 'GB', true, 2),
      },
      {
        label: 'RAM disponible',
        before: baseSnap.ramAvailableMb !== null ? `${baseSnap.ramAvailableMb} MB` : '—',
        after: afterSnap.ramAvailableMb !== null ? `${afterSnap.ramAvailableMb} MB` : '—',
        delta: formatDelta(diff(baseSnap.ramAvailableMb, afterSnap.ramAvailableMb), 'MB', true, 0),
      },
      {
        label: 'Caché acumulada en apps',
        before: baseSnap.totalCacheMb !== null ? `${baseSnap.totalCacheMb} MB` : '—',
        after: afterSnap.totalCacheMb !== null ? `${afterSnap.totalCacheMb} MB` : '—',
        delta: formatDelta(diff(baseSnap.totalCacheMb, afterSnap.totalCacheMb), 'MB', false, 0),
      },
      {
        label: 'Apps instaladas activas',
        before: String(baseSnap.installedCount),
        after: String(afterSnap.installedCount),
        delta: formatDelta(afterSnap.installedCount - baseSnap.installedCount, 'apps', false, 0),
      },
      {
        label: 'Apps inhabilitadas',
        before: String(baseSnap.disabledCount),
        after: String(afterSnap.disabledCount),
        delta: formatDelta(afterSnap.disabledCount - baseSnap.disabledCount, 'apps', true, 0),
      },
      {
        label: 'Temperatura de batería',
        before: baseSnap.batteryTempC !== null ? `${baseSnap.batteryTempC} °C` : '—',
        after: afterSnap.batteryTempC !== null ? `${afterSnap.batteryTempC} °C` : '—',
        delta: formatDelta(diff(baseSnap.batteryTempC, afterSnap.batteryTempC), '°C', false, 1),
      },
      {
        label: 'Escalas de animación',
        before: baseSnap.animationScaleSummary,
        after: afterSnap.animationScaleSummary,
        delta: {
          text:
            baseSnap.animationScaleSummary === afterSnap.animationScaleSummary
              ? 'Igual'
              : 'Actualizadas',
          tone: 'neutral' as const,
        },
      },
    ];
  }, [baseSnap, afterSnap]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--nv-ink)]">
          Comparativa antes y después
        </h1>
        <p className="mt-1 text-[13.5px] text-[var(--nv-ink-secondary)]">
          Guarda instantáneas reales de tu Samsung antes y después de limpiar para comprobar exactamente cuántos GB de espacio, RAM y caché recuperaste.
        </p>
      </div>

      {/* Capturar instantánea */}
      <form
        onSubmit={handleCapture}
        className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-5 flex flex-col gap-3 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          disabled={!isConnected || capturing}
          placeholder="Etiqueta (ej. Antes de limpiar, Tras mover WhatsApp...)"
          className="flex-1 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-bg)] px-3.5 py-2 text-[13.5px] text-[var(--nv-ink)] placeholder:text-[var(--nv-ink-secondary)] focus:border-[var(--nv-accent)] focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!isConnected || capturing}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[13px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
        >
          <Camera className="h-4 w-4" />
          {capturing
            ? 'Capturando datos reales...'
            : isConnected
              ? 'Guardar instantánea'
              : 'Conecta por WebUSB'}
        </button>
      </form>

      {/* Comparativa lado a lado */}
      {snapshots.length >= 2 && baseSnap && afterSnap && (
        <section className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[var(--nv-border)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-[13px]">
              <div className="flex items-center gap-2">
                <span className="text-[var(--nv-ink-secondary)]">Antes:</span>
                <select
                  value={baseId}
                  onChange={(e) => setBaseId(e.target.value)}
                  className="rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-bg)] px-2.5 py-1.5 text-[12.5px] text-[var(--nv-ink)] focus:border-[var(--nv-accent)] focus:outline-none"
                >
                  {snapshots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.createdAt})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[var(--nv-ink-secondary)]">Después:</span>
                <select
                  value={afterId}
                  onChange={(e) => setAfterId(e.target.value)}
                  className="rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-bg)] px-2.5 py-1.5 text-[12.5px] text-[var(--nv-ink)] focus:border-[var(--nv-accent)] focus:outline-none"
                >
                  {snapshots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label} ({s.createdAt})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] whitespace-nowrap self-start lg:self-auto"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar reporte (.md)
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--nv-border)] bg-[var(--nv-elevated)]/70 text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                  <th className="px-5 py-2.5">Métrica real</th>
                  <th className="px-3 py-2.5 text-right">Antes</th>
                  <th className="px-3 py-2.5 text-right">Después</th>
                  <th className="px-5 py-2.5 text-right">Diferencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nv-border)]">
                {comparisonRows.map((row) => (
                  <tr key={row.label} className="hover:bg-[var(--nv-surface)]">
                    <td className="px-5 py-3 font-medium text-[var(--nv-ink)]">
                      {row.label}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {row.before}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-ink)] whitespace-nowrap">
                      {row.after}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-[12.5px] font-medium tabular-nums whitespace-nowrap">
                      <span
                        className={
                          row.delta.tone === 'good'
                            ? 'text-[var(--nv-ok)]'
                            : row.delta.tone === 'bad'
                              ? 'text-[var(--nv-accent)]'
                              : 'text-[var(--nv-ink-secondary)]'
                        }
                      >
                        {row.delta.text}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {snapshots.length === 1 && (
        <div className="rounded-md border border-[var(--nv-accent)]/40 bg-[var(--nv-surface)] p-4 text-[13.5px] text-[var(--nv-ink-secondary)]">
          Ya guardaste tu primera instantánea (<strong className="text-[var(--nv-ink)]">{snapshots[0].label}</strong>). Realiza tus limpiezas o ajustes y guarda una segunda instantánea para ver la tabla comparativa exacta.
        </div>
      )}

      {/* Historial de instantáneas */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[18px] font-semibold text-[var(--nv-ink)]">
            Instantáneas guardadas ({snapshots.length})
          </h2>
          {snapshots.length > 0 && (
            <button
              type="button"
              onClick={onClearSnapshots}
              className="text-[12.5px] text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]"
            >
              Borrar todas
            </button>
          )}
        </div>

        <div className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-x-auto">
          {snapshots.length === 0 ? (
            <div className="px-6 py-10 text-center text-[13.5px] text-[var(--nv-ink-secondary)]">
              Aún no hay mediciones guardadas en este navegador.
            </div>
          ) : (
            <table className="w-full min-w-[740px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--nv-border)] bg-[var(--nv-elevated)]/70 text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                  <th className="px-4 py-2.5">Etiqueta y fecha</th>
                  <th className="px-3 py-2.5 text-right">Phone libre</th>
                  <th className="px-3 py-2.5 text-right">Card libre</th>
                  <th className="px-3 py-2.5 text-right">RAM libre</th>
                  <th className="px-3 py-2.5 text-right">Caché apps</th>
                  <th className="px-3 py-2.5 text-right">Apps activas</th>
                  <th className="px-4 py-2.5 text-right">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nv-border)]">
                {snapshots.map((s) => (
                  <tr key={s.id} className="hover:bg-[var(--nv-surface)]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[var(--nv-ink)]">{s.label}</div>
                      <div className="font-mono text-[11.5px] text-[var(--nv-ink-secondary)]">
                        {s.createdAt} · {s.model} · Android {s.androidVersion}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-ink)] whitespace-nowrap">
                      {s.phoneFreeGb !== null ? `${s.phoneFreeGb} GB` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {s.sdFreeGb !== null ? `${s.sdFreeGb} GB` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {s.ramAvailableMb !== null ? `${s.ramAvailableMb} MB` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-copper)] whitespace-nowrap">
                      {s.totalCacheMb !== null ? `${s.totalCacheMb} MB` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[12.5px] tabular-nums text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {s.installedCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteSnapshot(s.id)}
                        aria-label={`Eliminar instantánea ${s.label}`}
                        className="rounded p-1.5 text-[var(--nv-ink-secondary)] hover:text-[var(--nv-accent)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
