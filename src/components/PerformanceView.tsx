import { FileCode2, Play, RefreshCw, RotateCcw } from 'lucide-react';
import type {
  ActiveView,
  AnimationScale,
  DeviceProfile,
  PerformanceSettings,
} from '../types';

interface PerformanceViewProps {
  settings: PerformanceSettings;
  isConnected: boolean;
  deviceProfile: DeviceProfile | null;
  runningAction: string | null;
  onUpdateSettings: (patch: Partial<PerformanceSettings>) => void;
  onReadScales: () => void;
  onApplyScales: () => void;
  onResetScales: () => void;
  onTrimCache: () => void;
  onRunDexopt: () => void;
  onNavigate: (view: ActiveView) => void;
}

const SCALE_OPTIONS: { value: AnimationScale; label: string; note: string }[] = [
  { value: '1.0', label: '1.0x Normal', note: 'Valor de fábrica de One UI' },
  { value: '0.5', label: '0.5x Ágil', note: 'Recomendado para Samsung antiguos' },
  { value: '0.0', label: '0x Sin animación', note: 'Apertura instantánea de apps' },
];

export function PerformanceView({
  settings,
  isConnected,
  deviceProfile,
  runningAction,
  onUpdateSettings,
  onReadScales,
  onApplyScales,
  onResetScales,
  onTrimCache,
  onRunDexopt,
  onNavigate,
}: PerformanceViewProps) {
  const sdkNote = deviceProfile?.sdkLevel
    ? deviceProfile.sdkLevel >= 26
      ? `Compatible con tu Android ${deviceProfile.androidVersion} (API ${deviceProfile.sdkLevel}).`
      : `Tu Android ${deviceProfile.androidVersion} (API ${deviceProfile.sdkLevel}) puede omitir bg-dexopt-job.`
    : 'Compatibles con Samsung Galaxy Android 8 a Android 15 (la consola se adapta automáticamente al conectar).';

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[var(--nv-ink)]">
            Rendimiento y fluidez del sistema
          </h1>
          <p className="mt-1 text-[13.5px] text-[var(--nv-ink-secondary)]">
            {sdkNote} Todos los ajustes de animación son instantáneos y reversibles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('scripts')}
          className="inline-flex items-center gap-2 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <FileCode2 className="h-3.5 w-3.5" />
          Incluir en script Windows
        </button>
      </div>

      {/* Escalas de animación */}
      <section className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)]">
        <div className="flex flex-col gap-3 border-b border-[var(--nv-border)] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--nv-ink)]">
              Escalas de animación de la interfaz
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--nv-ink-secondary)]">
              Reducirlas a 0.5x hace sentir el equipo considerablemente más rápido sin desactivar funciones.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--nv-ink-secondary)] cursor-pointer whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={settings.includeAnimationScalesInScript}
              onChange={(e) =>
                onUpdateSettings({
                  includeAnimationScalesInScript: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-[var(--nv-line-soft)] bg-[var(--nv-bg)] accent-[var(--nv-accent)]"
            />
            Incluir en script
          </label>
        </div>

        <div className="divide-y divide-[var(--nv-border)]">
          {(
            [
              {
                key: 'windowAnimationScale',
                title: 'Animación de ventanas',
                prop: 'window_animation_scale',
              },
              {
                key: 'transitionAnimationScale',
                title: 'Animación de transiciones',
                prop: 'transition_animation_scale',
              },
              {
                key: 'animatorDurationScale',
                title: 'Duración del animador',
                prop: 'animator_duration_scale',
              },
            ] as const
          ).map((row) => (
            <div
              key={row.key}
              className="flex flex-col gap-3 px-6 py-4 md:flex-row md:items-center md:justify-between"
            >
              <div>
                <div className="text-[14px] font-medium text-[var(--nv-ink)]">
                  {row.title}
                </div>
                <code className="text-[12px] text-[var(--nv-ink-secondary)]">{row.prop}</code>
              </div>

              <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] p-1 self-start md:self-auto">
                {SCALE_OPTIONS.map((opt) => {
                  const active = settings[row.key] === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      title={opt.note}
                      onClick={() => onUpdateSettings({ [row.key]: opt.value })}
                      className={`rounded px-3 py-1.5 font-mono text-[12px] tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[var(--nv-accent)] text-[var(--nv-btn-text)]'
                          : 'text-[var(--nv-ink-secondary)] hover:bg-[var(--nv-elevated)] hover:text-[var(--nv-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--nv-border)] px-6 py-4">
          <button
            type="button"
            onClick={() => {
              onUpdateSettings({
                windowAnimationScale: '0.5',
                transitionAnimationScale: '0.5',
                animatorDurationScale: '0.5',
              });
            }}
            className="text-[13px] font-medium text-[var(--nv-line)] hover:text-[var(--nv-line)] whitespace-nowrap"
          >
            Usar recomendación (todo 0.5x)
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {isConnected && (
              <>
                <button
                  type="button"
                  disabled={runningAction !== null}
                  onClick={onReadScales}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] disabled:opacity-45 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Leer del Samsung
                </button>
                <button
                  type="button"
                  disabled={runningAction !== null}
                  onClick={onResetScales}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--nv-line-soft)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] disabled:opacity-45 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Volver a 1.0x
                </button>
                <button
                  type="button"
                  disabled={runningAction !== null}
                  onClick={onApplyScales}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[12.5px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] disabled:opacity-45 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  {runningAction === 'scales' ? 'Aplicando...' : 'Aplicar en el teléfono'}
                </button>
              </>
            )}
            {!isConnected && (
              <span className="text-[12.5px] text-[var(--nv-ink-secondary)]">
                Conecta el Samsung para aplicar en vivo o descarga el script.
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Acciones de mantenimiento */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[var(--nv-ink)]">
                Limpieza de caché global
              </h2>
              <label className="inline-flex items-center gap-2 text-[12px] text-[var(--nv-ink-secondary)] cursor-pointer whitespace-nowrap shrink-0">
                <input
                  type="checkbox"
                  checked={settings.includeTrimCacheInScript}
                  onChange={(e) =>
                    onUpdateSettings({
                      includeTrimCacheInScript: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-[var(--nv-line-soft)] bg-[var(--nv-bg)] accent-[var(--nv-accent)]"
                />
                En script
              </label>
            </div>
            <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
              Solicita a Android liberar archivos temporales acumulados por aplicaciones sin borrar fotos, chats ni cuentas iniciadas.
            </p>
            <code className="block rounded border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3 py-2 text-[12px] text-[var(--nv-ink-secondary)]">
              adb shell pm trim-caches 999G
            </code>
          </div>
          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={!isConnected || runningAction !== null}
              onClick={onTrimCache}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              {runningAction === 'trim'
                ? 'Limpiando caché...'
                : isConnected
                  ? 'Ejecutar limpieza de caché'
                  : 'Requiere el teléfono conectado'}
            </button>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[16px] font-semibold text-[var(--nv-ink)]">
                Optimización ART en segundo plano
              </h2>
              <label className="inline-flex items-center gap-2 text-[12px] text-[var(--nv-ink-secondary)] cursor-pointer whitespace-nowrap shrink-0">
                <input
                  type="checkbox"
                  checked={settings.includeDexoptInScript}
                  onChange={(e) =>
                    onUpdateSettings({
                      includeDexoptInScript: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded border-[var(--nv-line-soft)] bg-[var(--nv-bg)] accent-[var(--nv-accent)]"
                />
                En script
              </label>
            </div>
            <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)]">
              Recompila el código de las aplicaciones instaladas para que abran más rápido tras años de actualizaciones. Puede tardar entre 1 y 5 minutos.
            </p>
            <code className="block rounded border border-[var(--nv-border)] bg-[var(--nv-bg)] px-3 py-2 text-[12px] text-[var(--nv-ink-secondary)]">
              adb shell cmd package bg-dexopt-job
            </code>
          </div>
          <div className="flex items-center justify-end">
            <button
              type="button"
              disabled={!isConnected || runningAction !== null}
              onClick={onRunDexopt}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-elevated)] px-4 py-2 text-[13px] font-medium text-[var(--nv-ink)] hover:bg-[var(--nv-track)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Play className="h-3.5 w-3.5" />
              {runningAction === 'dexopt'
                ? 'Optimizando (no desconectes)...'
                : isConnected
                  ? 'Ejecutar optimización ART'
                  : 'Requiere el teléfono conectado'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
