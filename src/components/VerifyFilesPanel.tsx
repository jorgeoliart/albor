import { useCallback, useEffect, useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { listLocalFiles, verifyLocalFile } from '../services/localSession';
import type { LocalFileList, RootDiagnosticsResult, VerifyResult } from '../types';
import { checkFirmware } from '../utils/firmware';

interface VerifyFilesPanelProps {
  diagnostics: RootDiagnosticsResult | null;
  onCopyText: (label: string, text: string) => void;
}

const TONE_CLASS = {
  ok: 'text-[var(--nv-ok)]',
  copper: 'text-[var(--nv-copper-text)]',
  accent: 'text-[var(--nv-accent)]',
};

const MD5_TEXT: Record<VerifyResult['samsungMd5'], { tone: keyof typeof TONE_CLASS; text: string } | null> = {
  ok: { tone: 'ok', text: 'Archivo íntegro: coincide con el MD5 que incluye Samsung.' },
  mismatch: { tone: 'accent', text: 'Archivo dañado: no coincide con el MD5 que incluye Samsung. No lo uses.' },
  missing: { tone: 'accent', text: 'Falta el MD5 de Samsung: la descarga está incompleta o fue modificada.' },
  not_applicable: null,
};

const toGb = (bytes: number) => (bytes / 1024 ** 3).toFixed(1);
const formatBytes = (bytes: number) =>
  bytes >= 1024 ** 3 ? `${toGb(bytes)} GB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`;

function compareHash(expected: string, actual: string): { tone: keyof typeof TONE_CLASS; text: string } | null {
  const clean = expected.trim().toLowerCase().replace(/^sha256:/, '');
  if (!clean) return null;
  if (!/^[0-9a-f]{64}$/.test(clean)) {
    return { tone: 'copper', text: 'Un SHA256 tiene 64 caracteres (0–9 y a–f). Revisa lo que pegaste.' };
  }
  return clean === actual
    ? { tone: 'ok', text: 'Coincide: es el archivo publicado.' }
    : { tone: 'accent', text: 'No coincide: no uses este archivo.' };
}

export function VerifyFilesPanel({ diagnostics, onCopyText }: VerifyFilesPanelProps) {
  const [list, setList] = useState<LocalFileList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, VerifyResult>>({});
  const [expected, setExpected] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    try {
      setList(await listLocalFiles());
      setResults({});
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const verify = async (name: string) => {
    setVerifying(name);
    setError(null);
    try {
      const result = await verifyLocalFile(name);
      setResults((prev) => ({ ...prev, [name]: result }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setVerifying(null);
    }
  };

  return (
    <section className="rounded-lg bg-[var(--nv-surface)] border border-[var(--nv-border)] p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h2 className="text-[17px] font-semibold text-[var(--nv-ink)]">
            Comprobar firmware y Magisk
          </h2>
          <p className="text-[13.5px] leading-relaxed text-[var(--nv-ink-secondary)] max-w-[78ch]">
            Copia los archivos en la carpeta indicada. Albor comprueba que sean para tu teléfono y que no estén dañados. No los modifica ni los instala.
          </p>
          {list && (
            <p className="text-[12.5px] text-[var(--nv-ink-secondary)] break-all">
              <code className="text-[var(--nv-line)]">{list.dir}</code> ·{' '}
              <span className="tabular-nums">{toGb(list.freeBytes)} GB libres en el disco</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={refresh}
          disabled={verifying !== null}
          className="inline-flex items-center gap-2 rounded-full border border-[var(--nv-copper)] px-4 py-2 text-[13px] font-semibold text-[var(--nv-ink)] hover:bg-[var(--nv-elevated)] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
        >
          <RefreshCw className="h-3.5 w-3.5 text-[var(--nv-copper)]" />
          Actualizar lista
        </button>
      </div>

      {error && (
        <p role="alert" className="text-[13px] text-[var(--nv-accent)]">
          {error}
        </p>
      )}

      {list && list.files.length === 0 && (
        <p className="border-t border-[var(--nv-border)] pt-5 text-[13.5px] text-[var(--nv-ink-secondary)]">
          La carpeta está vacía. Todavía no hay nada que comprobar.
        </p>
      )}

      {list && list.files.length > 0 && (
        <ul className="divide-y divide-[var(--nv-border)] border-t border-[var(--nv-border)]">
          {list.files.map((file) => {
            const result = results[file.name];
            const damaged = result?.samsungMd5 === 'mismatch' || result?.samsungMd5 === 'missing';
            // Un archivo dañado nunca se muestra como compatible, aunque su nombre lo sea.
            const verdict = damaged
              ? { tone: 'accent' as const, word: 'No usar', detail: 'La comprobación falló.' }
              : checkFirmware(file.name, diagnostics);
            const md5 = result ? MD5_TEXT[result.samsungMd5] : null;
            const match = result ? compareHash(expected[file.name] ?? '', result.sha256) : null;
            return (
              <li key={file.name} className="py-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="font-mono text-[13px] text-[var(--nv-ink)] break-all">
                      {file.name}
                    </div>
                    <div className="text-[12.5px] text-[var(--nv-ink-secondary)]">
                      <span className="tabular-nums">{formatBytes(file.sizeBytes)}</span> ·{' '}
                      <span className={`font-semibold ${TONE_CLASS[verdict.tone]}`}>
                        {verdict.word}
                      </span>{' '}
                      · {verdict.detail}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={verifying !== null}
                    onClick={() => verify(file.name)}
                    className="nv-btn-primary px-5 py-2 text-[13px] whitespace-nowrap"
                  >
                    {verifying === file.name ? 'Comprobando...' : 'Comprobar'}
                  </button>
                </div>

                {verifying === file.name && (
                  <p role="status" className="text-[12.5px] text-[var(--nv-ink-secondary)]">
                    Un archivo de varios GB puede tardar unos minutos.
                  </p>
                )}

                {result && (
                  <div className="space-y-2.5 rounded-md border border-[var(--nv-border)] bg-[var(--nv-bg)] p-4">
                    {md5 && (
                      <p className={`text-[13px] font-medium ${TONE_CLASS[md5.tone]}`}>{md5.text}</p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <code className="text-[12px] text-[var(--nv-line)] break-all">
                        SHA256 {result.sha256}
                      </code>
                      <button
                        type="button"
                        onClick={() => onCopyText('SHA256', result.sha256)}
                        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--nv-ink-secondary)] hover:text-[var(--nv-ink)] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </button>
                    </div>
                    <input
                      type="text"
                      aria-label={`SHA256 publicado de ${file.name}`}
                      value={expected[file.name] ?? ''}
                      onChange={(e) =>
                        setExpected((prev) => ({ ...prev, [file.name]: e.target.value }))
                      }
                      placeholder="Pega aquí el SHA256 publicado para compararlo"
                      className="w-full rounded-md border border-[var(--nv-border)] bg-[var(--nv-surface)] px-3 py-2 font-mono text-[12px] text-[var(--nv-ink)] placeholder:text-[var(--nv-ink-secondary)]/70 focus:outline-none focus:border-[var(--nv-line)]"
                    />
                    {match && (
                      <p className={`text-[13px] font-medium ${TONE_CLASS[match.tone]}`}>{match.text}</p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
