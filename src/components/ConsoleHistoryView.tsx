import { useState } from 'react';
import { Copy, RotateCcw, Send, Trash2 } from 'lucide-react';
import type { ConsoleEntry, HistoryEntry } from '../types';

interface ConsoleHistoryViewProps {
  isConnected: boolean;
  runningCommand: boolean;
  logs: ConsoleEntry[];
  history: HistoryEntry[];
  onRunCustomCommand: (command: string) => void;
  onClearLogs: () => void;
  onRestoreHistoryEntry: (entry: HistoryEntry) => void;
  onClearHistory: () => void;
  onCopyText: (label: string, text: string) => void;
}

const QUICK_COMMANDS: { label: string; command: string }[] = [
  { label: 'Modelo', command: 'getprop ro.product.model' },
  { label: 'Android', command: 'getprop ro.build.version.release' },
  { label: 'Batería', command: 'dumpsys battery | head -n 20' },
  { label: 'Espacio /data', command: 'df -h /data' },
  { label: 'Apps de usuario', command: 'pm list packages -3' },
  { label: 'Inhabilitadas', command: 'pm list packages -d' },
];

export function ConsoleHistoryView({
  isConnected,
  runningCommand,
  logs,
  history,
  onRunCustomCommand,
  onClearLogs,
  onRestoreHistoryEntry,
  onClearHistory,
  onCopyText,
}: ConsoleHistoryViewProps) {
  const [input, setInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || !isConnected || runningCommand) return;
    onRunCustomCommand(trimmed);
    setInput('');
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-[var(--nv-ink)]">
          Consola ADB e historial reversible
        </h1>
        <p className="mt-1 text-[13.5px] text-[var(--nv-ink-secondary)]">
          Ejecuta comandos de lectura o diagnóstico directo cuando el Samsung esté conectado por WebUSB, y consulta el historial local de cambios.
        </p>
      </div>

      {/* Consola shell */}
      <section className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--nv-border)] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold text-[var(--nv-ink)] mr-1">
              Comandos rápidos:
            </span>
            {QUICK_COMMANDS.map((q) => (
              <button
                key={q.command}
                type="button"
                disabled={!isConnected || runningCommand}
                onClick={() => onRunCustomCommand(q.command)}
                className="rounded border border-[var(--nv-border)] bg-[var(--nv-bg)] px-2.5 py-1 font-mono text-[11.5px] text-[var(--nv-ink-secondary)] hover:border-[var(--nv-accent)] hover:text-[var(--nv-ink)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {q.label}
              </button>
            ))}
          </div>
          {logs.length > 0 && (
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onCopyText(
                    'Salida de consola',
                    logs
                      .map((l) => `[${l.timestamp}] $ ${l.command}\n${l.output}`)
                      .join('\n\n'),
                  )
                }
                className="inline-flex items-center gap-1.5 text-[12px] text-[var(--nv-line)] hover:text-[var(--nv-line)] whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" />
                Copiar salida
              </button>
              <button
                type="button"
                onClick={onClearLogs}
                className="inline-flex items-center gap-1.5 text-[12px] text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpiar salida
              </button>
            </div>
          )}
        </div>

        <div className="max-h-[340px] min-h-[200px] overflow-y-auto bg-[var(--nv-bg)] p-5 font-mono text-[12px] space-y-4">
          {logs.length === 0 ? (
            <div className="text-[var(--nv-ink-secondary)]">
              Sin comandos ejecutados todavía en esta sesión.{' '}
              {isConnected
                ? 'Usa un comando rápido o escribe una instrucción shell abajo.'
                : 'Conecta el Samsung por WebUSB para habilitar la consola interactiva.'}
            </div>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                  <span className="tabular-nums text-[var(--nv-ink-secondary)]">
                    {entry.timestamp}
                  </span>
                  <span className="text-[var(--nv-line)]">{entry.command}</span>
                  <span
                    className={
                      entry.status === 'error'
                        ? 'text-[var(--nv-accent)]'
                        : entry.status === 'ok'
                          ? 'text-[var(--nv-ok)]'
                          : 'text-[var(--nv-ink-secondary)]'
                    }
                  >
                    {entry.status === 'error'
                      ? 'Error'
                      : entry.status === 'ok'
                        ? 'OK'
                        : 'Info'}
                  </span>
                </div>
                {entry.output && (
                  <pre className="whitespace-pre-wrap break-words text-[var(--nv-ink)] pl-3 border-l border-[var(--nv-border)]">
                    {entry.output}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-3 border-t border-[var(--nv-border)] bg-[var(--nv-surface)] px-4 py-3"
        >
          <input
            type="text"
            value={input}
            disabled={!isConnected || runningCommand}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isConnected
                ? 'Escribe un comando shell (ej. pm list packages -3)'
                : 'Conecta un Samsung por WebUSB para ejecutar comandos'
            }
            className="flex-1 rounded-md border border-[var(--nv-line-soft)] bg-[var(--nv-bg)] px-3 py-2 font-mono text-[12.5px] text-[var(--nv-ink)] placeholder:text-[var(--nv-ink-secondary)] focus:border-[var(--nv-accent)] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!isConnected || runningCommand || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--nv-accent)] px-4 py-2 text-[12.5px] font-medium text-[var(--nv-btn-text)] hover:bg-[var(--nv-accent-shadow)] transition-colors disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            Ejecutar
          </button>
        </form>
      </section>

      {/* Historial reversible */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-semibold text-[var(--nv-ink)]">
              Historial de cambios
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--nv-ink-secondary)]">
              Registro persistente en este navegador para revertir paquetes removidos o copiar el comando de recuperación.
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="text-[12.5px] text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] whitespace-nowrap"
            >
              Borrar historial
            </button>
          )}
        </div>

        <div className="rounded-lg border border-[var(--nv-border)] bg-[var(--nv-surface)] overflow-x-auto">
          {history.length === 0 ? (
            <div className="px-6 py-10 text-center text-[13.5px] text-[var(--nv-ink-secondary)]">
              Aún no has ejecutado cambios desde la consola WebUSB.
            </div>
          ) : (
            <table className="w-full min-w-[660px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--nv-border)] bg-[var(--nv-elevated)]/70 text-[12px] font-medium text-[var(--nv-ink-secondary)]">
                  <th className="px-4 py-2.5">Hora</th>
                  <th className="px-3 py-2.5">Elemento</th>
                  <th className="px-3 py-2.5">Acción</th>
                  <th className="px-3 py-2.5">Resultado</th>
                  <th className="px-4 py-2.5 text-right">Recuperación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nv-border)]">
                {history.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--nv-surface)]">
                    <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {item.timestamp}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[var(--nv-ink)]">
                        {item.packageName}
                      </div>
                      <code className="text-[11.5px] text-[var(--nv-ink-secondary)]">
                        {item.packageId}
                      </code>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--nv-ink-secondary)] whitespace-nowrap">
                      {item.action === 'uninstall'
                        ? 'Desinstalar'
                        : item.action === 'disable'
                          ? 'Inhabilitar'
                          : item.action === 'restore'
                            ? 'Restaurar'
                            : item.action === 'clear_data'
                              ? 'Borrar datos'
                              : 'Ajuste'}
                    </td>
                    <td className="px-3 py-2.5 max-w-[280px]">
                      <span
                        className={`text-[12px] font-medium ${
                          item.success
                            ? 'text-[var(--nv-ok)]'
                            : item.note &&
                                (item.note.toLowerCase().includes('not installed') ||
                                  item.note.toLowerCase().includes('unknown package'))
                              ? 'text-[var(--nv-copper)]'
                              : 'text-[var(--nv-accent)]'
                        }`}
                      >
                        {item.success
                          ? 'Aplicado'
                          : item.note &&
                              (item.note.toLowerCase().includes('not installed') ||
                                item.note.toLowerCase().includes('unknown package'))
                            ? 'No instalado'
                            : 'Error'}
                      </span>
                      {item.note && (
                        <div
                          className="mt-0.5 font-mono text-[11px] text-[var(--nv-ink-secondary)] break-words"
                          title={item.note}
                        >
                          {item.note}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {item.restoreCommand && (
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              onCopyText(
                                'Comando de restauración',
                                `adb shell ${item.restoreCommand}`,
                              )
                            }
                            className="inline-flex items-center gap-1 text-[12px] text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)]"
                          >
                            <Copy className="h-3 w-3" />
                            Copiar
                          </button>
                          {isConnected && (
                            <button
                              type="button"
                              onClick={() => onRestoreHistoryEntry(item)}
                              className="inline-flex items-center gap-1 text-[12px] text-[var(--nv-line)] hover:text-[var(--nv-line)]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restaurar
                            </button>
                          )}
                        </div>
                      )}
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
